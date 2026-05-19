import { WeekDervingData, DervingArticleRow, DervDay } from './derving-types';
import { getArticleWeekData, getAvailableArticleWeeks } from './article-storage';

export interface EnrichedDervingArticle extends DervingArticleRow {
  merk: string;
  omschrijving: string;
  inhoud: string;
  prijs: number;
  omzetEuro: number; // Toegevoegd voor financiële derving berekening
}

/**
 * Verrijkt de afgeslankte dervingsregels met merk/omschrijving/inhoud/prijs/omzet
 * uit de verkoop-PDF door te joinen op artikelNr.
 */
export function enrichDervingArticles(
  year: number,
  week: number,
  articles: DervingArticleRow[]
): EnrichedDervingArticle[] {
  // Primaire bron: dezelfde week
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
    const m = artMap.get(d.artikelNr);
    return {
      ...d,
      merk: m?.merk || '',
      omschrijving: m?.omschrijving || `Artikel ${d.artikelNr}`,
      inhoud: m?.inhoud || '',
      prijs: m?.prijs || 0,
      // Alleen de omzet van de HUIDIGE week gebruiken als de match uit de juiste week komt
      omzetEuro: (m && artData?.articles.some(a => a.artikelNr === d.artikelNr)) ? m.totaalOmzet : 0,
    };
  });
}

const STORAGE_KEY = 'kpi-derving-data';

let _cache: Record<string, WeekDervingData> | null = null;
function invalidate() { _cache = null; }

function getAll(): Record<string, WeekDervingData> {
  if (_cache) return _cache;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    _cache = raw ? JSON.parse(raw) : {};
    return _cache!;
  } catch { _cache = {}; return _cache; }
}

const k = (y: number, w: number) => `${y}-W${String(w).padStart(2, '0')}`;

export function getDervingWeek(year: number, week: number): WeekDervingData | null {
  return getAll()[k(year, week)] || null;
}

export function saveDervingWeek(data: WeekDervingData): void {
  const all = getAll();
  all[k(data.year, data.week)] = data;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  invalidate();
}

export function getAvailableDervingWeeks(): { year: number; week: number }[] {
  return Object.values(getAll())
    .map(d => ({ year: d.year, week: d.week }))
    .sort((a, b) => a.year !== b.year ? a.year - b.year : a.week - b.week);
}

export function exportDervingData(): string {
  return localStorage.getItem(STORAGE_KEY) || '{}';
}

export function importDervingData(json: string): void {
  const parsed = JSON.parse(json);
  const existing = getAll();
  const merged = { ...existing, ...parsed };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
  invalidate();
}