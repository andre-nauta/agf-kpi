export const SALE_DAYS = ['maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'] as const;
export type SaleDay = typeof SALE_DAYS[number];

export const SALE_DAY_LABELS: Record<SaleDay, string> = {
  maandag: 'Ma', dinsdag: 'Di', woensdag: 'Wo',
  donderdag: 'Do', vrijdag: 'Vr', zaterdag: 'Za',
};

export interface ArticleDaySales {
  aantal: number;    // quantity (pieces) or weight (kg) depending on isWeighed
  omzet: number;     // revenue in euros
}

export interface ArticleRow {
  artikelNr: string;
  prijs: number;
  dagen: Record<SaleDay, ArticleDaySales>;

  // Alleen tijdelijk toegestaan bij het lezen van oude data:
  merk?: string;
  omschrijving?: string;
  inhoud?: string;
  isWeighed?: boolean;

  // Alleen tijdelijk toegestaan bij het lezen van oude data:
  totaalAantal?: number;
  totaalOmzet?: number;
}

export interface WeekArticleData {
  year: number;
  week: number;
  dateRange: string;   // e.g. "30-03-2026 Tot 05-04-2026"
  articles: ArticleRow[];
}

/** Handmatig beheerbare actiestatus per artikel per week. */
export type ActieType = 'none' | 'week' | 'weekend' | 'weekend-nieuwsbrief' | 'eigen-actie';
