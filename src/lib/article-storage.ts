import { clearActieCache } from './article-utils';
"use client";

import { WeekArticleData } from './article-types';
import { resolveArticleInfo } from './article-meta-storage';
import { get as idbGet, set as idbSet, del as idbDel, keys as idbKeys, createStore } from 'idb-keyval';

const STORAGE_PREFIX = 'kpi-art-';
const INDEX_KEY = 'kpi-article-index';

const artStore = createStore('kpi-articles-db', 'weeks');
const ARTICLE_DB_NAME = 'kpi-articles-db';
const ARTICLE_DB_VERSION = 7;

/**
 * Older versions created the shared database with only the acties store.
 * idb-keyval does not upgrade an existing database when its requested store
 * is missing, so ensure both stores exist before using the idb-keyval store.
 */
async function ensureArticleStores(): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.open(ARTICLE_DB_NAME, ARTICLE_DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      // Bestaande stores nooit wissen: ze bevatten gebruikersdata (meta bevat
      // bestelgroepen, tags, naamOverride en artikelinfo). Alleen aanmaken als ontbreekt.
      if (!db.objectStoreNames.contains('weeks')) db.createObjectStore('weeks');
      if (!db.objectStoreNames.contains('acties')) {
        db.createObjectStore('acties', { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
      if (!db.objectStoreNames.contains('oos')) {
        db.createObjectStore('oos', { keyPath: 'key' });
      }
    };
    request.onsuccess = () => {
      request.result.close();
      resolve();
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('De database wordt nog gebruikt door een oudere verbinding.'));
  });
}

// In-memory cache
let _cache: Record<string, WeekArticleData> = {};
let _index: Set<string> = new Set();
let _initialized = false;

function getIndex(): string[] { return Array.from(_index); }

function makeKey(year: number, week: number) {
  return `${year}-W${String(week).padStart(2, '0')}`;
}

/** Async init: load all article weeks from IndexedDB into memory cache.
 *  Must be awaited before the app renders so sync getters work. */
export async function initArticleStorage(): Promise<void> {
  if (_initialized) return;
  try {
    // Repair databases created by older versions before idb-keyval accesses them.
    await ensureArticleStores();
    // Migrate legacy localStorage entries (one-time).
    await migrateLegacyLocalStorage();

    const ks = (await idbKeys(artStore)) as string[];
    // Prestatie: alle weken parallel inlezen i.p.v. één voor één (await per key).
    const values = await Promise.all(ks.map(k => idbGet<WeekArticleData>(k, artStore)));
    for (let i = 0; i < ks.length; i++) {
      const v = values[i];
      if (v) {
        _cache[ks[i]] = v;
        _index.add(ks[i]);
      }
    }
  } catch (e) {
    console.error('IDB init mislukt, val terug op localStorage', e);
    try {
      const raw = localStorage.getItem(INDEX_KEY);
      const idx: string[] = raw ? JSON.parse(raw) : [];
      for (const k of idx) {
        const r = localStorage.getItem(STORAGE_PREFIX + k);
        if (r) { _cache[k] = JSON.parse(r); _index.add(k); }
      }
    } catch {}
  }
  _initialized = true;
}

async function migrateLegacyLocalStorage() {
  try {
    const raw = localStorage.getItem(INDEX_KEY);
    if (!raw) return;
    const idx: string[] = JSON.parse(raw);
    for (const k of idx) {
      const r = localStorage.getItem(STORAGE_PREFIX + k);
      if (r) {
        try {
          const data = JSON.parse(r);
          await idbSet(k, data, artStore);
        } catch {}
      }
      localStorage.removeItem(STORAGE_PREFIX + k);
    }
    localStorage.removeItem(INDEX_KEY);
    console.log('Migratie naar IndexedDB voltooid');
  } catch (e) {
    console.error('Migratie naar IDB mislukt', e);
  }
}

export function getArticleWeekData(year: number, week: number): WeekArticleData | null {
  const key = makeKey(year, week);
  const wk = _cache[key];
  if (!wk) return null;
  // Normalisatie (stap 5): statische artikelinfo (merk/omschrijving/inhoud/
  // isWeighed) komt uit meta; de weekrij dient als fallback zodat legacy
  // data (en oude JSON-bestanden) blijft werken.
  return {
    ...wk,
    articles: wk.articles.map(a => ({ ...a, ...resolveArticleInfo(a.artikelNr, a) })),
  };
}

