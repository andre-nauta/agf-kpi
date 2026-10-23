import { ArticleRow, SALE_DAYS, SaleDay } from './article-types';
import { getArticleWeekData, getAvailableArticleWeeks } from './article-storage';
import { getAllMeta } from './article-meta-storage';
import { matchesArticleFilter } from './use-article-meta';
import { isActieArtikel } from './article-utils';
import { getDateFromWeekAndDay } from './weather-service';
import { getWeatherForDate } from './weather-storage';
import { enrichArticleRows, buildMetaMap, EnrichedArticleRow } from './article-enrichment';

export type StatUnit = 'omzet' | 'stuks' | 'gewicht';
export type GroupMode = 'bestelgroep' | 'tag';

export const NO_GROUP = 'Geen groep';
export const NO_TAG = 'Geen tag';

export interface StatFilter {
  bestelgroep: string;
  tag: string;
  actie: 'all' | 'only' | 'exclude';
}

export interface WeekGroupRow {
  week: number;
  /** Gemiddelde max-temperatuur ma t/m za, null als er geen weerdata is */
  temp: number | null;
  total: number;
  /** waarde per groep (bestelgroep of tag) */
  groups: Record<string, number>;
  /** totaal per verkoopdag (alle groepen) */
  days: Record<SaleDay, number>;
  /** per groep: waarde per verkoopdag */
  groupDays: Record<string, Record<SaleDay, number>>;
}

export interface GroupSeries {
  weeks: WeekGroupRow[];
  groupNames: string[];
}

/** Waarde van een artikel voor de gekozen eenheid (hele week). */
function articleValue(a: ArticleRow, unit: StatUnit): number {
  if (unit === 'omzet') return a.totaalOmzet ?? 0;
  if (unit === 'stuks') return a.isWeighed ? 0 : (a.totaalAantal ?? 0);
  return a.isWeighed ? (a.totaalAantal ?? 0) : 0;
}

/** Waarde van een artikel voor de gekozen eenheid op één dag. */
function articleDayValue(a: ArticleRow, day: SaleDay, unit: StatUnit): number {
  const d = a.dagen[day];
  if (!d) return 0;
  if (unit === 'omzet') return d.omzet ?? 0;
  if (unit === 'stuks') return a.isWeighed ? 0 : (d.aantal ?? 0);
  return a.isWeighed ? (d.aantal ?? 0) : 0;
}

function emptyDays(): Record<SaleDay, number> {
  return SALE_DAYS.reduce((acc, d) => { acc[d] = 0; return acc; }, {} as Record<SaleDay, number>);
}

/** Gemiddelde max-temperatuur van een week (ma t/m za). */
export function getWeekTemp(year: number, week: number): number | null {
  let sum = 0, n = 0;
  for (const day of SALE_DAYS) {
    const date = getDateFromWeekAndDay(year, week, day);
    if (!date) continue;
    const w = getWeatherForDate(date);
    if (w && Number.isFinite(w.maxTemp)) { sum += w.maxTemp; n++; }
  }
  return n > 0 ? sum / n : null;
}

/** Groepnamen waar een artikel onder valt (kan meerdere tags zijn). */
function groupKeysFor(artikelNr: string, mode: GroupMode, meta: ReturnType<typeof getAllMeta>): string[] {
  const m = meta[artikelNr];
  if (mode === 'bestelgroep') return [m?.bestelgroep || NO_GROUP];
  const tags = m?.tags?.filter(Boolean) ?? [];
  return tags.length > 0 ? tags : [NO_TAG];
}

const cache = new Map<string, GroupSeries>();

/**
 * Aggregeert alle artikelweken van een jaar naar week x groep waarden.
 * Resultaten worden gecached op (jaar, eenheid, groepering, filters).
 */
