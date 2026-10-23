import { WeekDervingData, DervingArticleRow, DervDay } from './derving-types';
import { getArticleWeekData, getAvailableArticleWeeks } from './article-storage';
import { getAllMeta } from './article-meta-storage';
import { get as idbGet, set as idbSet, createStore } from 'idb-keyval';
import { calcArticleTotals } from './article-enrichment';
import { SALE_DAYS } from './article-types';

const dervStore = createStore('kpi-derving-db', 'derving');
const DERV_IDB_KEY = 'all';

export interface EnrichedDervingArticle extends DervingArticleRow {
  merk: string;
  omschrijving: string;
  inhoud: string;
  prijs: number;
  omzetEuro: number; // Toegevoegd voor financiële derving berekening
}

/**
 * Verrijkt de afgeslankte dervingsregels met merk/omschrijving/inhoud/prijs/omzet
 * uit centrale ArticleMeta en / of de verkoopweken.
 *
 * Prioriteit master data:
 *   1. ArticleMeta (merk, omschrijving, inhoud)
 *   2. Verkoopweken (voor oude, nog niet gemigreerde data)
 *
 * Prijs, omzetEuro en dagcijfers komen uit de verkoopweek van dezelfde week
 * (fallback naar andere weken wanneer deze week geen verkoopdata heeft).
 */
export function enrichDervingArticles(
  year: number,
  week: number,
  articles: DervingArticleRow[]
): EnrichedDervingArticle[] {
  // Centrale stamdata (in-memory)
  const meta = getAllMeta();
  const metaMap = new Map(Object.entries(meta));

  // Primary source voor weekgebonden verkoopdata: dezelfde week
  const artData = getArticleWeekData(year, week);
  const artMap = new Map<string, any>(
    artData ? artData.articles.map(a => [a.artikelNr, a]) : []
  );

  // Fallback: zoek artikelinfo in andere weken (dichtstbijzijnde eerst)
  const missing = articles.filter(d => !artMap.has(d.artikelNr)).map(d => d.artikelNr);
  if (missing.length > 0) {
    const allWeeks = getAvailableArticleWeeks()
      .filter(w => !(w.year === year && w.week === week))
      .sort((a, b) => {
        const da = Math.abs((a.year - year) * 53 + (a.week - week));
        const db = Math.abs((b.year - year) * 53 + (b.week - week));
        return da - db;
      });
    const stillMissing = new Set(missing);
    for (const w of allWeeks) {
      if (stillMissing.size === 0) break;
      const wd = getArticleWeekData(w.year, w.week);
      if (!wd) continue;
      for (const a of wd.articles) {
        if (stillMissing.has(a.artikelNr)) {
          artMap.set(a.artikelNr, a);
          stillMissing.delete(a.artikelNr);
        }
      }
    }
  }

  return articles.map(d => {
    const metaEntry = metaMap.get(d.artikelNr);
    const salesRow = artMap.get(d.artikelNr);
    const isSameWeek = artData?.articles.some(a => a.artikelNr === d.artikelNr) ?? false;

    // Master data: meta first, dan fallback naar oude weekregel
    const merk = metaEntry?.merk ?? salesRow?.merk ?? '';
    const omschrijving =
      metaEntry?.naamOverride ||
      metaEntry?.omschrijving ||
      salesRow?.omschrijving ||
      `Artikel ${d.artikelNr}`;
    const inhoud = metaEntry?.inhoud ?? salesRow?.inhoud ?? '';

    // Omzet uit verkoop: altijd berekenen uit daily data (ma–za), oude opgeslagen waarde als fallback
    let omzetEuro = 0;
    if (isSameWeek && salesRow) {
      omzetEuro = salesRow.totaalOmzet ?? calcArticleTotals(salesRow.dagen).totaalOmzet;
    }

    return {
      ...d,
      merk,
      omschrijving,
      inhoud,
      prijs: salesRow?.prijs || 0,
      omzetEuro,
    };
  });
}

const STORAGE_KEY = 'kpi-derving-data';

let _cache: Record<string, WeekDervingData> | null = null;
function invalidate() { /* no-op: cache is authoritative */ }

/** Async init: laadt dervingdata uit IndexedDB in geheugen. */
export async function initDervingStorage(): Promise<void> {
  if (_cache) return;
  try {
    const fromIdb = await idbGet<Record<string, WeekDervingData>>(DERV_IDB_KEY, dervStore);
    if (fromIdb) { _cache = fromIdb; return; }
    // Migrate legacy localStorage entry naar IDB (one-time)
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      _cache = JSON.parse(raw);
      await idbSet(DERV_IDB_KEY, _cache, dervStore);
      localStorage.removeItem(STORAGE_KEY);
    } else {
      _cache = {};
    }
  } catch (e) {
    console.error('Derving IDB init mislukt', e);
    _cache = {};
  }
}

async function persist() {
  try { await idbSet(DERV_IDB_KEY, _cache || {}, dervStore); }
  catch (e) { console.error('Derving IDB save mislukt', e); }
}

function getAll(): Record<string, WeekDervingData> {
  return _cache || {};
}

const k = (y: number, w: number) => `${y}-W${String(w).padStart(2, '0')}`;

export function getDervingWeek(year: number, week: number): WeekDervingData | null {
  return getAll()[k(year, week)] || null;
}

export function saveDervingWeek(data: WeekDervingData): void {
  const all = getAll();
  all[k(data.year, data.week)] = data;
  _cache = all;
  persist();
}

export function getAvailableDervingWeeks(): { year: number; week: number }[] {
  return Object.values(getAll())
    .map(d => ({ year: d.year, week: d.week }))
    .sort((a, b) => a.year !== b.year ? a.year - b.year : a.week - b.week);
}

export function exportDervingData(): string {
  return JSON.stringify(getAll());
}

export function importDervingData(json: string): void {
  const parsed = JSON.parse(json);
  const existing = getAll();
  const merged = { ...existing, ...parsed };
  _cache = merged;
  persist();
}

/** Vervang alle dervingdata (bv. bij openen van bestand). */
export async function replaceAllDervingData(data: Record<string, WeekDervingData>): Promise<void> {
  _cache = data || {};
  await idbSet(DERV_IDB_KEY, _cache, dervStore);
}