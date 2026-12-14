"use client";

/** Opslag van OOS-registraties: één status per artikel per dag.
 *  Eén store ('oos') in de gedeelde database kpi-articles-db.
 *  Handmatige invoer (bron 'hand') wint altijd van een latere SCS-import
 *  (bron 'scs'): een save met bron 'hand' overschrijft elk bestaand record. */

import { getArtikelGroep } from './article-links';

export type OosStatus = 'hele-dag' | 'vroeg' | 'middag' | 'avond';
export type OosBron = 'hand' | 'scs';

export interface OosRecord {
  key: string;         // `${datum}-${artikelNr}`
  artikelNr: string;
  datum: string;       // YYYY-MM-DD
  status: OosStatus;
  bron: OosBron;
  tijdstip?: string;   // HH:MM, alleen gevuld bij bron 'scs'
  gewijzigdOp: string; // ISO-tijdstip van laatste wijziging
}

export const OOS_STATUSES: { value: OosStatus; label: string; kort: string }[] = [
  { value: 'hele-dag', label: 'Hele dag leeg', kort: 'Hele dag' },
  { value: 'vroeg', label: 'Vroeg op (8-12)', kort: 'Vroeg op' },
  { value: 'middag', label: 'Middag (12-16)', kort: 'Middag' },
  { value: 'avond', label: 'Avond (16-20)', kort: 'Avond' },
];

export function oosStatusLabel(status: OosStatus | string): string {
  return OOS_STATUSES.find(s => s.value === status)?.label ?? String(status);
}

export function oosStatusKort(status: OosStatus | string): string {
  return OOS_STATUSES.find(s => s.value === status)?.kort ?? String(status);
}

const DB_NAME = 'kpi-articles-db';
const STORE_NAME = 'oos';
// Keep this in sync with article-storage.ts / article-actie-storage.ts /
// article-meta-storage.ts: alle vier openen dezelfde database met dezelfde versie.
const DB_VERSION = 7;

let _cache: Record<string, OosRecord> = {};
let _initialized = false;

export function makeOosKey(datum: string, artikelNr: string): string {
  return `${datum}-${artikelNr}`;
}

/** key → { datum, artikelNr }: datum is altijd de eerste 10 tekens (YYYY-MM-DD). */
export function parseOosKey(key: string): { datum: string; artikelNr: string } {
  return { datum: key.slice(0, 10), artikelNr: key.slice(11) };
}

/** Lokale datum van vandaag als YYYY-MM-DD (geen UTC-verschuiving). */
export function todayIso(): string {
  const now = new Date();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${m}-${d}`;
}

/** Maandag van ISO-week `week` in `year` (UTC-berekening). */
function isoWeekMonday(year: number, week: number): Date {
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const day = jan4.getUTCDay() || 7;
  const monday = new Date(jan4);
  monday.setUTCDate(jan4.getUTCDate() - day + 1 + (week - 1) * 7);
  return monday;
}

function toIsoDate(d: Date): string {
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${d.getUTCFullYear()}-${m}-${day}`;
}

/** Datumbereik (maandag t/m zaterdag) van een ISO-week als YYYY-MM-DD. */
export function isoWeekDateRange(year: number, week: number): { start: string; end: string } {
  const monday = isoWeekMonday(year, week);
  const saturday = new Date(monday);
  saturday.setUTCDate(monday.getUTCDate() + 5);
  return { start: toIsoDate(monday), end: toIsoDate(saturday) };
}

function getDB(): Promise<IDBDatabase> {
  // Altijd een nieuwe verbinding openen zodat de upgrade naar DB_VERSION 7
  // de 'oos'-store aanmaakt als die ontbreekt. Bestaande stores nooit wissen.
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains('weeks')) db.createObjectStore('weeks');
      if (!db.objectStoreNames.contains('acties')) db.createObjectStore('acties', { keyPath: 'key' });
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('De database wordt nog gebruikt door een oudere verbinding.'));
  });
}

/** Async init: laad alle OOS-registraties uit IndexedDB in het geheugen.
 *  Moet gewacht worden vóór sync getters worden gebruikt. */
export async function initOosStorage(): Promise<void> {
  try {
    const db = await getDB();
    const transaction = db.transaction(STORE_NAME, 'readonly');
    const store = transaction.objectStore(STORE_NAME);
    const records = await new Promise<OosRecord[]>((resolve, reject) => {
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result as OosRecord[]);
      req.onerror = () => reject(req.error);
    });
    _cache = {};
    for (const rec of records) {
      if (rec && rec.key) _cache[rec.key] = rec;
    }
  } catch (e) {
    console.error('IDB init oos mislukt', e);
  }
  _initialized = true;
}

