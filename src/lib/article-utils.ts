import { ArticleRow } from './article-types';
import { getArticleWeekData, getAvailableArticleWeeks } from './article-storage';
import { getArtikelActieOverride } from './article-actie-storage';
import type { ActieType } from './article-types';
import { getArticleTotals } from './article-enrichment';

/** Drempels voor actie-detectie op basis van historie */
export const ACTIE_LOOKBACK_WEEKS = 4;      // aantal weken historie
export const ACTIE_MIN_WEEKS = 2;           // minimaal aantal historieweken met verkoop
export const ACTIE_PRICE_DROP = 0.10;       // gem. prijs minimaal 10% lager
export const ACTIE_VOLUME_LIFT = 0.30;      // volume minimaal 30% hoger

const gemPrijsVan = (a: ArticleRow) => {
  const t = getArticleTotals(a);
  return t.totaalAantal > 0 ? t.totaalOmzet / t.totaalAantal : 0;
};

/**
 * Fallback (oude) bepaling: basisprijs uit de PDF vergeleken met de
 * gerealiseerde gemiddelde prijs. Alleen gebruikt als er geen historie is,
 * want de bronprijs is niet altijd betrouwbaar.
 */
function isActieViaPrijsveld(a: ArticleRow): boolean {
  const gem = gemPrijsVan(a);
  return gem > 0 && a.prijs > 0 && (a.prijs - gem) > 0.20;
}

const actieCache = new Map<string, Set<string>>();

/** Wist de cache met actie-berekeningen (na import van nieuwe weekdata) */
export function clearActieCache() {
  actieCache.clear();
}

/**
 * Bepaalt de actiestatus voor een artikel in een specifieke week,
 * met prioriteit voor handmatig ingestelde overrides.
 * @returns ActieType ('none', 'week', 'weekend', 'weekend-nieuwsbrief', 'eigen-actie')
 */
export function getArtikelActieType(artikelNr: string, year: number, week: number): ActieType {
  // 1. Controleer eerst of er een handmatige override bestaat
  const override = getArtikelActieOverride(artikelNr, year, week);
  if (override !== undefined) {
    return override;
  }

  // 2. Geen override → val terug op automatische detectie
  const isActie = getActieSet(year, week).has(artikelNr);
  return isActie ? 'week' : 'none';
}

/**
 * Bepaalt welke artikelen in een week in de actie zaten:
 * de gemiddelde prijs is lager dan het gemiddelde van de voorgaande weken
 * EN er is meer van het artikel verkocht dan gemiddeld in die weken.
 */
export function getActieSet(year: number, week: number): Set<string> {
  const key = `${year}-${week}`;
  const hit = actieCache.get(key);
  if (hit) return hit;

  const result = new Set<string>();
  const current = getArticleWeekData(year, week);
  if (!current) {
    actieCache.set(key, result);
    return result;
  }

  // Voorgaande weken (nieuwste eerst), ook over de jaargrens heen
  const prior = getAvailableArticleWeeks()
    .filter(w => w.year < year || (w.year === year && w.week < week))
    .sort((a, b) => (b.year - a.year) || (b.week - a.week))
    .slice(0, ACTIE_LOOKBACK_WEEKS)
    .map(w => getArticleWeekData(w.year, w.week))
    .filter((d): d is NonNullable<typeof d> => !!d);

  // Historie per artikelnummer
  const hist = new Map<string, { prijzen: number[]; aantallen: number[] }>();
  for (const wk of prior) {
    for (const a of wk.articles) {
      const t = getArticleTotals(a);
      if (t.totaalAantal <= 0) continue;
      let e = hist.get(a.artikelNr);
      if (!e) { e = { prijzen: [], aantallen: [] }; hist.set(a.artikelNr, e); }
      e.prijzen.push(gemPrijsVan(a));
      e.aantallen.push(t.totaalAantal);
    }
  }

  for (const a of current.articles) {
    const gem = gemPrijsVan(a);
    const t = getArticleTotals(a);
    const e = hist.get(a.artikelNr);

    if (!e || e.prijzen.length < ACTIE_MIN_WEEKS) {
      if (isActieViaPrijsveld(a)) result.add(a.artikelNr);
      continue;
    }

    const avg = (arr: number[]) => arr.reduce((s, v) => s + v, 0) / arr.length;
    const basePrijs = avg(e.prijzen.filter(p => p > 0));
    const baseAantal = avg(e.aantallen);

    if (!basePrijs || gem <= 0 || t.totaalAantal <= 0) continue;

    const goedkoper = gem <= basePrijs * (1 - ACTIE_PRICE_DROP);
    const meerVerkocht = a.totaalAantal >= baseAantal * (1 + ACTIE_VOLUME_LIFT);

    if (goedkoper && meerVerkocht) result.add(a.artikelNr);
  }

  actieCache.set(key, result);
  return result;
}

/**
 * Bepaalt of een artikel als "actie"/promotioneel beschouwd wordt.
 * Geef year/week mee voor de historie-gebaseerde bepaling (aanbevolen);
 * zonder week valt de logica terug op de prijsvergelijking uit de bron.
 * Handmatige overrides hebben voorrang boven automatische detectie.
 */
export function isActieArtikel(a: ArticleRow, year?: number, week?: number): boolean {
  // Check for manual override first (only when year/week provided)
  if (year !== undefined && week !== undefined) {
    const override = getArtikelActieOverride(a.artikelNr, year, week);
    if (override !== undefined) {
      return override !== 'none';
    }
    return getActieSet(year, week).has(a.artikelNr);
  }
  return isActieViaPrijsveld(a);
}

/**
 * Actie-bepaling binnen een reeks weekwaarden van één artikel
 * (gebruikt voor de jaargrids): gemiddelde prijs lager dan de voorgaande
 * weken én meer verkocht dan gemiddeld in die weken.
 */
export function isActieInReeks(
  weeks: Record<number, { aantal: number; avgPrice: number }>,
  week: number,
): boolean {
  const cur = weeks[week];
  if (!cur || cur.aantal <= 0 || cur.avgPrice <= 0) return false;

  const prior: { aantal: number; avgPrice: number }[] = [];
  for (let w = week - 1; w >= 1 && prior.length < ACTIE_LOOKBACK_WEEKS; w--) {
    const d = weeks[w];
    if (d && d.aantal > 0 && d.avgPrice > 0) prior.push(d);
  }
  if (prior.length < ACTIE_MIN_WEEKS) return false;

  const basePrijs = prior.reduce((s, d) => s + d.avgPrice, 0) / prior.length;
  const baseAantal = prior.reduce((s, d) => s + d.aantal, 0) / prior.length;

  return (
    cur.avgPrice <= basePrijs * (1 - ACTIE_PRICE_DROP) &&
    cur.aantal >= baseAantal * (1 + ACTIE_VOLUME_LIFT)
  );
}
