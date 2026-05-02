import { WeekArticleData } from './article-types';

const STORAGE_KEY = 'kpi-article-data';

function getAllData(): Record<string, WeekArticleData> {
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

export function getArticleWeekData(year: number, week: number): WeekArticleData | null {
  const all = getAllData();
  return all[makeKey(year, week)] || null;
}

export function saveArticleWeekData(data: WeekArticleData): void {
  const all = getAllData();
  all[makeKey(data.year, data.week)] = data;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
}

export function deleteArticleWeekData(year: number, week: number): void {
  const all = getAllData();
  delete all[makeKey(year, week)];
  localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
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
}