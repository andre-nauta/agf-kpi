"use client";

import { ActieType } from './article-types';

export const ARTICLE_ACTIES_KEY = 'agf_article_acties';

const DB_NAME = 'kpi-articles-db';
const STORE_NAME = 'acties';
// Keep this in sync with article-storage.ts: both stores share one database.
const DB_VERSION = 7;

let _cache: Record<string, ActieType> = {};
let _initialized = false;

export function makeActieKey(year: number, week: number, artikelNr: string): string {
  return `${year}-${week}-${artikelNr}`;
}

function getDB(): Promise<IDBDatabase> {
  // Always open a new connection to ensure the 'acties' store exists.
  // The DB_VERSION was incremented to force onupgradeneeded to fire
  // and create the store if it was missing from an older database.
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'key' });
      }
      // Bestaande stores nooit wissen: ze bevatten gebruikersdata. Alleen aanmaken als ontbreekt.
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
      if (!db.objectStoreNames.contains('oos')) {
        db.createObjectStore('oos', { keyPath: 'key' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function initArticleActies(): Promise<void> {
  try {
    const db = await getDB();
    const transaction = db.transaction(STORE_NAME, 'readonly');
    const store = transaction.objectStore(STORE_NAME);
    const keys = await new Promise<string[]>((resolve, reject) => {
      const req = store.getAllKeys();
      req.onsuccess = () => resolve(req.result as string[]);
      req.onerror = () => reject(req.error);
    });
    // Clear existing cache and repopulate from IndexedDB
    _cache = {};
    for (const k of keys) {
      const stored = await new Promise<{ key: string; value: ActieType } | undefined>((resolve, reject) => {
        const req = store.get(k);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      if (stored && stored.value !== undefined) {
        _cache[k] = stored.value;
      }
    }
  } catch (e) {
    console.error('IDB init acties mislukt', e);
  }
  _initialized = true;
}

export function getArtikelActieOverride(artikelNr: string, year: number, week: number): ActieType | undefined {
  return _cache[makeActieKey(year, week, artikelNr)];
}

export function saveArtikelActieOverride(artikelNr: string, year: number, week: number, type: ActieType): void {
  const key = makeActieKey(year, week, artikelNr);
  _cache[key] = type;
  getDB().then(db => {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    store.put({ key, value: type });
    transaction.oncomplete = () => {};
    transaction.onerror = (e) => console.error('IDB save acties mislukt', e);
  }).catch(e => console.error('IDB save acties mislukt', e));
}

export async function saveArtikelActieOverrideAsync(artikelNr: string, year: number, week: number, type: ActieType): Promise<void> {
  const key = makeActieKey(year, week, artikelNr);
  _cache[key] = type;
  const db = await getDB();
  const transaction = db.transaction(STORE_NAME, 'readwrite');
  const store = transaction.objectStore(STORE_NAME);
  await new Promise<void>((resolve, reject) => {
    store.put({ key, value: type });
    transaction.oncomplete = () => resolve();
    transaction.onerror = (e) => reject(e);
  });
}

export function clearArtikelActieOverride(artikelNr: string, year: number, week: number): void {
  const key = makeActieKey(year, week, artikelNr);
  delete _cache[key];
  getDB().then(db => {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    store.delete(key);
    transaction.oncomplete = () => {};
    transaction.onerror = (e) => console.error('IDB delete acties mislukt', e);
  }).catch(e => console.error('IDB delete acties mislukt', e));
}

export async function clearAllArticleActies(): Promise<void> {
  _cache = {};
  const db = await getDB();
  const transaction = db.transaction(STORE_NAME, 'readwrite');
  const store = transaction.objectStore(STORE_NAME);
  await new Promise<void>((resolve, reject) => {
    store.clear();
    transaction.oncomplete = () => resolve();
    transaction.onerror = (e) => reject(e);
  });
}

export function getAllArticleActies(): Record<string, ActieType> {
  return { ..._cache };
}
