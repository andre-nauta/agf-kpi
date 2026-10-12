import { EventItem, EventScope } from './events-types';
import { getDateFromWeekAndDay, getIsoYearWeek } from './weather-service';
import { get as idbGet, set as idbSet, del as idbDel, createStore } from 'idb-keyval';

const STORAGE_KEY = 'kpi-events';

const DB_NAME = 'kpi-main-db';
const STORE_NAME = 'events';

// Maak een custom store voor idb-keyval v6+
const eventsStore = createStore(DB_NAME, STORE_NAME);

let cache: EventItem[] | null = null;
let _initialized = false;

function load(): EventItem[] {
  if (cache) return cache;
  return [];
}

function persist() {
  try {
    idbSet(STORAGE_KEY, cache || [], eventsStore).catch(e => console.error('IDB save events mislukt', e));
  } catch {}
}

/** Async init: laadt events uit IndexedDB in geheugen, met eenmalige migratie. */
export async function initEventsStorage(): Promise<void> {
  if (_initialized) return;
  try {
    await ensureStore();
    await migrateLegacyLocalStorage();
    const fromIdb = await idbGet<EventItem[]>(STORAGE_KEY, eventsStore);
    if (fromIdb) {
      cache = fromIdb;
    } else {
      cache = [];
    }
  } catch (e) {
    console.error('Events IDB init mislukt', e);
    cache = [];
  }
  _initialized = true;
}

/** Open de database met versie 2: zorgt ervoor dat de store 'events' bestaat. */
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

/** Eenzame migratie: haal events van localStorage naar IndexedDB en verwijder de localStorage-key. */
async function migrateLegacyLocalStorage(): Promise<void> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as EventItem[];
    await idbSet(STORAGE_KEY, parsed, eventsStore);
    localStorage.removeItem(STORAGE_KEY);
    console.log('Migratie events naar IndexedDB voltooid');
  } catch (e) {
    console.error('Migratie events naar IDB mislukt', e);
  }
}

export function getAllEvents(): EventItem[] {
  return [...load()];
}

export function replaceAllEvents(items: EventItem[]) {
  cache = Array.isArray(items) ? items : [];
  persist();
}

export function upsertEvent(ev: EventItem) {
  const list = load();
  const idx = list.findIndex(e => e.id === ev.id);
  if (idx >= 0) list[idx] = ev; else list.push(ev);
  persist();
}

export function deleteEvent(id: string) {
  cache = load().filter(e => e.id !== id);
  persist();
}

/* -------- resolvers -------- */

function dateInRange(iso: string, from: string, to?: string): boolean {
  if (!to) return iso === from;
  return iso >= from && iso <= to;
}

function scopeMatchesDate(scope: EventScope, recurrence: EventItem['recurrence'], iso: string): boolean {
  if (scope.kind === 'day') {
    if (recurrence === 'once') {
      return dateInRange(iso, scope.from, scope.to);
    }
    // yearly: compare MM-DD only
    const md = (s: string) => s.slice(5);
    const fromMd = md(scope.from);
    const toMd = scope.to ? md(scope.to) : undefined;
    const isoMd = md(iso);
    if (!toMd) return isoMd === fromMd;
    // Handle wrap around year (Dec -> Jan)
    if (toMd < fromMd) return isoMd >= fromMd || isoMd <= toMd;
    return isoMd >= fromMd && isoMd <= toMd;
  }
  // week scope → check if iso falls inside week span
  const iw = getIsoYearWeek(iso);
  const span = scope.weeks && scope.weeks > 0 ? scope.weeks : 1;
  if (recurrence === 'yearly' || scope.year === 'any') {
    for (let i = 0; i < span; i++) if (iw.week === scope.week + i) return true;
    return false;
  }
  if (iw.year !== scope.year) return false;
  for (let i = 0; i < span; i++) if (iw.week === scope.week + i) return true;
  return false;
}

function scopeMatchesWeek(scope: EventScope, recurrence: EventItem['recurrence'], year: number, week: number): boolean {
  if (scope.kind === 'week') {
    const span = scope.weeks && scope.weeks > 0 ? scope.weeks : 1;
    if (recurrence === 'yearly' || scope.year === 'any') {
      for (let i = 0; i < span; i++) if (week === scope.week + i) return true;
      return false;
    }
    if (year !== scope.year) return false;
    for (let i = 0; i < span; i++) if (week === scope.week + i) return true;
    return false;
  }
  // day scope → check any day in the ISO week
  const days = ['maandag','dinsdag','woensdag','donderdag','vrijdag','zaterdag','zondag'] as const;
  for (const d of days) {
    try {
      const iso = getDateFromWeekAndDay(year, week, d as any);
      if (!iso || iso.length < 10) continue;
      if (scopeMatchesDate(scope, recurrence, iso)) return true;
    } catch { /* ignore invalid year/week */ }
  }
  return false;
}

export function getEventsForDay(iso: string): EventItem[] {
  if (!iso) return [];
  const matches = load().filter(e => scopeMatchesDate(e.scope, e.recurrence, iso));
  return dedupeYearly(matches);
}

export function getEventsForWeek(year: number, week: number): EventItem[] {
  const matches = load().filter(e => scopeMatchesWeek(e.scope, e.recurrence, year, week));
  return dedupeYearly(matches);
}

/** Collapse repeated yearly holidays (same label+icon) so a badge is only shown once. */
function dedupeYearly(items: EventItem[]): EventItem[] {
  const seen = new Set<string>();
  const out: EventItem[] = [];
  for (const e of items) {
    const key = `${e.label}|${e.icon}|${e.scope.kind}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(e);
  }
  return out;
}

/** Wis alle events uit cache + IndexedDB. */
export async function clearAllEvents(): Promise<void> {
  cache = [];
  try {
    await idbDel(STORAGE_KEY, eventsStore);
  } catch (e) {
    console.error('Clear events IDB mislukt', e);
  }
}