import { ArticleRow, SALE_DAYS, SaleDay, ArticleDaySales, WeekArticleData } from './article-types';
import { ArticleMeta, ArticleMetaFile } from './article-meta-types';

/** Volledig verrijk artikel voor de UI: combineert compacte weekregel + stamdata. */
export interface EnrichedArticleRow {
  artikelNr: string;
  merk: string;
  omschrijving: string;
  inhoud: string;
  isWeighed: boolean;
  prijs: number;
  dagen: Record<SaleDay, ArticleDaySales>;
  totaalAantal: number;
  totaalOmzet: number;
}

/** Bereken totaalAantal en totaalOmzet altijd vanuit de 6 verkoopdagen (ma–za). */
export function calcArticleTotals(dagen: Record<SaleDay, ArticleDaySales>): { totaalAantal: number; totaalOmzet: number } {
  let totaalAantal = 0;
  let totaalOmzet = 0;
  for (const day of SALE_DAYS) {
    const d = dagen[day];
    if (d) {
      totaalAantal += d.aantal;
      totaalOmzet += d.omzet;
    }
  }
  return {
    totaalAantal: Math.round(totaalAantal * 10) / 10,
    totaalOmzet: Math.round(totaalOmzet * 100) / 100,
  };
}

/** Maak een Map<artikelNr, ArticleMeta> voor efficiënte opzoeking. */
export function buildMetaMap(meta: Record<string, ArticleMeta>): Map<string, ArticleMeta> {
  return new Map(Object.entries(meta));
}

/**
 * Verrijk een compacte weekregel met centrale artikelstamdata.
 *
 * Prioriteitsregels:
 * - Verkoopcijfers, prijs en dagen komen uit de weekregel.
 * - merk, omschrijving, inhoud, isWeighed komen uit ArticleMeta.
 * - Alleen bij oude data mag de tijdelijke waarde op de weekregel als fallback.
 * - Zichtbare productnaam: naamOverride > stamdata omschrijving > weekregel omschrijving > 'Artikel {artikelNr}'.
 * - totaalAantal/totaalOmzet worden altijd berekend uit de 6 dagen.
 */
export function enrichArticleRow(row: ArticleRow, metaMap: Map<string, ArticleMeta>): EnrichedArticleRow {
  const meta = metaMap.get(row.artikelNr);
  const isWeighed = meta?.isWeighed ?? row.isWeighed ?? false;
  const { totaalAantal, totaalOmzet } = calcArticleTotals(row.dagen);

  return {
    artikelNr: row.artikelNr,
    merk: meta?.merk ?? row.merk ?? '',
    omschrijving: meta?.naamOverride || meta?.omschrijving || row.omschrijving || `Artikel ${row.artikelNr}`,
    inhoud: meta?.inhoud ?? row.inhoud ?? '',
    isWeighed,
    prijs: row.prijs,
    dagen: row.dagen,
    totaalAantal,
    totaalOmzet,
  };
}

/** Batch-verrijk: één Map voor alle rijen (niet per rij opnieuwkijkken). */
export function enrichArticleRows(rows: ArticleRow[], metaMap: Map<string, ArticleMeta>): EnrichedArticleRow[] {
  return rows.map(row => enrichArticleRow(row, metaMap));
}

/**
 * Voeg master data toe aan de centrale metadata wanneer velden ontbreken.
 * Bestaande waarden (ook uit vorige PDF-imports) worden nooit overschreven.
 * bestelgroep, tags, naamOverride blijven onaangeroerd.
 * Retourneert true als de meta aangepast is.
 */
export function upsertMasterData(metaFile: ArticleMetaFile, rows: ArticleRow[]): boolean {
  let changed = false;
  for (const row of rows) {
    if (!row.artikelNr) continue;
    const existing = metaFile.meta[row.artikelNr];

    let updated: ArticleMeta;
    if (existing) {
      updated = { ...existing };
      let localChanged = false;
      if (row.merk && !updated.merk) { updated.merk = row.merk; localChanged = true; }
      if (row.omschrijving && !updated.omschrijving) { updated.omschrijving = row.omschrijving; localChanged = true; }
      if (row.inhoud && !updated.inhoud) { updated.inhoud = row.inhoud; localChanged = true; }
      if (row.isWeighed !== undefined && updated.isWeighed === undefined) { updated.isWeighed = row.isWeighed; localChanged = true; }
      if (localChanged) {
        metaFile.meta[row.artikelNr] = updated;
        changed = true;
      }
    } else if (row.merk || row.omschrijving || row.inhoud || row.isWeighed !== undefined) {
      // Nieuw artikel: alleen master data opslaan, bestelgroep/tags/naamOverride leeg laten
      metaFile.meta[row.artikelNr] = {
        artikelNr: row.artikelNr,
        merk: row.merk || undefined,
        omschrijving: row.omschrijving || undefined,
        inhoud: row.inhoud || undefined,
        isWeighed: row.isWeighed,
      };
      changed = true;
    }
  }
  return changed;
}

/**
 * Strip master data velden (merk, omschrijving, inhoud, isWeighed, totaalAantal, totaalOmzet)
 * uit een compacte verkoopregel. Retourneert een nieuw object, laat origineel onaangeroerd.
 */
export function stripMasterData(row: ArticleRow): ArticleRow {
  const { merk, omschrijving, inhoud, isWeighed, totaalAantal, totaalOmzet, ...compact } = row;
  return compact as ArticleRow;
}

/** Strip master data uit alle artikelen in een week. */
export function stripWeekData(data: WeekArticleData): WeekArticleData {
  return {
    ...data,
    articles: data.articles.map(stripMasterData),
  };
}

/** Display-naam: naamOverride > omschrijving (al verrijk) > fallback */
export function displayNameFor(omschrijving: string, naamOverride: string | undefined, artikelNr: string): string {
  return naamOverride || omschrijving || `Artikel ${artikelNr}`;
}

/**
 * Haal totaalAantal en totaalOmzet uit een rij. Gebruik opgeslagen waarde
 * (oude data) als beschikbaar, anders bereken vanuit de dagcijfers.
 */
export function getArticleTotals(row: ArticleRow): { totaalAantal: number; totaalOmzet: number } {
  if (row.totaalAantal !== undefined && row.totaalOmzet !== undefined) {
    return { totaalAantal: row.totaalAantal, totaalOmzet: row.totaalOmzet };
  }
  return calcArticleTotals(row.dagen);
 }
