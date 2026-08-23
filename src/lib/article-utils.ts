import { ArticleRow } from './article-types';
import { getArticleWeekData, getAvailableArticleWeeks } from './article-storage';

/** Drempels voor actie-detectie op basis van historie */
export const ACTIE_LOOKBACK_WEEKS = 4;      // aantal weken historie
export const ACTIE_MIN_WEEKS = 2;           // minimaal aantal historieweken met verkoop
export const ACTIE_PRICE_DROP = 0.05;       // gem. prijs minimaal 5% lager
export const ACTIE_VOLUME_LIFT = 0.15;      // volume minimaal 15% hoger

const gemPrijsVan = (a: ArticleRow) =>
  a.totaalAantal > 0 ? a.totaalOmzet / a.totaalAantal : 0;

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
      if (a.totaalAantal <= 0) continue;
      let e = hist.get(a.artikelNr);
      if (!e) { e = { prijzen: [], aantallen: [] }; hist.set(a.artikelNr, e); }
      e.prijzen.push(gemPrijsVan(a));
      e.aantallen.push(a.totaalAantal);
    }
  }

  for (const a of current.articles) {
    const gem = gemPrijsVan(a);
    const e = hist.get(a.artikelNr);

    if (!e || e.prijzen.length < ACTIE_MIN_WEEKS) {
      if (isActieViaPrijsveld(a)) result.add(a.artikelNr);
      continue;
    }

    const avg = (arr: number[]) => arr.reduce((s, v) => s + v, 0) / arr.length;
    const basePrijs = avg(e.prijzen.filter(p => p > 0));
    const baseAantal = avg(e.aantallen);

    if (!basePrijs || gem <= 0 || a.totaalAantal <= 0) continue;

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
 */
export function isActieArtikel(a: ArticleRow, year?: number, week?: number): boolean {
  if (year !== undefined && week !== undefined) {
    return getActieSet(year, week).has(a.artikelNr);
  }
  return isActieViaPrijsveld(a);
}
