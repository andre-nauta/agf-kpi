import { isoWeekDateRange, OOS_STATUSES, OosStatus } from './oos-storage';
import { matchesArticleFilter } from './use-article-meta';
import { ArticleMeta, BESTELGROEPEN } from './article-meta-types';

export interface OosWeekPeriod {
  year: number;
  week: number;
}

export interface OosOverzichtFilters {
  bestelgroep: string;
  tag: string;
}

export interface OosWeekArticleInput {
  artikelNr: string;
  totaalAantal: number;
  omschrijving?: string;
  merk?: string;
  inhoud?: string;
}

export interface OosWeekRecordInput {
  artikelNr: string;
  datum: string;
  status?: OosStatus;
}

export interface OosWeekInput extends OosWeekPeriod {
  articles: OosWeekArticleInput[];
  oos: OosWeekRecordInput[];
}

export interface OosWeekStats extends OosWeekPeriod {
  oosDagen: number;
  oosArtikelen: number;
  verkochteArtikelen: number;
  artikelDagen: number;
  percentage: number;
}

export interface OosArtikelStats {
  artikelNr: string;
  omschrijving: string;
  merk: string;
  inhoud: string;
  bestelgroep: string;
  oosDagen: number;
  wekenMetOos: number;
  wekenMetVerkoop: number;
  artikelDagen: number;
  percentage: number;
}

export interface OosGroepStats {
  bestelgroep: string;
  oosDagen: number;
  artikelDagen: number;
  verkochteArtikelen: number;
  percentage: number;
}

export interface OosOverzicht {
  perWeek: OosWeekStats[];
  perArticle: OosArtikelStats[];
  perGroup: OosGroepStats[];
  totaal: {
    oosDagen: number;
    artikelDagen: number;
    percentage: number;
    wekenMetOos: number;
  };
}

export const ZONDER_BESTELGROEP = 'Zonder bestelgroep';

export function oosHeatColor(count: number, max: number): string {
  if (count <= 0) return '';
  const intensity = max > 0 ? Math.min(1, count / max) : 1;
  const gb = Math.round(255 - 190 * Math.max(0.15, intensity));
  return `rgb(255, ${gb}, ${gb})`;
}

export interface OosGroepWeekCard {
  bestelgroep: string;
  verkochteArtikelen: number;
  meerdereKeerOos: number;
  artikelenMetOos: number;
  percentage: number;
  oosDagen: number;
  legeVakkenPercentage: number;
}

export const TOTAAL_GROEP = 'Totaal';

interface GroepWeekStats {
  verkocht: Set<string>;
  metOos: Set<string>;
  meerdere: Set<string>;
  oosDagen: number;
}

function computeWeekGroepStats(
  week: OosWeekInput,
  meta: Record<string, ArticleMeta>,
  tagFilter: string,
  groepVan: (artikelNr: string) => string,
): Map<string, GroepWeekStats> {
  const matchTag = (nr: string) => matchesArticleFilter(nr, meta, '', tagFilter);
  const stats = new Map<string, GroepWeekStats>();
  const get = (naam: string) => {
    let s = stats.get(naam);
    if (!s) {
      s = { verkocht: new Set<string>(), metOos: new Set<string>(), meerdere: new Set<string>(), oosDagen: 0 };
      stats.set(naam, s);
    }
    return s;
  };

  for (const a of week.articles) {
    if (a.totaalAantal > 0 && matchTag(a.artikelNr)) {
      get(groepVan(a.artikelNr)).verkocht.add(a.artikelNr);
    }
  }

  const seen = new Set<string>();
  const oosCount = new Map<string, number>();
  for (const r of week.oos) {
    if (!matchTag(r.artikelNr)) continue;
    const k = `${r.datum}|${r.artikelNr}`;
    if (seen.has(k)) continue;
    seen.add(k);
    oosCount.set(r.artikelNr, (oosCount.get(r.artikelNr) ?? 0) + 1);
  }
  for (const [nr, count] of oosCount) {
    const s = get(groepVan(nr));
    s.metOos.add(nr);
    s.oosDagen += count;
    if (count > 1) s.meerdere.add(nr);
  }
  return stats;
}

function leegGroepCard(bestelgroep: string): OosGroepWeekCard {
  return {
    bestelgroep,
    verkochteArtikelen: 0,
    meerdereKeerOos: 0,
    artikelenMetOos: 0,
    percentage: 0,
    oosDagen: 0,
    legeVakkenPercentage: 0,
  };
}

function groepCardVanStats(bestelgroep: string, s: GroepWeekStats, dagen: number): OosGroepWeekCard {
  const verkocht = s.verkocht.size;
  const artikelenMetOos = s.metOos.size;
  return {
    bestelgroep,
    verkochteArtikelen: verkocht,
    meerdereKeerOos: s.meerdere.size,
    artikelenMetOos,
    percentage: verkocht > 0 ? (artikelenMetOos / verkocht) * 100 : 0,
    oosDagen: s.oosDagen,
    legeVakkenPercentage: verkocht > 0 ? (s.oosDagen / (verkocht * dagen)) * 100 : 0,
  };
}

