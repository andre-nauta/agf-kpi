"use client";

import { WeekArticleData } from './article-types';
import { get as idbGet, set as idbSet, del as idbDel, keys as idbKeys, createStore } from 'idb-keyval';
import { clearActieCache } from './article-utils';
import { upsertArticleMasterDataFromRows } from './article-meta-storage';
import { stripWeekData } from './article-enrichment';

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
      if (db.objectStoreNames.contains('meta')) {
        db.deleteObjectStore('meta');
      }
      if (!db.objectStoreNames.contains('weeks')) db.createObjectStore('weeks');
      if (!db.objectStoreNames.contains('acties')) {
        db.createObjectStore('acties', { keyPath: 'key' });
      }
      db.createObjectStore('meta');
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
    for (const k of ks) {
      const v = await idbGet<WeekArticleData>(k, artStore);
      if (v) {
        _cache[k] = v;
        _index.add(k);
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
  return _cache[key] || null;
}

/** Sync save: updates memory cache + index immediately. Persists to IDB
 *  in the background (fire-and-forget). Use {@link saveArticleWeekDataAsync}
 *  if you need to await the write. Master-data velden (merk/omschrijving/inhoud/
 *  isWeighed/totaalAantal/totaalOmzet) worden automatisch verwijderd voordat
 *  opgeslagen wordt; de aanroeper moet upsertArticleMasterDataFromRows() hebben
 *  opgeroepen voordat master data verloren gaat. */
export function saveArticleWeekData(data: WeekArticleData): void {
  const key = makeKey(data.year, data.week);
  clearActieCache();
  const stripped = stripWeekData(data);
  _cache[key] = stripped;
  _index.add(key);
  idbSet(key, stripped, artStore).catch(e => console.error('IDB save mislukt', e));
}

export async function saveArticleWeekDataAsync(data: WeekArticleData): Promise<void> {
  const key = makeKey(data.year, data.week);
  clearActieCache();
  const stripped = stripWeekData(data);
  _cache[key] = stripped;
  _index.add(key);
  await idbSet(key, stripped, artStore);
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

/** Migratieversie — zorgt dat de migratie maar één keer draait. */
const MIGRATION_KEY = 'kpi-migrated-article-master-v1';

/**
 * Eenmalige migratie: verplaats master data (merk/omschrijving/inhoud/isWeighed)
 * van bestaande weekrecords in IndexedDB naar de centrale article-meta.
 *
 * Vereisten:
 * - articleStorage is geïnitialiseerd (cache is gevuld)
 * - articleMetaStorage is geïnitialiseerd (meta is in cache)
 *
 * Regels:
 * - Bestaande bestelgroepen, tags, naamOverrides en reeds ingevulde stamdata blijven onaangeroerd.
 * - Alleen ontbrekende master velden worden toegevoegd.
 * - Na succesvolle migratie worden master velden + totaalAantal/totaalOmzet uit weeks verwijderd.
 * - Het geheel is idempotent: een onderbrochene of herhaalde start blijft veilig.
 */
export function migrateArticleMasterDataFromWeeks(): void {
  try {
    if (localStorage.getItem(MIGRATION_KEY) === 'true') return;

    const weeks = getAvailableArticleWeeks();
    if (weeks.length === 0) {
      localStorage.setItem(MIGRATION_KEY, 'true');
      return;
    }

    let metaChanged = false;
    let weeksChanged = 0;

    for (const w of weeks) {
      const data = _cache[makeKey(w.year, w.week)];
      if (!data) continue;

      const articlesWithMeta = data.articles.filter(a =>
        a.merk || a.omschrijving || a.inhoud || a.isWeighed !== undefined
      );

      if (articlesWithMeta.length > 0) {
        const before = JSON.stringify(data.articles);
        if (upsertArticleMasterDataFromRows(data.articles)) {
          metaChanged = true;
        }
        for (const art of data.articles) {
          delete art.merk;
          delete art.omschrijving;
          delete art.inhoud;
          delete art.isWeighed;
          delete art.totaalAantal;
          delete art.totaalOmzet;
        }
        const after = JSON.stringify(data.articles);
        if (before !== after) {
          weeksChanged++;
          idbSet(makeKey(w.year, w.week), data, artStore).catch(e =>
            console.error('IDB migratie save mislukt', e)
          );
        }
      }
    }

    localStorage.setItem(MIGRATION_KEY, 'true');
    if (metaChanged) {
      window.dispatchEvent(new CustomEvent('article-meta-changed'));
    }
    console.log(`Migratie article-master voltooid: ${metaChanged ? 'meta bijgewerkt' : 'geen meta wijzigingen'}, ${weeksChanged} weken gecompakt`);
  } catch (e) {
    console.error('Migratie article-master mislukt', e?.message || e);
  }
}
