import { describe, expect, it } from 'vitest';
import {
  formatWeekBoundaryValue,
  formatWeekGridLabel,
  getWeekBoundaryPosition,
  WEEK_BOUNDARY_WEEKS,
  WEEK_GRID_WEEKS,
} from '@/lib/chart-week-grid';

describe('WEEK_GRID_WEEKS', () => {
  it('plaatst een referentielijn elke vier weken vanaf week 1 tot en met week 53', () => {
    expect(WEEK_GRID_WEEKS).toEqual([1, 5, 9, 13, 17, 21, 25, 29, 33, 37, 41, 45, 49, 53]);
  });
});

describe('WEEK_BOUNDARY_WEEKS', () => {
  it('plaatst een grens tussen elk blok van vier weken', () => {
    expect(WEEK_BOUNDARY_WEEKS).toEqual([4, 8, 12, 16, 20, 24, 28, 32, 36, 40, 44, 48, 52]);
  });
});

describe('weeklabel- en grenspositionering', () => {
  it('ondersteunt numerieke, korte en met nullen aangevulde weeklabels', () => {
    expect(formatWeekGridLabel(5, 'number')).toBe(5);
    expect(formatWeekGridLabel(5, 'W')).toBe('W5');
    expect(formatWeekGridLabel(5, 'W00')).toBe('W05');
  });

  it('positioneert grenzen tussen weken op categorische en numerieke assen', () => {
    expect(formatWeekBoundaryValue(4, 'W', 'category')).toBe('W4');
    expect(formatWeekBoundaryValue(4, 'number', 'number')).toBe(4.5);
    expect(getWeekBoundaryPosition('category')).toBe('end');
    expect(getWeekBoundaryPosition('number')).toBe('middle');
  });
});
