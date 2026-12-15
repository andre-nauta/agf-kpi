"use client";

/** Koppeling van artikelnummers die hetzelfde product zijn.
 *  Een oud artikelnummer krijgt in de meta het veld 'opvolgdDoor' met het
 *  nieuwe artikelnummer. De keten wordt bij het lezen gevolgd, de ruwe
 *  weekdata blijft onaangetast. Voorbeeld:
 *    meta['1001'].opvolgdDoor = '1050'
 *    meta['1050'].opvolgdDoor = '1180'
 *  => resolveArtikelNr('1001') = '1180', groep = ['1001','1050','1180']. */

import { getAllMeta } from './article-meta-storage';
import { getArticleWeekData } from './article-storage';
import { ArticleRow, WeekArticleData, SALE_DAYS } from './article-types';

const MAX_KETEN = 10;

/** Volg opvolgdDoor-ketens tot het hoofdartikel (het nieuwste nummer).
 *  Lussen worden afgekapt na MAX_KETEN stappen. */
export function resolveArtikelNr(artikelNr: string): string {
  let cur = artikelNr;
  for (let i = 0; i < MAX_KETEN; i++) {
    const next = getAllMeta()[cur]?.opvolgdDoor;
    if (!next || next === cur) return cur;
    cur = next;
  }
  return cur;
}

/** Diepte in de keten (0 = hoofdartikel, hoger = ouder nummer). */
function ketenDiepte(nr: string, meta: ReturnType<typeof getAllMeta>): number {
  let d = 0;
  let cur = nr;
  while (d < MAX_KETEN) {
    const next = meta[cur]?.opvolgdDoor;
    if (!next || next === cur) break;
    cur = next;
    d++;
  }
  return d;
}

/** Groepscache: voorkomt dat elke celrendering de hele meta doorloopt. */
let _groepCache = new Map<string, string[]>();
if (typeof window !== 'undefined') {
  window.addEventListener('article-meta-changed', () => { _groepCache = new Map(); });
}

/** Alle artikelnummers die hetzelfde product zijn (oudste eerst, hoofdartikel laatst). */
export function getArtikelGroep(artikelNr: string): string[] {
  const root = resolveArtikelNr(artikelNr);
  const hit = _groepCache.get(root);
  if (hit) return hit;
  const meta = getAllMeta();
  const diepte = new Map<string, number>();
  const groep: string[] = [];
  for (const nr of Object.keys(meta)) {
    if (resolveArtikelNr(nr) === root) {
      groep.push(nr);
      diepte.set(nr, ketenDiepte(nr, meta));
    }
  }
  if (!groep.includes(root)) { groep.push(root); diepte.set(root, 0); }
  groep.sort((a, b) =>
    (diepte.get(a) ?? 0) - (diepte.get(b) ?? 0) ||
    a.localeCompare(b, 'nl', { numeric: true }));
  _groepCache.set(root, groep);
  return groep;
}

/** Keten als leesbare tekst, bijv. "1001 → 1050 → 1180". */
export function formatKeten(artikelNr: string): string {
  return getArtikelGroep(artikelNr).join(' → ');
}

/** Tel meerdere weekrijen (dezelfde productgroep) op tot één rij onder het
 *  hoofdartikelnummer. Statische info komt van de hoofdstrook, met de eerste
 *  rij als fallback als de hoofdstrook in die week ontbreekt. */
export function mergeArticleRows(rows: ArticleRow[], rootNr: string): ArticleRow {
  const dagen = {} as ArticleRow['dagen'];
  for (const d of SALE_DAYS) dagen[d] = { aantal: 0, omzet: 0 };
  let totaalAantal = 0;
  let totaalOmzet = 0;
  let prijs = 0;
  let info: Pick<ArticleRow, 'merk' | 'omschrijving' | 'inhoud' | 'isWeighed'> | null = null;
  const fallbackInfo = rows[0];
  for (const r of rows) {
    for (const d of SALE_DAYS) {
      dagen[d].aantal += r.dagen[d]?.aantal || 0;
      dagen[d].omzet += r.dagen[d]?.omzet || 0;
    }
    totaalAantal += r.totaalAantal;
    totaalOmzet += r.totaalOmzet;
    if (!prijs && r.prijs > 0) prijs = r.prijs;
    if (r.artikelNr === rootNr && !info) {
      info = { merk: r.merk, omschrijving: r.omschrijving, inhoud: r.inhoud, isWeighed: r.isWeighed };
    }
  }
  const src = info ?? { merk: fallbackInfo.merk, omschrijving: fallbackInfo.omschrijving, inhoud: fallbackInfo.inhoud, isWeighed: fallbackInfo.isWeighed };
  return {
    artikelNr: rootNr,
    ...src,
    prijs: prijs || fallbackInfo.prijs,
    dagen,
    totaalAantal,
    totaalOmzet,
  };
}

/** Weekdata waarbij samengevoegde nummers één rij vormen per productgroep,
 *  gelabeld met het hoofdartikelnummer. */
export function getMergedWeekArticleData(year: number, week: number): WeekArticleData | null {
  const wk = getArticleWeekData(year, week);
  if (!wk) return null;
  const groups = new Map<string, ArticleRow[]>();
  for (const a of wk.articles) {
    const root = resolveArtikelNr(a.artikelNr);
    const list = groups.get(root);
    if (list) list.push(a);
    else groups.set(root, [a]);
  }
  const articles: ArticleRow[] = [];
  for (const [root, rows] of groups) {
    articles.push(rows.length === 1 ? rows[0] : mergeArticleRows(rows, root));
  }
  return { ...wk, articles };
}

/** Zoekt de losse verkooprij van precies dit artikelnummer (zonder koppelingen),
 *  voor de uitgesplitste weergave. */
export function findExactArticleRow(year: number, week: number, artikelNr: string): ArticleRow | null {
  const wk = getArticleWeekData(year, week);
  return wk?.articles.find(a => a.artikelNr === artikelNr) ?? null;
}

/** Zoekt in een week de (samengevoegde) verkooprij van een productgroep. */
export function findMergedArticleRow(year: number, week: number, artikelNr: string): ArticleRow | null {
  const wk = getArticleWeekData(year, week);
  if (!wk) return null;
  const root = resolveArtikelNr(artikelNr);
  const rows = wk.articles.filter(a => resolveArtikelNr(a.artikelNr) === root);
  if (!rows.length) return null;
  return rows.length === 1 ? rows[0] : mergeArticleRows(rows, root);
}