export function computeOosGroepWeekCards(
  week: OosWeekInput,
  meta: Record<string, ArticleMeta>,
  tagFilter: string,
): OosGroepWeekCard[] {
  const stats = computeWeekGroepStats(week, meta, tagFilter, nr => bestelgroepVan(nr, meta));
  const dagen = oosWeekDays(week.year, week.week);
  return BESTELGROEPEN.map(naam => {
    const s = stats.get(naam);
    return s ? groepCardVanStats(naam, s, dagen) : leegGroepCard(naam);
  });
}

export function computeOosTotaalWeekCard(
  week: OosWeekInput,
  meta: Record<string, ArticleMeta>,
  tagFilter: string,
): OosGroepWeekCard {
  const stats = computeWeekGroepStats(week, meta, tagFilter, () => TOTAAL_GROEP);
  const dagen = oosWeekDays(week.year, week.week);
  const s = stats.get(TOTAAL_GROEP);
  return s ? groepCardVanStats(TOTAAL_GROEP, s, dagen) : leegGroepCard(TOTAAL_GROEP);
}

export interface OosWeekMatrixRow {
  artikelNr: string;
  omschrijving: string;
  inhoud: string;
  dagen: (OosStatus | null)[];
  totaal: number;
}

const STATUS_VOLGORDE = OOS_STATUSES.map(s => s.value);

export function compareOosRecords(
  a: { artikelNr: string; status: OosStatus },
  b: { artikelNr: string; status: OosStatus },
): number {
  return STATUS_VOLGORDE.indexOf(a.status) - STATUS_VOLGORDE.indexOf(b.status)
    || a.artikelNr.localeCompare(b.artikelNr);
}

export function computeOosWeekMatrix(
  records: { artikelNr: string; datum: string; status: OosStatus }[],
  dates: string[],
  meta: Record<string, ArticleMeta>,
): OosWeekMatrixRow[] {
  const perArtikel = new Map<string, Map<string, OosStatus>>();
  for (const r of records) {
    let dagen = perArtikel.get(r.artikelNr);
    if (!dagen) {
      dagen = new Map();
      perArtikel.set(r.artikelNr, dagen);
    }
    if (!dagen.has(r.datum)) dagen.set(r.datum, r.status);
  }

  return [...perArtikel.entries()]
    .map(([artikelNr, dagen]) => {
      const m = meta[artikelNr];
      const statussen = dates.map(d => dagen.get(d) ?? null);
      return {
        artikelNr,
        omschrijving: m?.naamOverride || m?.omschrijving || artikelNr,
        inhoud: m?.inhoud || '',
        dagen: statussen,
        totaal: statussen.filter(s => s !== null).length,
      };
    })
    .filter(row => row.totaal > 0)
    .sort((a, b) => b.totaal - a.totaal || a.omschrijving.localeCompare(b.omschrijving) || a.artikelNr.localeCompare(b.artikelNr));
}

export function computeOosWeekMatrixTotals(rows: OosWeekMatrixRow[], dayCount: number) {
  const perDag = Array.from({ length: dayCount }, (_, dayIndex) =>
    rows.reduce((total, row) => total + (row.dagen[dayIndex] ? 1 : 0), 0),
  );
  return {
    perDag,
    totaal: perDag.reduce((total, count) => total + count, 0),
  };
}

export function datumToIsoWeek(datum: string): OosWeekPeriod {
  const date = new Date(`${datum}T00:00:00Z`);
  const day = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - day);
  const year = date.getUTCFullYear();
  const yearStart = new Date(Date.UTC(year, 0, 1));
  const week = Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return { year, week };
}

export function oosWeekDays(year: number, week: number): number {
  const { start, end } = isoWeekDateRange(year, week);
  const startMs = new Date(`${start}T00:00:00Z`).getTime();
  const endMs = new Date(`${end}T00:00:00Z`).getTime();
  return Math.round((endMs - startMs) / 86400000) + 1;
}

function weekKey(year: number, week: number): string {
  return `${year}-W${week}`;
}

function bestelgroepVan(artikelNr: string, meta: Record<string, ArticleMeta>): string {
  return meta[artikelNr]?.bestelgroep || ZONDER_BESTELGROEP;
}

