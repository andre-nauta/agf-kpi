import { describe, expect, it } from 'vitest';
import { formatDailyPercentageChange } from '../lib/daily-percentage-change';

describe('daily percentage change compared with the previous week', () => {
  it('rounds the change to whole percentages for all three daily metrics', () => {
    expect(formatDailyPercentageChange(1125, 1000)).toBe('+13%');
    expect(formatDailyPercentageChange(87, 100)).toBe('−13%');
    expect(formatDailyPercentageChange(12.34, 12)).toBe('+3%');
  });

  it('shows zero without a negative sign when the rounded change is zero', () => {
    expect(formatDailyPercentageChange(99.9, 100)).toBe('0%');
    expect(formatDailyPercentageChange(100, 100)).toBe('0%');
  });

  it('does not claim a percentage when the comparison value is missing', () => {
    expect(formatDailyPercentageChange(100, 0)).toBe('—');
    expect(formatDailyPercentageChange(0, 0)).toBe('—');
    expect(formatDailyPercentageChange(0, 100)).toBe('−100%');
  });
});