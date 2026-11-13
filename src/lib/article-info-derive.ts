import { WeekArticleData } from './article-types';
import { ArticleInfo } from './article-meta-types';

/**
 * Pure functie: leidt per artikelNr de statische artikelinfo af uit alle weekdata.
 * Weken worden van nieuw naar oud doorlopen; per veld wint de nieuwste week die
 * het veld gevuld heeft. Lege waarden worden overgeslagen zodat oudere weken als
 * fallback kunnen dienen (afspraak normalisatie: nieuwste week wint, per veld).
 */
export function deriveArticleInfo(all: Record<string, WeekArticleData> | null | undefined): Record<string, ArticleInfo> {
  const out: Record<string, ArticleInfo> = {};
  if (!all || typeof all !== 'object') return out;

  const weeks = Object.values(all)
    .filter((w): w is WeekArticleData => !!w && Array.isArray((w as WeekArticleData).articles))
    .sort((a, b) => (a.year !== b.year ? b.year - a.year : b.week - a.week)); // nieuwste eerst

  for (const wk of weeks) {
    for (const a of wk.articles) {
      if (!a || !a.artikelNr) continue;
      const cur = out[a.artikelNr] || (out[a.artikelNr] = {});
      if (!cur.merk && a.merk) cur.merk = a.merk;
      if (!cur.omschrijving && a.omschrijving) cur.omschrijving = a.omschrijving;
      if (!cur.inhoud && a.inhoud) cur.inhoud = a.inhoud;
      if (typeof cur.isWeighed !== 'boolean' && typeof a.isWeighed === 'boolean') cur.isWeighed = a.isWeighed;
    }
  }

  // Artikelen zonder enige info overslaan
  for (const nr of Object.keys(out)) {
    if (Object.keys(out[nr]).length === 0) delete out[nr];
  }
  return out;
}