export function computeOosOverzicht(
  weeks: OosWeekInput[],
  meta: Record<string, ArticleMeta>,
  filters: OosOverzichtFilters,
): OosOverzicht {
  const match = (nr: string) => matchesArticleFilter(nr, meta, filters.bestelgroep, filters.tag);
  const matchTagOnly = (nr: string) => matchesArticleFilter(nr, meta, '', filters.tag);

  interface ArticleRec {
    oosDagen: number;
    wekenOos: Set<string>;
    wekenVerkoop: Set<string>;
    artikelDagen: number;
    omschrijving: string;
    merk: string;
    inhoud: string;
  }
  interface GroupRec {
    oosDagen: number;
    artikelDagen: number;
    artikelen: Set<string>;
  }

  const articleMap = new Map<string, ArticleRec>();
  const groupMap = new Map<string, GroupRec>();

  const getArticleRec = (nr: string): ArticleRec => {
    let rec = articleMap.get(nr);
    if (!rec) {
      const m = meta[nr];
      rec = {
        oosDagen: 0,
        wekenOos: new Set(),
        wekenVerkoop: new Set(),
        artikelDagen: 0,
        omschrijving: m?.naamOverride || m?.omschrijving || '',
        merk: m?.merk || '',
        inhoud: m?.inhoud || '',
      };
      articleMap.set(nr, rec);
    }
    return rec;
  };

  const getGroupRec = (naam: string): GroupRec => {
    let rec = groupMap.get(naam);
    if (!rec) {
      rec = { oosDagen: 0, artikelDagen: 0, artikelen: new Set() };
      groupMap.set(naam, rec);
    }
    return rec;
  };

  const perWeek: OosWeekStats[] = [];

  for (const wk of weeks) {
    const dagen = oosWeekDays(wk.year, wk.week);
    const wkey = weekKey(wk.year, wk.week);
    const sold = wk.articles.filter(a => a.totaalAantal > 0);

    const dedupe = (records: OosWeekRecordInput[], matchFn: (nr: string) => boolean) => {
      const seen = new Set<string>();
      return records.filter(r => {
        if (!matchFn(r.artikelNr)) return false;
        const k = `${r.datum}|${r.artikelNr}`;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
    };

    const soldFiltered = sold.filter(a => match(a.artikelNr));
    const oosFiltered = dedupe(wk.oos, match);
    const artikelDagen = soldFiltered.length * dagen;

    perWeek.push({
      year: wk.year,
      week: wk.week,
      oosDagen: oosFiltered.length,
      oosArtikelen: new Set(oosFiltered.map(r => r.artikelNr)).size,
      verkochteArtikelen: soldFiltered.length,
      artikelDagen,
      percentage: artikelDagen > 0 ? (oosFiltered.length / artikelDagen) * 100 : 0,
    });

    for (const a of soldFiltered) {
      const rec = getArticleRec(a.artikelNr);
      rec.wekenVerkoop.add(wkey);
      rec.artikelDagen += dagen;
      if (!rec.omschrijving && a.omschrijving) rec.omschrijving = a.omschrijving;
      if (!rec.merk && a.merk) rec.merk = a.merk;
      if (!rec.inhoud && a.inhoud) rec.inhoud = a.inhoud;
    }
    for (const r of oosFiltered) {
      const rec = getArticleRec(r.artikelNr);
      rec.oosDagen += 1;
      rec.wekenOos.add(wkey);
    }

    const soldTag = sold.filter(a => matchTagOnly(a.artikelNr));
    const oosTag = dedupe(wk.oos, matchTagOnly);
    for (const a of soldTag) {
      const rec = getGroupRec(bestelgroepVan(a.artikelNr, meta));
      rec.artikelDagen += dagen;
      rec.artikelen.add(a.artikelNr);
    }
    for (const r of oosTag) {
      getGroupRec(bestelgroepVan(r.artikelNr, meta)).oosDagen += 1;
    }
  }

  const perArticle: OosArtikelStats[] = [...articleMap.entries()]
    .filter(([, rec]) => rec.oosDagen > 0)
    .map(([artikelNr, rec]) => ({
      artikelNr,
      omschrijving: rec.omschrijving,
      merk: rec.merk,
      inhoud: rec.inhoud,
      bestelgroep: bestelgroepVan(artikelNr, meta),
      oosDagen: rec.oosDagen,
      wekenMetOos: rec.wekenOos.size,
      wekenMetVerkoop: rec.wekenVerkoop.size,
      artikelDagen: rec.artikelDagen,
      percentage: rec.artikelDagen > 0 ? (rec.oosDagen / rec.artikelDagen) * 100 : 0,
    }))
    .sort((a, b) => b.oosDagen - a.oosDagen || b.percentage - a.percentage || a.artikelNr.localeCompare(b.artikelNr));

  const perGroup: OosGroepStats[] = [...groupMap.entries()]
    .filter(([, rec]) => rec.oosDagen > 0 || rec.artikelDagen > 0)
    .map(([bestelgroep, rec]) => ({
      bestelgroep,
      oosDagen: rec.oosDagen,
      artikelDagen: rec.artikelDagen,
      verkochteArtikelen: rec.artikelen.size,
      percentage: rec.artikelDagen > 0 ? (rec.oosDagen / rec.artikelDagen) * 100 : 0,
    }))
    .sort((a, b) => b.oosDagen - a.oosDagen || a.bestelgroep.localeCompare(b.bestelgroep));

  const totaalOosDagen = perWeek.reduce((s, w) => s + w.oosDagen, 0);
  const totaalArtikelDagen = perWeek.reduce((s, w) => s + w.artikelDagen, 0);

  return {
    perWeek,
    perArticle,
    perGroup,
    totaal: {
      oosDagen: totaalOosDagen,
      artikelDagen: totaalArtikelDagen,
      percentage: totaalArtikelDagen > 0 ? (totaalOosDagen / totaalArtikelDagen) * 100 : 0,
      wekenMetOos: perWeek.filter(w => w.oosDagen > 0).length,
    },
  };
}