export function getOosRecord(datum: string, artikelNr: string): OosRecord | undefined {
  const direct = _cache[makeOosKey(datum, artikelNr)];
  if (direct) return direct;
  // Zoek ook in gekoppelde oude artikelnummers: een OOS die op het oude
  // nummer is gemeld, telt mee voor het nieuwe nummer. Hand wint van SCS.
  try {
    let fallback: OosRecord | undefined;
    for (const nr of getArtikelGroep(artikelNr)) {
      if (nr === artikelNr) continue;
      const rec = _cache[makeOosKey(datum, nr)];
      if (rec && (!fallback || (rec.bron === 'hand' && fallback.bron !== 'hand'))) {
        fallback = rec;
      }
    }
    return fallback;
  } catch {
    return direct;
  }
}

export function getAllOos(): OosRecord[] {
  return Object.values(_cache);
}

export function getOosByDate(datum: string): OosRecord[] {
  return getAllOos()
    .filter(rec => rec.datum === datum)
    .sort((a, b) => a.artikelNr.localeCompare(b.artikelNr));
}

export function getOosByWeek(year: number, week: number): OosRecord[] {
  const { start, end } = isoWeekDateRange(year, week);
  return getAllOos()
    .filter(rec => rec.datum >= start && rec.datum <= end)
    .sort((a, b) => (a.datum === b.datum ? a.artikelNr.localeCompare(b.artikelNr) : a.datum.localeCompare(b.datum)));
}

export async function saveOosRecordAsync(
  artikelNr: string,
  datum: string,
  status: OosStatus,
  bron: OosBron = 'hand',
  tijdstip?: string,
): Promise<void> {
  const key = makeOosKey(datum, artikelNr);
  const record: OosRecord = {
    key,
    artikelNr,
    datum,
    status,
    bron,
    gewijzigdOp: new Date().toISOString(),
    ...(tijdstip ? { tijdstip } : {}),
  };
  _cache[key] = record;
  const db = await getDB();
  const transaction = db.transaction(STORE_NAME, 'readwrite');
  const store = transaction.objectStore(STORE_NAME);
  await new Promise<void>((resolve, reject) => {
    store.put(record);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  });
}

export async function clearOosRecordAsync(datum: string, artikelNr: string): Promise<void> {
  const key = makeOosKey(datum, artikelNr);
  delete _cache[key];
  const db = await getDB();
  const transaction = db.transaction(STORE_NAME, 'readwrite');
  const store = transaction.objectStore(STORE_NAME);
  await new Promise<void>((resolve, reject) => {
    store.delete(key);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  });
}

/** Vervang alle OOS-data door een lijst (bij het inladen van een bestand).
 *  Records zonder geldig artikelNr/datum/status worden overgeslagen. */
export async function replaceAllOos(records: any[]): Promise<void> {
  const statussen: OosStatus[] = ['hele-dag', 'vroeg', 'middag', 'avond'];
  const geldig: OosRecord[] = [];
  for (const rec of records || []) {
    if (!rec || typeof rec !== 'object') continue;
    const { artikelNr, datum, status } = rec;
    if (typeof artikelNr !== 'string' || !artikelNr) continue;
    if (typeof datum !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(datum)) continue;
    if (!statussen.includes(status)) continue;
    geldig.push({
      key: makeOosKey(datum, artikelNr),
      artikelNr,
      datum,
      status,
      bron: rec.bron === 'scs' ? 'scs' : 'hand',
      gewijzigdOp: typeof rec.gewijzigdOp === 'string' ? rec.gewijzigdOp : new Date().toISOString(),
      ...(typeof rec.tijdstip === 'string' && rec.tijdstip ? { tijdstip: rec.tijdstip } : {}),
    });
  }
  const db = await getDB();
  const transaction = db.transaction(STORE_NAME, 'readwrite');
  const store = transaction.objectStore(STORE_NAME);
  store.clear();
  for (const rec of geldig) store.put(rec);
  await new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  });
  _cache = {};
  for (const rec of geldig) _cache[rec.key] = rec;
}

/** Wis alle OOS-data (cache + IDB). */
export async function clearAllOos(): Promise<void> {
  _cache = {};
  const db = await getDB();
  const transaction = db.transaction(STORE_NAME, 'readwrite');
  const store = transaction.objectStore(STORE_NAME);
  await new Promise<void>((resolve, reject) => {
    store.clear();
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  });
}

export function isOosInitialized(): boolean {
  return _initialized;
}
