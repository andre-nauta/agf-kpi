import { WeekData, getEmptyWeekData } from './kpi-types';

const STORAGE_KEY = 'kpi-data';

function getAllData(): Record<string, WeekData> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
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
  return Object.keys(parsed).length;
}
