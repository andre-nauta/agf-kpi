import { describe, expect, it } from 'vitest';
import { getMonthGroups } from '@/lib/calendar-months';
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
