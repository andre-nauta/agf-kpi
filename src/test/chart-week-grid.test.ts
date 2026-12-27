import { describe, expect, it } from 'vitest';
import { formatWeekGridLabel, WEEK_GRID_WEEKS } from '@/lib/chart-week-grid';

describe('WEEK_GRID_WEEKS', () => {
  it('plaatst een referentielijn elke vier weken vanaf week 1 tot en met week 53', () => {
    expect(WEEK_GRID_WEEKS).toEqual([1, 5, 9, 13, 17, 21, 25, 29, 33, 37, 41, 45, 49, 53]);
  });
});

describe('formatWeekGridLabel', () => {
  it('ondersteunt numerieke, korte en met nullen aangevulde weeklabels', () => {
    expect(formatWeekGridLabel(5, 'number')).toBe(5);
    expect(formatWeekGridLabel(5, 'W')).toBe('W5');
    expect(formatWeekGridLabel(5, 'W00')).toBe('W05');
  });
});
