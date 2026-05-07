import { WeekArticleData } from './article-types';

const STORAGE_KEY = 'kpi-article-data';

// In-memory cache — vermijdt herhaalde JSON.parse van grote localStorage payloads.
let _cache: Record<string, WeekArticleData> | null = null;
function invalidate() { _cache = null; }

function getAllData(): Record<string, WeekArticleData> {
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

export function getArticleWeekData(year: number, week: number): WeekArticleData | null {
  const all = getAllData();
  return all[makeKey(year, week)] || null;
}

export function saveArticleWeekData(data: WeekArticleData): void {
  const all = getAllData();
  all[makeKey(data.year, data.week)] = data;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  invalidate();
}

export function deleteArticleWeekData(year: number, week: number): void {
  const all = getAllData();
  delete all[makeKey(year, week)];
  localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  invalidate();
}

export function getAvailableArticleWeeks(): { year: number; week: number }[] {
  const all = getAllData();
  return Object.values(all)
    .map(d => ({ year: d.year, week: d.week }))
    .sort((a, b) => a.year !== b.year ? a.year - b.year : a.week - b.week);
}

export function exportArticleData(): string {
  return localStorage.getItem(STORAGE_KEY) || '{}';
}

export function importArticleData(json: string): void {
  const parsed = JSON.parse(json);
  const existing = getAllData();
  const merged = { ...existing, ...parsed };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
  invalidate();
}