import { describe, expect, it } from 'vitest';
import { getCalendarQuarterGroups, getMonthGroups } from '@/lib/calendar-months';
import { getMonthForWeek, getWeeksInYear } from '@/lib/kpi-types';

describe('getMonthGroups', () => {
  it('laat elke maand bij de juiste weekcel beginnen en sluit kolommen aansluitend', () => {
    const year = 2026;
    const weeksInYear = getWeeksInYear(year);
    const groups = getMonthGroups(year, weeksInYear);

    expect(groups[0].startWeek).toBe(1);
    expect(groups[groups.length - 1].endWeek).toBe(weeksInYear);

    groups.forEach((group, index) => {
      expect(getMonthForWeek(year, group.startWeek)).toBe(group.month);
      expect(group.gridColumnStart).toBe(group.startWeek + 1);
      expect(group.gridColumnEnd).toBe(group.endWeek + 2);
      if (index > 0) expect(group.startWeek).toBe(groups[index - 1].endWeek + 1);
      if (group.startWeek > 1) expect(getMonthForWeek(year, group.startWeek - 1)).not.toBe(group.month);
    });
  });
});

describe('getCalendarQuarterGroups', () => {
  it.each([2026, 2027])('groepeert %i in vier aansluitend kwartalen over de juiste weekcellen', year => {
    const weeksInYear = getWeeksInYear(year);
    const months = getMonthGroups(year, weeksInYear);
    const groups = getCalendarQuarterGroups(year, weeksInYear);

    expect(groups.map(group => group.quarter)).toEqual([0, 1, 2, 3]);
    groups.forEach((group, index) => {
      const quarterMonths = months.slice(index * 3, index * 3 + 3);
      expect(group.startWeek).toBe(quarterMonths[0].startWeek);
      expect(group.endWeek).toBe(quarterMonths[2].endWeek);
      expect(getMonthForWeek(year, group.startWeek)).toBe(group.quarter * 3);
      expect(getMonthForWeek(year, group.endWeek)).toBe(group.quarter * 3 + 2);
      expect(group.gridColumnStart).toBe(group.startWeek + 1);
      expect(group.gridColumnEnd).toBe(group.endWeek + 2);
      if (index > 0) expect(group.startWeek).toBe(groups[index - 1].endWeek + 1);
    });
    expect(groups[0].startWeek).toBe(1);
    expect(groups[3].endWeek).toBe(weeksInYear);
  });
});
