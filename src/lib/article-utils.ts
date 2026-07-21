import { ArticleRow } from './article-types';

/**
 * Bepaalt of een artikel als "actie"/promotioneel beschouwd wordt.
 * Logica: als de basis prijs (uit de PDF) meer dan €0.20 hoger is
 * dan de gerealiseerde gemiddelde prijs (omzet / aantal), dan is
 * het artikel waarschijnlijk in de aanbieding geweest.
 */
export function isActieArtikel(a: ArticleRow): boolean {
  const gemPrijs = a.totaalAantal > 0 ? a.totaalOmzet / a.totaalAantal : 0;
  return gemPrijs > 0 && a.prijs > 0 && (a.prijs - gemPrijs) > 0.20;
}
