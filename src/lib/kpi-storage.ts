import { WeekData, getEmptyWeekData } from './kpi-types';
import { get as idbGet, set as idbSet, del as idbDel, keys as idbKeys, createStore } from 'idb-keyval';

const STORAGE_KEY = 'kpi-data';

const DB_NAME = 'kpi-main-db';
const STORE_NAME = 'kpi-data';

// Maak een custom store voor idb-keyval v6+
const kpiDataStore = createStore(DB_NAME, STORE_NAME);

let _cache: Record<string, WeekData> | null = null;
let _initialized = false;
function invalidate() { _cache = null; }

/**
 * Open de database met versie 2: versie 1 was een database aangemaakt via idb-keyval
 * zonder opzet van de store 'kpi-data'. Met explicit open + onupgradeneeded zorgen we
 * dat de store altijd bestaat.
 */
async function ensureStore(): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 2);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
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

/** Async init: laadt kpi-data uit IndexedDB in geheugen, met eenmalige migratie.
 *  Moet voor het renderen van React worden afgewacht zodat synchrone getters werken. */
export async function initKpiStorage(): Promise<void> {
  if (_initialized) return;
  try {
    await ensureStore();
    await migrateLegacyLocalStorage();
    const fromIdb = await idbGet<Record<string, WeekData>>(STORAGE_KEY, kpiDataStore);
    if (fromIdb) {
      _cache = fromIdb;
    } else {
      _cache = {};
    }
  } catch (e) {
    console.error('KPI IDB init mislukt', e);
    _cache = {};
  }
  _initialized = true;
}

/** Eenzame migratie: haal kpi-data van localStorage naar IndexedDB en verwijder de localStorage-key. */
async function migrateLegacyLocalStorage(): Promise<void> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, WeekData>;
    await idbSet(STORAGE_KEY, parsed, kpiDataStore);
    localStorage.removeItem(STORAGE_KEY);
    console.log('Migratie kpi-data naar IndexedDB voltooid');
  } catch (e) {
    console.error('Migratie kpi-data naar IDB mislukt', e);
  }
}

/** Haal alle weekdata uit de cache (intern, zonder kopie). */
function getAllData(): Record<string, WeekData> {
  if (_cache) return _cache;
  return {};
}

/** Haal alle weekdata uit de cache (gebruikt door kpi-file bij export). */
export function getAllKpiData(): Record<string, WeekData> {
  return _cache ? { ..._cache } : {};
}

/** Vervang alle weekdata in cache + IndexedDB (bijv. bij week-label repair). */
export function replaceAllWeekData(data: Record<string, WeekData>): void {
  _cache = data;
  idbSet(STORAGE_KEY, data, kpiDataStore).catch(e => console.error('IDB save week-label repair mislukt', e));
  invalidate();
}

function makeKey(year: number, week: number) {
  return `${year}-W${String(week).padStart(2, '0')}`;
}

export function getWeekData(year: number, week: number): WeekData {
  const all = getAllData();
  const key = makeKey(year, week);
  return all[key] || getEmptyWeekData(year, week);
}

export async function saveWeekDataAsync(data: WeekData): Promise<void> {
  const all = getAllData();
  const key = makeKey(data.year, data.week);
  all[key] = data;
  _cache = all;
  await idbSet(STORAGE_KEY, _cache, kpiDataStore);
}

export function saveWeekData(data: WeekData): void {
  const all = getAllData();
  const key = makeKey(data.year, data.week);
  all[key] = data;
  _cache = all;
  idbSet(STORAGE_KEY, _cache, kpiDataStore).catch(e => console.error('IDB save kpi-data mislukt', e));
  invalidate();
}

export function getYearData(year: number): WeekData[] {
  const all = getAllData();
  const results: WeekData[] = [];
  for (const [key, value] of Object.entries(all)) {
    if (key.startsWith(`${year}-`)) {
      results.push(value);
    }
  }
  return results.sort((a, b) => a.week - b.week);
}

export function exportAllData(): string {
  return JSON.stringify(getAllData());
}

export function importAllData(json: string): number {
  const parsed = JSON.parse(json) as Record<string, WeekData>;
  const existing = getAllData();
  const merged = { ...existing, ...parsed };
  _cache = merged;
  idbSet(STORAGE_KEY, merged, kpiDataStore).catch(e => console.error('IDB import kpi-data mislukt', e));
  invalidate();
  return Object.keys(parsed).length;
}

/** Wis alle kpi-data uit cache + IndexedDB. */
export async function clearAllWeekData(): Promise<void> {
  _cache = {};
  try {
    await idbDel(STORAGE_KEY, kpiDataStore);
  } catch (e) {
    console.error('Clear kpi-data IDB mislukt', e);
  }
}
