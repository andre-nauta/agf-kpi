import { getMonthForWeek } from '@/lib/kpi-types';

export interface MonthGroup {
  month: number;
  startWeek: number;
  endWeek: number;
  gridColumnStart: number;
  gridColumnEnd: number;
}

export function getMonthGroups(year: number, weeksInYear: number): MonthGroup[] {
  const groups: Omit<MonthGroup, 'gridColumnStart' | 'gridColumnEnd'>[] = [];
  let previousMonth = -1;

  for (let week = 1; week <= weeksInYear; week++) {
    const month = getMonthForWeek(year, week);
    if (month !== previousMonth) {
      groups.push({ month, startWeek: week, endWeek: week });
    } else {
      groups[groups.length - 1].endWeek = week;
    }
    previousMonth = month;
  }

  return groups.map(group => ({
    ...group,
    gridColumnStart: group.startWeek + 1,
    gridColumnEnd: group.endWeek + 2,
  }));
}