/**
 * Prestatie-variant van getArticleWeekData: geeft de ruwe week direct uit de
 * cache terug, zonder kopie van alle artikelrijen en zonder meta-resolutie.
 * Alleen bedoeld voor aggregatie-berekeningen (getActieSet e.d.); nooit muteren
 * en nooit weergeven, want merk/omschrijving/inhoud kunnen ontbreken.
 */
export function getArticleWeekDataRaw(year: number, week: number): WeekArticleData | null {
  return _cache[makeKey(year, week)] ?? null;
}

/** Sync save: updates memory cache + index immediately. Persists to IDB
 *  in the background (fire-and-forget). Use {@link saveArticleWeekDataAsync}
 *  if you need to await the write. */
/** Normalisatie (stap 7): statische artikelinfo hoort niet meer in weeks.
 *  De velden worden vóór het opslaan uit de rijen gestript; meta is de enige
 *  plek waar ze bewaard worden (via upsertArticleInfo(Bulk) door de aanroeper). */
const INFO_KEYS = ['merk', 'omschrijving', 'inhoud', 'isWeighed'] as const;
function stripArticleInfo(data: WeekArticleData): WeekArticleData {
  return {
    ...data,
    articles: data.articles.map(a => {
      const row: any = { ...a };
      for (const k of INFO_KEYS) delete row[k];
      return row;
    }),
  };
}

export function saveArticleWeekData(data: WeekArticleData): void {
  const key = makeKey(data.year, data.week);
  clearActieCache();
  const slim = stripArticleInfo(data);
  _cache[key] = slim;
  _index.add(key);
  idbSet(key, slim, artStore).catch(e => console.error('IDB save mislukt', e));
}

export async function saveArticleWeekDataAsync(data: WeekArticleData): Promise<void> {
  const key = makeKey(data.year, data.week);
  clearActieCache();
  const slim = stripArticleInfo(data);
  _cache[key] = slim;
  _index.add(key);
  await idbSet(key, slim, artStore);
}

/** Normalisatie (stap 8): eenmalige opruimpass die de 4 statische velden uit
 *  reeds opgeslagen weekrijen verwijdert (data geschreven vóór stap 7).
 *  Draait pas NADAT meta gevuld is, zodat de fallback-waarden niet nodig zijn. */
export async function slimStoredWeekRows(): Promise<number> {
  let cleaned = 0;
  for (const key of Object.keys(_cache)) {
    const wk = _cache[key];
    const slim = stripArticleInfo(wk);
    if (JSON.stringify(slim) !== JSON.stringify(wk)) {
      _cache[key] = slim;
      await idbSet(key, slim, artStore);
      cleaned++;
    }
  }
  return cleaned;
}

export function deleteArticleWeekData(year: number, week: number): void {
  const key = makeKey(year, week);
  clearActieCache();
  delete _cache[key];
  _index.delete(key);
  idbDel(key, artStore).catch(e => console.error('IDB delete mislukt', e));
}

/** Wis ALLE artikeldata uit cache + IndexedDB. */
export async function clearAllArticleData(): Promise<void> {
  _cache = {};
  _index.clear();
  try {
    const ks = (await idbKeys(artStore)) as string[];
    await Promise.all(ks.map(k => idbDel(k, artStore)));
  } catch (e) {
    console.error('Clear IDB mislukt', e);
  }
}

export function getAvailableArticleWeeks(): { year: number; week: number }[] {
  return getIndex()
    .map(key => {
      const [year, weekStr] = key.split('-W');
      return { year: parseInt(year), week: parseInt(weekStr) };
    })
    .sort((a, b) => a.year !== b.year ? a.year - b.year : a.week - b.week);
}

/** Geeft alle in-memory artikelweken terug (voor export naar JSON-bestand). */
export function getAllArticleData(): Record<string, WeekArticleData> {
  return { ..._cache };
}
