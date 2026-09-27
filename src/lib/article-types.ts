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
  merk: string;
  omschrijving: string;
  inhoud: string;      // e.g. "1 St", "500 gr", "1,000 gr"
  isWeighed: boolean;  // true if sold by weight (uses weight column instead of #)
  prijs: number;
  dagen: Record<SaleDay, ArticleDaySales>;
  totaalAantal: number;
  totaalOmzet: number;
}

export interface WeekArticleData {
  year: number;
  week: number;
  dateRange: string;   // e.g. "30-03-2026 Tot 05-04-2026"
  articles: ArticleRow[];
}

/** Handmatig beheerbare actiestatus per artikel per week. */
export type ActieType = 'none' | 'week' | 'weekend' | 'weekend-nieuwsbrief' | 'eigen-actie';
