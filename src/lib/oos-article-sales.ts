export interface ArticleSalesPeriod {
  year: number;
  week: number;
}

export interface ArticleSalesWeek extends ArticleSalesPeriod {
  articles: Array<{
    artikelNr: string;
    totaalAantal: number;
  }>;
}

export function selectRecentArticleWeeks<T extends ArticleSalesPeriod>(periods: readonly T[], count = 4): T[] {
  const limit = Math.max(0, Math.floor(count));
  const sorted = [...periods].sort((a, b) => a.year !== b.year ? a.year - b.year : a.week - b.week);
  return sorted.slice(Math.max(0, sorted.length - limit));
}

export function getAverageWeeklySales(artikelNr: string, weeks: readonly ArticleSalesWeek[]): number {
  if (!weeks.length) return 0;
  let total = 0;
  for (const week of weeks) {
    for (const article of week.articles) {
      if (article.artikelNr === artikelNr) total += article.totaalAantal;
    }
  }
  return total / weeks.length;
}

export function formatAverageWeeklySales(value: number, isWeighed: boolean): string {
  const formatted = value.toLocaleString('nl-NL', { maximumFractionDigits: 1 });
  return `${formatted} ${isWeighed ? 'kg' : 'st'}`;
}
