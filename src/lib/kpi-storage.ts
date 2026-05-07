import { WeekData, getEmptyWeekData } from './kpi-types';

const STORAGE_KEY = 'kpi-data';

let _cache: Record<string, WeekData> | null = null;
function invalidate() { _cache = null; }

function getAllData(): Record<string, WeekData> {
  if (_cache) return _cache;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    _cache = raw ? JSON.parse(raw) : {};
    return _cache!;
  } catch {
    _cache = {};
    return _cache;
  }
}

function makeKey(year: number, week: number) {
  return `${year}-W${String(week).padStart(2, '0')}`;
}

export function getWeekData(year: number, week: number): WeekData {
  const all = getAllData();
  const key = makeKey(year, week);
  return all[key] || getEmptyWeekData(year, week);
}

export function saveWeekData(data: WeekData): void {
  const all = getAllData();
  const key = makeKey(data.year, data.week);
  all[key] = data;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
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
  const raw = localStorage.getItem(STORAGE_KEY);
  return raw || '{}';
}

export function importAllData(json: string): number {
  const parsed = JSON.parse(json) as Record<string, WeekData>;
  const existing = getAllData();
  const merged = { ...existing, ...parsed };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
  invalidate();
  return Object.keys(parsed).length;
}
