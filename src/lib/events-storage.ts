import { EventItem, EventScope } from './events-types';
import type { Day } from './kpi-types';
import { getDateFromWeekAndDay, getIsoYearWeek } from './weather-service';

const STORAGE_KEY = 'kpi-events';

let cache: EventItem[] | null = null;

function load(): EventItem[] {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    cache = raw ? (JSON.parse(raw) as EventItem[]) : [];
  } catch {
    cache = [];
  }
  return cache!;
}

function persist() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(cache || [])); } catch {}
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

export interface DatedEvent {
  event: EventItem;
  date: string;
  dates: string[];
}

export function getEventsForYear(year: number, weeksInYear: number, days: readonly Day[]): DatedEvent[] {
  const occurrences = new Map<string, DatedEvent>();
  for (let week = 1; week <= weeksInYear; week++) {
    for (const day of days) {
      const date = getDateFromWeekAndDay(year, week, day);
      if (!date) continue;
      for (const event of getEventsForDay(date)) {
        const key = event.scope.kind === 'week'
          ? `${event.id}-${event.scope.week}-${year}`
          : `${event.id}-${event.scope.from}-${date.slice(0, 4)}`;
        const occurrence = occurrences.get(key);
        if (occurrence) {
          if (!occurrence.dates.includes(date)) occurrence.dates.push(date);
        } else {
          occurrences.set(key, { event, date, dates: [date] });
        }
      }
    }
  }
  return [...occurrences.values()].sort((a, b) =>
    a.date.localeCompare(b.date) || a.event.label.localeCompare(b.event.label, 'nl')
  );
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