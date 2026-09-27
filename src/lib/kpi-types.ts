export const DAYS = ['maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'] as const;
export type Day = typeof DAYS[number];

export const DAY_LABELS: Record<Day, string> = {
  maandag: 'Ma',
  dinsdag: 'Di',
  woensdag: 'Wo',
  donderdag: 'Do',
  vrijdag: 'Vr',
  zaterdag: 'Za',
};

export interface DayData {
  omzet: number;
  klanten: number;
}

export interface WeekData {
  year: number;
  week: number; // 1-53
  days: Record<Day, DayData>;
  weekOmzet?: number; // Manually entered week total (overrides sum of days)
  dervingEuro?: number; // Derving in euros (whole number)
  dervingPercentage?: number; // Derving percentage (2 decimals)
}

export function getEmptyWeekData(year: number, week: number): WeekData {
  const days = {} as Record<Day, DayData>;
  for (const day of DAYS) {
    days[day] = { omzet: 0, klanten: 0 };
  }
  return { year, week, days };
}

export function calcBesteding(omzet: number, klanten: number): number {
  if (klanten === 0) return 0;
  return omzet / klanten;
}

export function weekTotals(week: WeekData) {
  let sumOmzet = 0;
  let totalKlanten = 0;
  for (const day of DAYS) {
    sumOmzet += week.days[day].omzet;
    totalKlanten += week.days[day].klanten;
  }
  // Use manually entered weekOmzet if set, otherwise sum of days
  const totalOmzet = (week.weekOmzet && week.weekOmzet > 0) ? week.weekOmzet : sumOmzet;
  return {
    omzet: totalOmzet,
    klanten: totalKlanten,
    besteding: calcBesteding(totalOmzet, totalKlanten),
    dervingEuro: week.dervingEuro ?? 0,
    dervingPercentage: week.dervingPercentage ?? 0,
  };
}

// Get ISO week number
export function getISOWeek(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
}

export function getWeeksInYear(year: number): number {
  const d = new Date(year, 11, 28);
  return getISOWeek(d);
}

// Bepaal welke maand een week in valt (week begint op maandag)
// Als week 1 in December valt (van het vorige jaar), wordt het als January beschouwd
export function getMonthForWeek(year: number, week: number): number {
  const jan4 = new Date(year, 0, 4);
  const dayOfWeek = jan4.getDay() || 7; // maandag = 1
  const weekStart = new Date(jan4);
  weekStart.setDate(jan4.getDate() + (week - 1) * 7 - (dayOfWeek - 1));
  const month = weekStart.getMonth();
  // Week 1 dat valt in December van het vorige jaar -> beschouw het als January
  if (week === 1 && month === 11) {
    return 0;
  }
  return month;
}
