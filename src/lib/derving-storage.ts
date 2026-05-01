import { WeekDervingData } from './derving-types';

const STORAGE_KEY = 'kpi-derving-data';

function getAll(): Record<string, WeekDervingData> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch { return {}; }
}

const k = (y: number, w: number) => `${y}-W${String(w).padStart(2, '0')}`;

export function getDervingWeek(year: number, week: number): WeekDervingData | null {
  return getAll()[k(year, week)] || null;
}

export function saveDervingWeek(data: WeekDervingData): void {
  const all = getAll();
  all[k(data.year, data.week)] = data;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
}

export function getAvailableDervingWeeks(): { year: number; week: number }[] {
  return Object.values(getAll())
    .map(d => ({ year: d.year, week: d.week }))
    .sort((a, b) => a.year !== b.year ? a.year - b.year : a.week - b.week);
}

export function exportDervingData(): string {
  return localStorage.getItem(STORAGE_KEY) || '{}';
}

export function importDervingData(json: string): void {
  const parsed = JSON.parse(json);
  const existing = getAll();
  const merged = { ...existing, ...parsed };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
}