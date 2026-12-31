import { describe, expect, it } from 'vitest';
import {
  ArticleSalesWeek,
  formatAverageWeeklySales,
  getAverageWeeklySales,
  selectRecentArticleWeeks,
} from '../lib/oos-article-sales';

const week = (year: number, weekNumber: number, sales: Record<string, number>): ArticleSalesWeek => ({
  year,
  week: weekNumber,
  articles: Object.entries(sales).map(([artikelNr, totaalAantal]) => ({ artikelNr, totaalAantal })),
});

describe('selectRecentArticleWeeks', () => {
  it('selecteert de laatste vier weken over jaargrenzen heen zonder de input te wijzigen', () => {
    const periods = [
      { year: 2026, week: 2 },
      { year: 2025, week: 51 },
      { year: 2026, week: 1 },
      { year: 2025, week: 52 },
      { year: 2026, week: 3 },
    ];

    expect(selectRecentArticleWeeks(periods)).toEqual([
      { year: 2025, week: 52 },
      { year: 2026, week: 1 },
      { year: 2026, week: 2 },
      { year: 2026, week: 3 },
    ]);
    expect(periods[0]).toEqual({ year: 2026, week: 2 });
    expect(selectRecentArticleWeeks(periods, 0)).toEqual([]);
  });
});

describe('getAverageWeeklySales', () => {
  const weeks = [
    week(2026, 1, { '1001': 10, '2002': 8 }),
    week(2026, 2, { '1001': 20 }),
    week(2026, 3, { '2002': 4 }),
    week(2026, 4, { '1001': 30 }),
  ];

  it('deelt de verkoop door alle vier weken, ook als een artikel een week ontbreekt', () => {
    expect(getAverageWeeklySales('1001', weeks)).toBe(15);
    expect(getAverageWeeklySales('2002', weeks)).toBe(3);
  });

  it('geeft nul voor een artikel zonder verkoop in de recente weken', () => {
    expect(getAverageWeeklySales('9999', weeks)).toBe(0);
    expect(getAverageWeeklySales('1001', [])).toBe(0);
  });

  it('houdt verschillende artikelnummers afzonderlijk', () => {
    const linkedNumberWeeks = [
      week(2026, 1, { '1001': 10 }),
      week(2026, 2, { '1180': 40 }),
    ];

    expect(getAverageWeeklySales('1001', linkedNumberWeeks)).toBe(5);
    expect(getAverageWeeklySales('1180', linkedNumberWeeks)).toBe(20);
  });
});

describe('formatAverageWeeklySales', () => {
  it('formatteert stuks en gewicht met een Nederlandse decimaal', () => {
    expect(formatAverageWeeklySales(12.25, false)).toBe('12,3 st');
    expect(formatAverageWeeklySales(3.25, true)).toBe('3,3 kg');
    expect(formatAverageWeeklySales(0, false)).toBe('0 st');
  });
});
