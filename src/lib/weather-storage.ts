import { WeatherDay, WeatherMap } from './weather-types';
import { get as idbGet, set as idbSet, del as idbDel, createStore } from 'idb-keyval';

const STORAGE_KEY = 'kpi-weather';

const DB_NAME = 'kpi-main-db';
const STORE_NAME = 'weather';

// Maak een custom store voor idb-keyval v6+
const weatherStore = createStore(DB_NAME, STORE_NAME);

let _cache: WeatherMap | null = null;
let _initialized = false;
function invalidate() { _cache = null; }

/**
 * Open de database met versie 2: zorgt ervoor dat de store 'weather' bestaat.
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

/** Async init: laadt weather-data uit IndexedDB in geheugen, met eenmalige migratie. */
export async function initWeatherStorage(): Promise<void> {
  if (_initialized) return;
  try {
    await ensureStore();
    await migrateLegacyLocalStorage();
    const fromIdb = await idbGet<WeatherMap>(STORAGE_KEY, weatherStore);
    if (fromIdb) {
      _cache = fromIdb;
    } else {
      _cache = {};
    }
  } catch (e) {
    console.error('Weather IDB init mislukt', e);
    _cache = {};
  }
  _initialized = true;
}

/** Eenzame migratie: haal weather-data van localStorage naar IndexedDB en verwijder de localStorage-key. */
async function migrateLegacyLocalStorage(): Promise<void> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as WeatherMap;
    await idbSet(STORAGE_KEY, parsed, weatherStore);
    localStorage.removeItem(STORAGE_KEY);
    console.log('Migratie weather naar IndexedDB voltooid');
  } catch (e) {
    console.error('Migratie weather naar IDB mislukt', e);
  }
}

function read(): WeatherMap {
  if (_cache) return _cache;
  return {};
}

function write(map: WeatherMap) {
  _cache = map;
  idbSet(STORAGE_KEY, map, weatherStore).catch(e => console.error('IDB save weather mislukt', e));
}

export function getAllWeather(): WeatherMap {
  return { ...read() };
}

export function getWeatherForDate(date: string): WeatherDay | undefined {
  return read()[date];
}

/** Voeg nieuwe weerdata samen met bestaande (overschrijft per datum). */
export function mergeWeather(days: WeatherDay[] | WeatherMap): number {
  const existing = read();
  const incoming: WeatherDay[] = Array.isArray(days)
    ? days
    : Object.values(days);
  let added = 0;
  for (const d of incoming) {
    if (!d?.date) continue;
    if (!existing[d.date]) added++;
    existing[d.date] = d;
  }
  write({ ...existing });
  return added;
}

export function clearAllWeather(): void {
  _cache = {};
  idbDel(STORAGE_KEY, weatherStore).catch(e => console.error('Clear weather IDB mislukt', e));
}

/**
 * Compacte encoding voor opslag in het downloadbare JSON-bestand.
 * Tuple per datum: [maxTemp, precipitation, wmoCode]
 */
export function encodeWeather(map: WeatherMap): Record<string, [number, number, number]> {
  const out: Record<string, [number, number, number]> = {};
  for (const [date, d] of Object.entries(map)) {
    out[date] = [d.maxTemp, d.precipitation, d.wmoCode];
  }
  return out;
}

export function decodeWeather(enc: Record<string, [number, number, number] | WeatherDay>): WeatherMap {
  const out: WeatherMap = {};
  for (const [date, v] of Object.entries(enc || {})) {
    if (Array.isArray(v)) {
      out[date] = { date, maxTemp: v[0], precipitation: v[1], wmoCode: v[2] };
    } else if (v && typeof v === 'object') {
      out[date] = { ...v, date };
    }
  }
  return out;
}

export function exportWeatherCompact(): Record<string, [number, number, number]> {
  return encodeWeather(read());
}

/** Vervang alle weerdata (bv. bij openen van bestand). */
export function replaceAllWeather(map: WeatherMap): void {
  write({ ...map });
}