export function buildGroupSeries(
  year: number,
  unit: StatUnit,
  mode: GroupMode,
  filter: StatFilter,
): GroupSeries {
  const meta = getAllMeta();
  const metaMap = buildMetaMap(meta);
  const metaVersion = Object.keys(meta).length;
  const key = [year, unit, mode, filter.bestelgroep, filter.tag, filter.actie, metaVersion].join('|');
  const hit = cache.get(key);
  if (hit) return hit;

  const weeksAvailable = getAvailableArticleWeeks().filter(w => w.year === year);
  const groupTotals = new Map<string, number>();
  const weeks: WeekGroupRow[] = [];

  for (const w of weeksAvailable) {
    const art = getArticleWeekData(w.year, w.week);
    const row: WeekGroupRow = {
      week: w.week,
      temp: getWeekTemp(w.year, w.week),
      total: 0,
      groups: {},
      days: emptyDays(),
      groupDays: {},
    };
    if (art) {
      const enriched = enrichArticleRows(art.articles, metaMap);
      for (const a of enriched) {
        if (!matchesArticleFilter(a.artikelNr, meta, filter.bestelgroep, filter.tag)) continue;
        if (filter.actie === 'only' && !isActieArtikel(a, w.year, w.week)) continue;
        if (filter.actie === 'exclude' && isActieArtikel(a, w.year, w.week)) continue;

        const val = articleValue(a, unit);
        const keys = groupKeysFor(a.artikelNr, mode, meta);
        row.total += val;
        for (const day of SALE_DAYS) {
          row.days[day] += articleDayValue(a, day, unit);
        }
        for (const g of keys) {
          row.groups[g] = (row.groups[g] ?? 0) + val;
          groupTotals.set(g, (groupTotals.get(g) ?? 0) + val);
          if (!row.groupDays[g]) row.groupDays[g] = emptyDays();
          for (const day of SALE_DAYS) {
            row.groupDays[g][day] += articleDayValue(a, day, unit);
          }
        }
      }
    }
    weeks.push(row);
  }

  weeks.sort((a, b) => a.week - b.week);
  const groupNames = Array.from(groupTotals.entries())
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([g]) => g);

  const result: GroupSeries = { weeks, groupNames };
  if (cache.size > 40) cache.clear();
  cache.set(key, result);
  return result;
}

/** Pearson-correlatiecoëfficiënt; null bij te weinig data. */
export function pearson(xs: number[], ys: number[]): number | null {
  const n = Math.min(xs.length, ys.length);
  if (n < 3) return null;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0, dx = 0, dy = 0;
  for (let i = 0; i < n; i++) {
    const a = xs[i] - mx, b = ys[i] - my;
    num += a * b; dx += a * a; dy += b * b;
  }
  if (dx === 0 || dy === 0) return null;
  return num / Math.sqrt(dx * dy);
}

/** Eenvoudige lineaire regressie (least squares). */
export function linearFit(xs: number[], ys: number[]): { slope: number; intercept: number } | null {
  const n = Math.min(xs.length, ys.length);
  if (n < 2) return null;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0, den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (ys[i] - my);
    den += (xs[i] - mx) ** 2;
  }
  if (den === 0) return null;
  const slope = num / den;
  return { slope, intercept: my - slope * mx };
}

export const TEMP_BUCKETS: { label: string; min: number; max: number; mid: number }[] = [
  { label: '< 5°', min: -Infinity, max: 5, mid: 2 },
  { label: '5-10°', min: 5, max: 10, mid: 7.5 },
  { label: '10-15°', min: 10, max: 15, mid: 12.5 },
  { label: '15-20°', min: 15, max: 20, mid: 17.5 },
  { label: '20-25°', min: 20, max: 25, mid: 22.5 },
  { label: '> 25°', min: 25, max: Infinity, mid: 27 },
];

export function bucketFor(temp: number) {
  return TEMP_BUCKETS.find(b => temp >= b.min && temp < b.max) ?? TEMP_BUCKETS[TEMP_BUCKETS.length - 1];
}

export function formatStatValue(v: number, unit: StatUnit): string {
  if (unit === 'omzet') return `${(v / 1000).toFixed(1)}k`;
  if (unit === 'stuks') return Math.round(v).toLocaleString('nl-NL');
  return v.toLocaleString('nl-NL', { maximumFractionDigits: 1 });
}

export const UNIT_LABEL: Record<StatUnit, string> = {
  omzet: 'Omzet (€)',
  stuks: 'Stuks',
  gewicht: 'Gewicht (kg)',
};

/** Distinctieve kleuren voor groepen in stacked charts. */
export const GROUP_COLORS = [
  'hsl(var(--primary))',
  'hsl(var(--accent))',
  '#f59e0b',
  '#8b5cf6',
  '#06b6d4',
  '#ef4444',
  '#10b981',
  '#ec4899',
  '#64748b',
  '#a3e635',
];

export function colorForIndex(i: number): string {
  return GROUP_COLORS[i % GROUP_COLORS.length];
}
