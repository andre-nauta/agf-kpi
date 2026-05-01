export const DERV_DAYS = ['maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'] as const;
export type DervDay = typeof DERV_DAYS[number];

export const DERV_DAY_LABELS: Record<DervDay, string> = {
  maandag: 'Ma', dinsdag: 'Di', woensdag: 'Wo',
  donderdag: 'Do', vrijdag: 'Vr', zaterdag: 'Za',
};

export interface DervingArticleRow {
  classificatie: string;
  artikelNr: string;
  merk: string;
  omschrijving: string;
  inkoopprijs: number;
  verkoopprijs: number;
  dagen: Record<DervDay, number>; // derving in stuks per dag
  dervingStuks: number;       // totaal derving in stuks
  omzetStuks: number;         // verkoop in stuks van die week
  dervingPercentage: number;  // % stuks
  totaalDervingExclBtw: number; // euro's
}

export interface WeekDervingData {
  year: number;
  week: number;
  dateRange: string;
  articles: DervingArticleRow[];
  totaalDervingEuro: number;
  totaalOmzetStuks: number;
  totaalDervingStuks: number;
}