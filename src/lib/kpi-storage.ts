import { WeekData, getEmptyWeekData } from './kpi-types';
import { dbGet, dbSet } from './local-db';

const STORAGE_KEY = 'all_weeks';

export async function getWeekData(year: number, week: number): Promise<WeekData> {
  const all = await dbGet('kpi', STORAGE_KEY) || {};
  const key = `${year}-W${String(week).padStart(2, '0')}`;
  return all[key] || getEmptyWeekData(year, week);
}

export async function saveWeekData(data: WeekData): Promise<void> {
  const all = await dbGet('kpi', STORAGE_KEY) || {};
  const key = `${data.year}-W${String(data.week).padStart(2, '0')}`;
  all[key] = data;
  await dbSet('kpi', STORAGE_KEY, all);
}

export async function getYearData(year: number): Promise<WeekData[]> {
  const all = await dbGet('kpi', STORAGE_KEY) || {};
  const results: WeekData[] = [];
  for (const [key, value] of Object.entries(all)) {
    if (key.startsWith(`${year}-`)) {
      results.push(value as WeekData);
    }
  }
  return results.sort((a, b) => a.week - b.week);
}