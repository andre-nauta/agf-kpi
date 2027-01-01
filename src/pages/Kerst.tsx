import React, { useCallback, useMemo, useState, useTransition } from 'react';
import { Header } from '@/components/Header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { DAYS, calcBesteding } from '@/lib/kpi-types';
import { getWeekData, getAvailableYears } from '@/lib/kpi-storage';
import { getArticleWeekData } from '@/lib/article-storage';
import { bouwKerstDagen, type DagKolom } from '@/lib/oud-en-nieuw';
import { useArticleMetaFile, matchesArticleFilter } from '@/lib/use-article-meta';
import { ArticleFilterBar } from '@/components/ArticleFilterBar';
import { getArtikelActieType } from '@/lib/article-utils';
import type { ActieType, ArticleRow, WeekArticleData } from '@/lib/article-types';
import {
  TreePine, TrendingUp, TrendingDown, Users, ShoppingCart, CreditCard, Layers, ShoppingBasket,
  Search, ArrowUpDown, ArrowUp, ArrowDown, X, Megaphone, Link2, CalendarDays, Minus, BarChart3, Scale,
} from 'lucide-react';
import { BarChart, Bar, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine } from 'recharts';
import { cn } from '@/lib/utils';
import { getDateFromWeekAndDay } from '@/lib/weather-service';
import { OosIcon } from '@/components/oos-visuals';
import { getOosRecord, oosStatusLabel, type OosRecord, type OosStatus } from '@/lib/oos-storage';
import { resolveArtikelNr, getArtikelGroep } from '@/lib/article-links';

/* ============================ Configuratie ============================ */

const DAY_SHORT: Record<string, string> = {
  maandag: 'Ma', dinsdag: 'Di', woensdag: 'Wo',
  donderdag: 'Do', vrijdag: 'Vr', zaterdag: 'Za',
};

const MAAND_SHORT = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];

/** Seizoenen (decemberjaren) met data rond kerst: omzet in week 48 t/m 52 van
 *  het jaar zelf (de referentieweken en de kerstweek). */
function getAvailableKerstSeizoenen(): number[] {
  const seizoenen = new Set<number>();
  const heeftOmzet = (year: number, week: number) => {
    const wd = getWeekData(year, week);
    if ((wd.weekOmzet ?? 0) > 0) return true;
    return Object.values(wd.days ?? {}).some(dv => (dv?.omzet ?? 0) > 0);
  };
  for (const y of getAvailableYears()) {
    for (let w = 48; w <= 52; w++) {
      if (heeftOmzet(y, w)) { seizoenen.add(y); break; }
    }
  }
  return [...seizoenen].sort((a, b) => a - b);
}

/** Standaardseizoen als er nog geen data is: het meest recente kerstseizoen. */
function standaardSeizoen(): number {
  const now = new Date();
  return now.getMonth() >= 10 ? now.getFullYear() : now.getFullYear() - 1;
}

/** De kerstweek van een seizoen: de ISO-week van de laatste koopdag voor kerst. */
function kerstWeekVan(dagen: DagKolom[]): { jaar: number; week: number } {
  const laatste = dagen[dagen.length - 1];
  return { jaar: laatste.jaar, week: laatste.week };
}

/** Datumbereik van een ISO-week, bijv. "22-28 dec" of "29 dec-4 jan". */
function weekDatumLabel(jaar: number, week: number): string {
  const maandag = getDateFromWeekAndDay(jaar, week, 'maandag');
  if (!maandag) return '';
  const start = new Date(`${maandag}T00:00:00Z`);
  const eind = new Date(start);
  eind.setUTCDate(eind.getUTCDate() + 6);
  const eindLabel = `${eind.getUTCDate()} ${MAAND_SHORT[eind.getUTCMonth()]}`;
  return start.getUTCMonth() === eind.getUTCMonth()
    ? `${start.getUTCDate()}-${eindLabel}`
    : `${start.getUTCDate()} ${MAAND_SHORT[start.getUTCMonth()]}-${eindLabel}`;
}

/* ============================ Hulpfuncties ============================ */

function fmt(v: number) {
  return v === 0 ? '-' : v.toLocaleString('nl-NL', { maximumFractionDigits: 0 });
}

function fmtVal(v: number, isWeighed: boolean) {
  if (v === 0) return '-';
  return isWeighed ? v.toFixed(1) : Math.round(v).toLocaleString('nl-NL');
}

function fmtDiff(v: number, isWeighed: boolean) {
  if (v === 0) return '-';
  const sign = v > 0 ? '+' : '';
  return sign + (isWeighed ? v.toFixed(1) : Math.round(v).toLocaleString('nl-NL'));
}

function index(cur: number, prev: number) {
  if (prev === 0) return '-';
  return ((cur / prev) * 100).toFixed(1);
}

function diff(cur: number, prev: number) {
  const d = cur - prev;
  if (d === 0 && cur === 0) return '-';
  const prefix = d > 0 ? '+' : '';
  return prefix + d.toLocaleString('nl-NL', { maximumFractionDigits: 0 });
}

function diffDec(cur: number, prev: number) {
  const d = cur - prev;
  if (d === 0 && cur === 0) return '-';
  const prefix = d > 0 ? '+' : '';
  return prefix + d.toLocaleString('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function indexColor(cur: number, prev: number) {
  if (prev === 0) return '';
  const idx = (cur / prev) * 100;
  if (idx >= 105) return 'text-green-700 font-bold';
  if (idx >= 100) return 'text-green-600';
  if (idx >= 95) return 'text-orange-600';
  return 'text-red-600 font-bold';
}

/* ============================ Actie-hulp ============================ */

const actieIconColor: Record<ActieType, string> = {
  none: '',
  week: 'text-red-600',
  weekend: 'text-orange-600',
  'weekend-nieuwsbrief': 'text-blue-600',
  'eigen-actie': 'text-purple-600',
};

// Celachtergrond per actietype (zelfde kleuren als de verkooppagina)
const actieBgClass: Record<ActieType, string> = {
  none: '',
  week: 'bg-red-50 dark:bg-red-950/30',
  weekend: 'bg-amber-50 dark:bg-amber-950/30',
  'weekend-nieuwsbrief': 'bg-blue-50 dark:bg-blue-950/30',
  'eigen-actie': 'bg-purple-50 dark:bg-purple-950/30',
};

/* ============================ Cijfers: vergelijkingstabellen ============================ */

interface WeekCompRow {
  day: string;
  omzet1: number; omzet2: number;
  klanten1: number; klanten2: number;
  besteding1: number; besteding2: number;
}

function buildRows(year1: number, week1: number, year2: number, week2: number): WeekCompRow[] {
  const w1 = getWeekData(year1, week1);
  const w2 = getWeekData(year2, week2);
  return DAYS.map(day => ({
    day,
    omzet1: w1.days[day].omzet,
    omzet2: w2.days[day].omzet,
    klanten1: w1.days[day].klanten,
    klanten2: w2.days[day].klanten,
    besteding1: calcBesteding(w1.days[day].omzet, w1.days[day].klanten),
    besteding2: calcBesteding(w2.days[day].omzet, w2.days[day].klanten),
  }));
}

function ComparisonTable({ title, subtitle, rows, col1Label, col2Label }: {
  title: string; subtitle: string; rows: WeekCompRow[];
  col1Label: string; col2Label: string;
}) {
  const totals = rows.reduce(
    (acc, r) => ({
      omzet1: acc.omzet1 + r.omzet1, omzet2: acc.omzet2 + r.omzet2,
      klanten1: acc.klanten1 + r.klanten1, klanten2: acc.klanten2 + r.klanten2,
    }),
    { omzet1: 0, omzet2: 0, klanten1: 0, klanten2: 0 }
  );
  const totBest1 = calcBesteding(totals.omzet1, totals.klanten1);
  const totBest2 = calcBesteding(totals.omzet2, totals.klanten2);

  return (
    <Card>
      <CardHeader className="py-2">
        <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
          <TreePine className="h-4 w-4 text-primary" />{title}
        </CardTitle>
        <p className="text-[10px] text-muted-foreground">{subtitle}</p>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-[10px] sm:text-xs" style={{ borderCollapse: 'collapse' }}>
            <thead>
              <tr className="border-b bg-muted/50">
                <th className="px-1 py-1 text-left font-semibold w-8">Dag</th>
                <th className="px-1 py-1 text-center font-semibold border-l" colSpan={4}>Omzet (€)</th>
                <th className="px-1 py-1 text-center font-semibold border-l" colSpan={4}>Klanten</th>
                <th className="px-1 py-1 text-center font-semibold border-l" colSpan={4}>Besteding (€)</th>
              </tr>
              <tr className="border-b bg-muted/30 text-[9px]">
                <th className="px-1 py-0.5"></th>
                {[0, 1, 2].map(gi => (
                  <React.Fragment key={gi}>
                    <th className="px-1 py-0.5 text-center border-l">{col1Label}</th>
                    <th className="px-1 py-0.5 text-center">{col2Label}</th>
                    <th className="px-1 py-0.5 text-center">+/-</th>
                    <th className="px-1 py-0.5 text-center">Idx</th>
                  </React.Fragment>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.day} className="border-b">
                  <td className="px-1 py-0.5 font-medium">{DAY_SHORT[r.day]}</td>
                  <td className="px-1 py-0.5 text-center border-l">{fmt(r.omzet1)}</td>
                  <td className="px-1 py-0.5 text-center">{fmt(r.omzet2)}</td>
                  <td className="px-1 py-0.5 text-center">{diff(r.omzet2, r.omzet1)}</td>
                  <td className={`px-1 py-0.5 text-center ${indexColor(r.omzet2, r.omzet1)}`}>{index(r.omzet2, r.omzet1)}</td>
                  <td className="px-1 py-0.5 text-center border-l">{fmt(r.klanten1)}</td>
                  <td className="px-1 py-0.5 text-center">{fmt(r.klanten2)}</td>
                  <td className="px-1 py-0.5 text-center">{diff(r.klanten2, r.klanten1)}</td>
                  <td className={`px-1 py-0.5 text-center ${indexColor(r.klanten2, r.klanten1)}`}>{index(r.klanten2, r.klanten1)}</td>
                  <td className="px-1 py-0.5 text-center border-l">{fmtDec(r.besteding1)}</td>
                  <td className="px-1 py-0.5 text-center">{fmtDec(r.besteding2)}</td>
                  <td className="px-1 py-0.5 text-center">{diffDec(r.besteding2, r.besteding1)}</td>
                  <td className={`px-1 py-0.5 text-center ${indexColor(r.besteding2, r.besteding1)}`}>{index(r.besteding2, r.besteding1)}</td>
                </tr>
              ))}
              <tr className="border-t-2 bg-muted/50 font-bold">
                <td className="px-1 py-1 font-bold">Tot.</td>
                <td className="px-1 py-1 text-center border-l">{fmt(totals.omzet1)}</td>
                <td className="px-1 py-1 text-center">{fmt(totals.omzet2)}</td>
                <td className="px-1 py-1 text-center">{diff(totals.omzet2, totals.omzet1)}</td>
                <td className={`px-1 py-1 text-center ${indexColor(totals.omzet2, totals.omzet1)}`}>{index(totals.omzet2, totals.omzet1)}</td>
                <td className="px-1 py-1 text-center border-l">{fmt(totals.klanten1)}</td>
                <td className="px-1 py-1 text-center">{fmt(totals.klanten2)}</td>
                <td className="px-1 py-1 text-center">{diff(totals.klanten2, totals.klanten1)}</td>
                <td className={`px-1 py-1 text-center ${indexColor(totals.klanten2, totals.klanten1)}`}>{index(totals.klanten2, totals.klanten1)}</td>
                <td className="px-1 py-1 text-center border-l">{fmtDec(totBest1)}</td>
                <td className="px-1 py-1 text-center">{fmtDec(totBest2)}</td>
                <td className="px-1 py-1 text-center">{diffDec(totBest2, totBest1)}</td>
                <td className={`px-1 py-1 text-center ${indexColor(totBest2, totBest1)}`}>{index(totBest2, totBest1)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

function fmtDec(v: number) {
  return v === 0 ? '-' : v.toLocaleString('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function KpiSummaryCard({ label, icon: Icon, value1, value2, prefix, decimals, prevLabel }: {
  label: string; icon: React.ElementType; value1: number; value2: number; prefix?: string; decimals?: boolean;
  prevLabel: string;
}) {
  const idx = value1 === 0 ? 0 : (value2 / value1) * 100;
  const isUp = idx >= 100;
  const TrendIcon = isUp ? TrendingUp : TrendingDown;
  const trendColor = isUp ? 'text-accent' : 'text-destructive';
  const bgClass = isUp ? 'bg-accent/5 border-accent/20' : 'bg-destructive/5 border-destructive/20';
  const display = decimals ? fmtDec(value2) : fmt(value2);
  const displayPrev = decimals ? fmtDec(value1) : fmt(value1);
  const d = value2 - value1;
  const diffDisplay = decimals
    ? (d >= 0 ? '+' : '') + d.toLocaleString('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : (d >= 0 ? '+' : '') + d.toLocaleString('nl-NL', { maximumFractionDigits: 0 });

  return (
    <Card className={`relative overflow-hidden ${bgClass}`}>
      <CardContent className="p-3">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1">
            <Icon className="h-3 w-3 text-muted-foreground" />
            <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
          </div>
          <TrendIcon className={`h-3.5 w-3.5 ${trendColor}`} />
        </div>
        <div className="flex items-center gap-1.5">
          <p className="text-lg font-bold leading-tight">{prefix}{display}</p>
        </div>
        <div className="mt-2 space-y-1 border-t pt-2">
          <div className="flex justify-between items-center">
            <span className="text-[10px] text-muted-foreground">Verschil</span>
            <span className={`text-xs font-semibold ${trendColor}`}>{prefix}{diffDisplay}</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-[10px] text-muted-foreground">{prevLabel}</span>
            <div className="flex items-center gap-1.5">
              <span className="text-xs">{prefix}{displayPrev}</span>
              <span className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                idx >= 100 ? 'bg-accent/10 text-accent' : 'bg-destructive/10 text-destructive'
              }`}>
                {idx.toFixed(1)}
              </span>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

/* ============================ Bestelhulp: per artikel ============================ */

interface KerstRij {
  artikelNr: string;
  omschrijving: string;
  inhoud: string;
  isWeighed: boolean;
  dagA: number[];      // koopdagen voor kerst van het vorige jaar
  dagB: number[];      // koopdagen voor kerst van het gekozen jaar
  dagRefA: number[][]; // per kolom de 4 referentieweken (oud -> nieuw)
  dagRefB: number[][];
  dagGemA: number[];   // gemiddelde per kolom (4 weken, hoogste buiten beschouwing)
  dagGemB: number[];
  liftA: number[];
  liftB: number[];
  totaalA: number;
  totaalB: number;
  extraA: number;
  idxA: number;
  extraB: number;
  idxB: number;
  acties: { jaar: number; week: number; type: ActieType }[];
  /** Leden van de koppelingsgroep (oudste eerst) bij samengevoegde weergave. */
  groepNrs?: string[];
  /** Gezet als deze rij een los nummer is van een uitgesplitste groep. */
  isDeelVan?: string;
}

type SortField =
  | 'artikelNr' | 'naam' | 'totaalA' | 'totaalB'
  | 'extraA' | 'idxA' | 'extraB' | 'idxB'
  | `dA_${number}` | `dB_${number}`;

/** Gemiddelde van 4 weken waarbij altijd precies de hoogste week buiten beschouwing blijft (gem. over 3 weken). */
function gemZonderHoogste(waarden: number[]): number {
  if (waarden.length === 0) return 0;
  const maxIdx = waarden.indexOf(Math.max(...waarden));
  let som = 0;
  let aantal = 0;
  waarden.forEach((v, i) => {
    if (i !== maxIdx) {
      som += v;
      aantal++;
    }
  });
  return aantal > 0 ? som / aantal : 0;
}

/** Ruwe kerstrij: alleen dagwaarden en referentieweken. De afgeleide waarden
 *  (gemiddelden, lift, totalen, extra, idx) worden pas bij de weergave berekend,
 *  zodat gekoppelde artikelnummers eerst samengevoegd kunnen worden. */
interface RuweKerstRij {
  artikelNr: string;
  omschrijving: string;
  inhoud: string;
  isWeighed: boolean;
  dagA: number[];
  dagRefA: number[][];
  dagB: number[];
  dagRefB: number[][];
  acties: { jaar: number; week: number; type: ActieType }[];
}

function verzamelRuweKerstRijen(dagenA: DagKolom[], dagenB: DagKolom[]): RuweKerstRij[] {
  const mapOf = (wk: WeekArticleData | null) => {
    const m = new Map<string, ArticleRow>();
    wk?.articles.forEach(a => m.set(a.artikelNr, a));
    return m;
  };

  // Weekdata per (jaar, week), lazy geladen en gecached
  const weekCache = new Map<string, Map<string, ArticleRow>>();
  const weekMap = (jaar: number, week: number) => {
    const key = `${jaar}-${week}`;
    if (!weekCache.has(key)) weekCache.set(key, mapOf(getArticleWeekData(jaar, week)));
    return weekCache.get(key)!;
  };

  // Verzamel eerst alle artikelen uit de relevante weken
  const nrs = new Set<string>();
  for (const dagen of [dagenA, dagenB]) {
    for (const d of dagen) {
      for (let w = d.week - 4; w <= d.week; w++) weekMap(d.jaar, w).forEach((_, nr) => nrs.add(nr));
    }
  }

  const rijen: RuweKerstRij[] = [];
  for (const nr of nrs) {
    const bouwDagWaarden = (dagen: DagKolom[]) => {
      const dag: number[] = [];
      const dagRef: number[][] = [];
      for (const d of dagen) {
        dag.push(weekMap(d.jaar, d.week).get(nr)?.dagen[d.day]?.aantal || 0);
        const refs: number[] = [];
        for (let w = d.week - 4; w <= d.week - 1; w++) {
          refs.push(weekMap(d.jaar, w).get(nr)?.dagen[d.day]?.aantal || 0);
        }
        dagRef.push(refs);
      }
      return { dag, dagRef };
    };
    const { dag: dagA, dagRef: dagRefA } = bouwDagWaarden(dagenA);
    const { dag: dagB, dagRef: dagRefB } = bouwDagWaarden(dagenB);

    // Acties in de kerstweek en de week ervoor, van beide jaren
    const acties: { jaar: number; week: number; type: ActieType }[] = [];
    for (const dagen of [dagenA, dagenB]) {
      const kw = kerstWeekVan(dagen);
      for (const w of [kw.week - 1, kw.week]) {
        const type = getArtikelActieType(nr, kw.jaar, w);
        if (type !== 'none') acties.push({ jaar: kw.jaar, week: w, type });
      }
    }

    let anyArt: ArticleRow | undefined;
    weekCache.forEach(m => {
      if (!anyArt) anyArt = m.get(nr);
    });

    rijen.push({
      artikelNr: nr,
      omschrijving: (anyArt?.omschrijving || ''),
      inhoud: (anyArt?.inhoud || ''),
      isWeighed: anyArt?.isWeighed ?? false,
      dagA, dagRefA, dagB, dagRefB,
      acties,
    });
  }
  return rijen;
}

/** Afgeleide waarden (gemiddelde zonder hoogste week, lift, totalen, extra, idx). */
function maakKerstRij(ruw: RuweKerstRij & { groepNrs?: string[]; isDeelVan?: string }): KerstRij {
  const dagGemA = ruw.dagRefA.map(refs => gemZonderHoogste(refs));
  const dagGemB = ruw.dagRefB.map(refs => gemZonderHoogste(refs));
  const liftA = ruw.dagA.map((v, i) => v - dagGemA[i]);
  const liftB = ruw.dagB.map((v, i) => v - dagGemB[i]);
  const totaalA = ruw.dagA.reduce((s, v) => s + v, 0);
  const totaalB = ruw.dagB.reduce((s, v) => s + v, 0);
  const verwachtA = dagGemA.reduce((s, v) => s + v, 0);
  const verwachtB = dagGemB.reduce((s, v) => s + v, 0);
  const extraA = totaalA - verwachtA;
  const extraB = totaalB - verwachtB;
  const idxA = verwachtA > 0 ? (totaalA / verwachtA) * 100 : (totaalA > 0 ? Infinity : 0);
  const idxB = verwachtB > 0 ? (totaalB / verwachtB) * 100 : (totaalB > 0 ? Infinity : 0);
  return {
    ...ruw,
    dagGemA, dagGemB, liftA, liftB,
    totaalA, totaalB,
    extraA, idxA, extraB, idxB,
  };
}

/** Meerdere ruwe rijen (gekoppelde nummers, zelfde product) samenvoegen tot één
 *  rij onder het hoofdartikelnummer. Referenties worden per dag opgeteld; de
 *  gemiddelden en de index worden daarna over de som berekend. */
function mergeRuweKerstRijen(leden: RuweKerstRij[], rootNr: string, dagenA: DagKolom[], dagenB: DagKolom[]): RuweKerstRij {
  const som = (waarden: number[]) => waarden.reduce((s, v) => s + v, 0);
  const dagA = dagenA.map((_, i) => som(leden.map(r => r.dagA[i] ?? 0)));
  const dagRefA = dagenA.map((_, i) => [0, 1, 2, 3].map(j => som(leden.map(r => r.dagRefA[i]?.[j] ?? 0))));
  const dagB = dagenB.map((_, i) => som(leden.map(r => r.dagB[i] ?? 0)));
  const dagRefB = dagenB.map((_, i) => [0, 1, 2, 3].map(j => som(leden.map(r => r.dagRefB[i]?.[j] ?? 0))));
  const hoofd = leden.find(r => r.artikelNr === rootNr) ?? leden[0];
  const actiesMap = new Map<string, { jaar: number; week: number; type: ActieType }>();
  for (const r of leden) {
    for (const a of r.acties) actiesMap.set(`${a.jaar}-${a.week}`, a);
  }
  return {
    artikelNr: rootNr,
    omschrijving: hoofd.omschrijving,
    inhoud: hoofd.inhoud,
    isWeighed: hoofd.isWeighed,
    dagA, dagRefA, dagB, dagRefB,
    acties: Array.from(actiesMap.values()),
  };
}

function renderDagCel(val: number, lift: number, isWeighed: boolean, actieType?: ActieType, oosRec?: OosRecord) {
    const formattedVal = val > 0 ? (isWeighed ? val.toFixed(1) : Math.round(val).toLocaleString('nl-NL')) : '-';

    let liftText = '';
    let liftClass = 'text-muted-foreground/40';
    if (lift > 0.05) {
    liftText = `+${isWeighed ? lift.toFixed(1) : Math.round(lift)}`;
    liftClass = 'text-green-600 font-bold';
    } else if (lift < -0.05) {
    liftText = `${isWeighed ? lift.toFixed(1) : Math.round(lift)}`;
    liftClass = 'text-red-500 font-bold';
    } else if (val > 0) {
    liftText = '0';
    }

    return (
    <div className="relative flex flex-col items-center justify-center leading-tight">
      {actieType && actieType !== 'none' && (
        <Megaphone className={cn('h-2 w-2 sm:h-2.5 sm:w-2.5 absolute -left-0.5 top-1/2 -translate-y-1/2', actieIconColor[actieType])} />
      )}
      {oosRec && (
        <OosIcon status={oosRec.status} className="h-2 w-2 sm:h-2.5 sm:w-2.5 absolute right-0 top-1/2 -translate-y-1/2" label={oosStatusLabel(oosRec.status)} />
      )}
      <span className={cn('tabular-nums', oosRec && 'font-bold')}>{formattedVal}</span>
      {liftText && (
        <span className={cn('text-[7.5px] sm:text-[8px] select-none tracking-tighter sm:tracking-tight', liftClass)}>
          {liftText}
        </span>
      )}
    </div>
    );
  };

/* ---------------- Bestelhulp: één tabelrij (React.memo) ----------------
 * OOS- en actie-info per dagkolom zijn per rij constant; die worden hier
 * één keer berekend in plaats van bij elke render van elke cel. Samen met
 * React.memo zorgen ze dat filteren, sorteren en tab-wisselen goedkoop zijn. */
const KerstTableRow = React.memo(function KerstTableRow({
  row, dagenA, dagenB, toonA, naamOverride, isUitgesplitst, onPopup, onToggle,
}: {
  row: KerstRij;
  dagenA: DagKolom[];
  dagenB: DagKolom[];
  toonA: boolean;
  naamOverride?: string;
  isUitgesplitst: boolean;
  onPopup: (p: { rij: KerstRij; seizoen: 'A' | 'B'; kolom: number | null }) => void;
  onToggle: (root: string) => void;
}) {
  const infoA = useMemo(() => dagenA.map(k => ({
    oos: getOosRecord(getDateFromWeekAndDay(k.jaar, k.week, k.day), row.artikelNr),
    actie: getArtikelActieType(row.artikelNr, k.jaar, k.week),
  })), [row, dagenA]);
  const infoB = useMemo(() => dagenB.map(k => ({
    oos: getOosRecord(getDateFromWeekAndDay(k.jaar, k.week, k.day), row.artikelNr),
    actie: getArtikelActieType(row.artikelNr, k.jaar, k.week),
  })), [row, dagenB]);
  const finalName = naamOverride || row.omschrijving;

  return (
    <tr className="border-b hover:bg-muted/30 transition-colors text-[8px] sm:text-[11px] [content-visibility:auto] [contain-intrinsic-size:auto_36px]">
      <td className="px-1 py-1 text-muted-foreground whitespace-nowrap align-middle border-r">
        <span className="inline-flex items-center gap-0.5">
          {row.isDeelVan && <span className="text-muted-foreground/50">↳</span>}
          {row.artikelNr}
          {((row.groepNrs?.length ?? 1) > 1 || !!row.isDeelVan) && (
            <button
              type="button"
              className="p-0.5 rounded hover:bg-muted"
              title={row.isDeelVan
                ? `Deel van gekoppeld product ${row.isDeelVan} — klik om weer samen te voegen`
                : `Gekoppeld: ${(row.groepNrs ?? []).join(' → ')} — klik voor aparte weergave per nummer`}
              onClick={(e) => { e.stopPropagation(); onToggle(row.isDeelVan ?? row.artikelNr); }}
            >
              <Link2 className={cn('h-2.5 w-2.5 sm:h-3 sm:w-3', (row.isDeelVan || isUitgesplitst) ? 'text-primary' : 'text-muted-foreground/60')} />
            </button>
          )}
        </span>
      </td>
      <td className="px-1 py-1 font-medium align-middle border-r">
        <div className="flex flex-col leading-none">
          <span className="truncate max-w-[90px] sm:max-w-xs text-[8px] sm:text-[10px] font-bold text-foreground">
            {finalName}
          </span>
          {row.inhoud && (
            <span className="text-[6.5px] sm:text-[8px] text-muted-foreground font-normal mt-0.5">
              {row.inhoud}
            </span>
          )}
        </div>
      </td>
      {toonA && (
        <>
          {row.dagA.map((v, i) => {
            const { oos: oosRec, actie: actieType } = infoA[i];
            return (
              <td key={`dA-${i}`} className={cn('px-0.5 py-1 text-center border-l align-middle cursor-pointer hover:bg-muted/50', actieType !== 'none' ? actieBgClass[actieType] : '', oosRec && 'ring-1 ring-inset ring-black')} onClick={() => onPopup({ rij: row, seizoen: 'A', kolom: i })}>
                {renderDagCel(v, row.liftA[i], row.isWeighed, actieType, oosRec)}
              </td>
            );
          })}
          <td className="px-0.5 py-1 text-center border-l align-middle font-bold tabular-nums bg-sky-50/40">
            {fmtVal(row.totaalA, row.isWeighed)}
          </td>
          <td className={cn(
            'px-0.5 py-1 text-center tabular-nums align-middle cursor-pointer hover:bg-muted/50 border-l',
            row.extraA > 0 ? 'text-green-600' : row.extraA < 0 ? 'text-red-600' : 'text-muted-foreground'
          )} onClick={() => onPopup({ rij: row, seizoen: 'A', kolom: null })}>
            {row.extraA === 0 ? '-' : fmtDiff(row.extraA, row.isWeighed)}
          </td>
          <td className={cn(
            'px-0.5 py-1 text-center tabular-nums align-middle',
            !isFinite(row.idxA)
              ? 'text-primary'
              : row.idxA > 100
                ? 'text-green-600'
                : row.idxA > 0
                  ? 'text-red-600'
                  : 'text-muted-foreground'
          )}>
            {!isFinite(row.idxA) ? '∞' : row.idxA > 0 ? Math.round(row.idxA).toString() : '-'}
          </td>
        </>
      )}
      {row.dagB.map((v, i) => {
        const { oos: oosRec, actie: actieType } = infoB[i];
        return (
          <td key={`dB-${i}`} className={cn('px-0.5 py-1 text-center border-l align-middle cursor-pointer hover:bg-muted/50', actieType !== 'none' ? actieBgClass[actieType] : 'bg-emerald-50/20', oosRec && 'ring-1 ring-inset ring-black')} onClick={() => onPopup({ rij: row, seizoen: 'B', kolom: i })}>
            {renderDagCel(v, row.liftB[i], row.isWeighed, actieType, oosRec)}
          </td>
        );
      })}
      <td className="px-0.5 py-1 text-center border-l align-middle font-bold tabular-nums bg-emerald-50/40">
        {fmtVal(row.totaalB, row.isWeighed)}
      </td>
      <td className={cn(
        'px-0.5 py-1 text-center tabular-nums align-middle cursor-pointer hover:bg-muted/50 border-l',
        row.extraB > 0 ? 'text-green-600' : row.extraB < 0 ? 'text-red-600' : 'text-muted-foreground'
      )} onClick={() => onPopup({ rij: row, seizoen: 'B', kolom: null })}>
        {row.extraB === 0 ? '-' : fmtDiff(row.extraB, row.isWeighed)}
      </td>
      <td className={cn(
        'px-0.5 py-1 text-center tabular-nums align-middle',
        !isFinite(row.idxB)
          ? 'text-primary'
          : row.idxB > 100
            ? 'text-green-600'
            : row.idxB > 0
              ? 'text-red-600'
              : 'text-muted-foreground'
      )}>
        {!isFinite(row.idxB) ? '∞' : row.idxB > 0 ? Math.round(row.idxB).toString() : '-'}
      </td>
    </tr>
  );
});

/* ============================ Vergelijking: analyse per artikel ============================ */

const actieLabel: Record<ActieType, string> = {
  none: 'Geen actie',
  week: 'Weekactie (ma–za)',
  weekend: 'Weekendactie (do–za)',
  'weekend-nieuwsbrief': 'Weekend nieuwsbrief',
  'eigen-actie': 'Eigen actie',
};

/** OOS- en actie-info van één jaar (de 4 kerstdagen plus de kerstweek). */
interface JaarInfo {
  oos: { status: OosStatus; label: string } | null;
  actieType: ActieType;
  actieWeek: number | null;
}

/** Ernst van een OOS-status: hele dag het ergst, avond het minst. */
const OOS_ERNST: OosStatus[] = ['hele-dag', 'vroeg', 'middag', 'avond'];

/** Bepaalt per jaar of het artikel OOS was op één van de 4 kerstdagen en of er
 *  een actie liep in de kerstweek (of de week ervoor). De actie volgt uit
 *  row.acties; OOS wordt per dag opgezocht, net als op de bestelhulp. */
function berekenJaarInfo(row: KerstRij, dagen: DagKolom[]): JaarInfo {
  const kw = kerstWeekVan(dagen);
  const oosDagen = dagen
    .map(k => ({ k, rec: getOosRecord(getDateFromWeekAndDay(k.jaar, k.week, k.day), row.artikelNr) }))
    .filter((x): x is { k: DagKolom; rec: OosRecord } => !!x.rec);
  let oos: JaarInfo['oos'] = null;
  if (oosDagen.length > 0) {
    const ergst = oosDagen.reduce((a, b) =>
      OOS_ERNST.indexOf(a.rec.status) <= OOS_ERNST.indexOf(b.rec.status) ? a : b);
    oos = {
      status: ergst.rec.status,
      label: oosDagen.map(x => `${x.k.label}: ${oosStatusLabel(x.rec.status)}`).join(' · '),
    };
  }
  const jaarActies = row.acties.filter(a => a.jaar === kw.jaar);
  const actie = jaarActies.find(a => a.week === kw.week) ?? jaarActies.find(a => a.week === kw.week - 1) ?? null;
  return { oos, actieType: actie?.type ?? 'none', actieWeek: actie?.week ?? null };
}

/** Index van het gekozen jaar t.o.v. het jaar ervoor (100 = gelijk verkocht). */
function vergelijkIndex(r: KerstRij): number {
  if (r.totaalA > 0) return (r.totaalB / r.totaalA) * 100;
  return r.totaalB > 0 ? Infinity : 0;
}

type VergelijkRij = KerstRij & { infoA: JaarInfo; infoB: JaarInfo };

type VergSortField = 'artikelNr' | 'naam' | 'totaalA' | 'totaalB' | 'verschil' | 'index';

/** Minimaal aantal verkochte eenheden over beide jaren samen voor de top-5 en de grafiek. */
const VERGELIJK_MIN_EENHEDEN = 10;

/** Tooltip-tekst bij een jaarkolom: actie en/of OOS-details. */
function jaarTooltip(info: JaarInfo): string {
  const delen: string[] = [];
  if (info.actieType !== 'none' && info.actieWeek !== null) {
    delen.push(`Actie in week ${info.actieWeek}: ${actieLabel[info.actieType]}`);
  }
  if (info.oos) delen.push(`OOS op ${info.oos.label}`);
  return delen.join('\n');
}

/** Cel met een jaartotaal: dezelfde OOS- en actie-weergave als de bestelhulp
 *  (toeter + celkleur bij actie, OOS-icoon + rand bij out-of-stock). */
function JaarTotaalCel({ waarde, isWeighed, info, basis }: {
  waarde: number; isWeighed: boolean; info: JaarInfo; basis: string;
}) {
  const tooltip = jaarTooltip(info);
  return (
    <td
      className={cn(
        'px-0.5 py-1 text-center border-l align-middle tabular-nums',
        info.actieType !== 'none' ? actieBgClass[info.actieType] : basis,
        info.oos && 'ring-1 ring-inset ring-black'
      )}
      title={tooltip || undefined}
    >
      <span className="inline-flex items-center justify-center gap-0.5">
        {info.actieType !== 'none' && (
          <Megaphone className={cn('h-2.5 w-2.5 sm:h-3 sm:w-3 shrink-0', actieIconColor[info.actieType])} />
        )}
        <span className="font-bold">{fmtVal(waarde, isWeighed)}</span>
        {info.oos && (
          <OosIcon status={info.oos.status} className="h-2.5 w-2.5 sm:h-3 sm:w-3 shrink-0" label={info.oos.label} />
        )}
      </span>
    </td>
  );
}

/** Één artikelrij in de vergelijking: totalen van beide jaren, verschil en index. */
const VergelijkRow = React.memo(function VergelijkRow({ row, naamOverride }: {
  row: VergelijkRij;
  naamOverride?: string;
}) {
  const naam = naamOverride || row.omschrijving || 'Onbekend artikel';
  const d = row.totaalB - row.totaalA;
  const idx = vergelijkIndex(row);
  const TrendIcon = d > 0 ? TrendingUp : d < 0 ? TrendingDown : Minus;
  const trendColor = d > 0 ? 'text-green-700' : d < 0 ? 'text-red-600' : 'text-muted-foreground';
  return (
    <tr className="border-b hover:bg-muted/30 transition-colors text-[8px] sm:text-[11px] [content-visibility:auto] [contain-intrinsic-size:auto_36px]">
      <td className="px-1 py-1 text-muted-foreground whitespace-nowrap align-middle border-r">{row.artikelNr}</td>
      <td className="px-1 py-1 font-medium align-middle border-r">
        <div className="flex flex-col leading-none">
          <span className="truncate max-w-[90px] sm:max-w-xs text-[8px] sm:text-[10px] font-bold text-foreground">
            {naam}
          </span>
          {row.inhoud && (
            <span className="text-[6.5px] sm:text-[8px] text-muted-foreground font-normal mt-0.5">
              {row.inhoud}
            </span>
          )}
        </div>
      </td>
      <JaarTotaalCel waarde={row.totaalA} isWeighed={row.isWeighed} info={row.infoA} basis="bg-sky-50/40" />
      <JaarTotaalCel waarde={row.totaalB} isWeighed={row.isWeighed} info={row.infoB} basis="bg-emerald-50/40" />
      <td className={cn('px-0.5 py-1 text-center border-l align-middle tabular-nums', trendColor)}>
        <span className="inline-flex items-center justify-center gap-0.5">
          <TrendIcon className="h-2.5 w-2.5 sm:h-3 sm:w-3 shrink-0" />
          <span className="font-bold">{d === 0 ? '-' : fmtDiff(d, row.isWeighed)}</span>
        </span>
      </td>
      <td className={cn(
        'px-0.5 py-1 text-center border-l align-middle tabular-nums',
        !isFinite(idx) ? 'text-primary' : indexColor(row.totaalB, row.totaalA)
      )}>
        {!isFinite(idx) ? '∞' : idx > 0 ? Math.round(idx).toString() : '-'}
      </td>
    </tr>
  );
});

/** Kaart met een top-5 (stijgers of dalers) op index. */
function TopList({ title, icon: Icon, iconClass, rijen, naamVan, seizoenA, seizoenB }: {
  title: string;
  icon: React.ElementType;
  iconClass: string;
  rijen: VergelijkRij[];
  naamVan: (r: KerstRij) => string;
  seizoenA: number;
  seizoenB: number;
}) {
  return (
    <Card className="border shadow-none overflow-hidden">
      <CardHeader className="py-2">
        <CardTitle className="text-xs font-semibold flex items-center gap-1.5">
          <Icon className={cn('h-4 w-4', iconClass)} />{title}
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <table className="w-full text-[10px]">
          <thead>
            <tr className="border-b bg-muted/50 text-[9px]">
              <th className="px-1 py-0.5 text-left font-semibold">Artikel</th>
              <th className="px-1 py-0.5 text-center font-semibold border-l">{seizoenA}</th>
              <th className="px-1 py-0.5 text-center font-semibold">{seizoenB}</th>
              <th className="px-1 py-0.5 text-center font-semibold border-l">Verschil</th>
              <th className="px-1 py-0.5 text-center font-semibold">Idx</th>
            </tr>
          </thead>
          <tbody>
            {rijen.map(r => {
              const d = r.totaalB - r.totaalA;
              const idx = vergelijkIndex(r);
              const actieType = r.infoB.actieType !== 'none' ? r.infoB.actieType : r.infoA.actieType;
              const oos = r.infoB.oos ?? r.infoA.oos;
              const tooltip = [jaarTooltip(r.infoA), jaarTooltip(r.infoB)].filter(Boolean).join('\n');
              return (
                <tr key={r.artikelNr} className="border-b last:border-0">
                  <td className="px-1 py-0.5 max-w-[120px] sm:max-w-[180px]" title={tooltip || undefined}>
                    <span className="inline-flex items-center gap-0.5 max-w-full">
                      {actieType !== 'none' && (
                        <Megaphone className={cn('h-2.5 w-2.5 shrink-0', actieIconColor[actieType])} />
                      )}
                      {oos && (
                        <OosIcon status={oos.status} className="h-2.5 w-2.5 shrink-0" label={oos.label} />
                      )}
                      <span className="truncate">{naamVan(r)}</span>
                    </span>
                  </td>
                  <td className="px-1 py-0.5 text-center border-l tabular-nums">{fmtVal(r.totaalA, r.isWeighed)}</td>
                  <td className="px-1 py-0.5 text-center tabular-nums">{fmtVal(r.totaalB, r.isWeighed)}</td>
                  <td className={cn(
                    'px-1 py-0.5 text-center border-l tabular-nums font-semibold',
                    d > 0 ? 'text-green-700' : d < 0 ? 'text-red-600' : 'text-muted-foreground'
                  )}>
                    {d === 0 ? '-' : fmtDiff(d, r.isWeighed)}
                  </td>
                  <td className="px-1 py-0.5 text-center tabular-nums">{Math.round(idx)}</td>
                </tr>
              );
            })}
            {rijen.length === 0 && (
              <tr>
                <td colSpan={5} className="text-center py-3 text-muted-foreground">Geen artikelen.</td>
              </tr>
            )}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}

interface GrafiekDatum {
  artikelNr: string;
  naam: string;
  pct: number;
  totaalA: number;
  totaalB: number;
  isWeighed: boolean;
}

/** Tooltip van de verschilgrafiek. */
function VergelijkChartTooltip({ active, payload, seizoenA, seizoenB }: {
  active?: boolean;
  payload?: Array<{ payload: GrafiekDatum }>;
  seizoenA: number;
  seizoenB: number;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const d = payload[0].payload;
  return (
    <div className="rounded-md border bg-background px-2 py-1.5 text-[10px] shadow-md">
      <p className="font-bold mb-0.5">{d.naam}</p>
      <p>{seizoenA}: {fmtVal(d.totaalA, d.isWeighed)} · {seizoenB}: {fmtVal(d.totaalB, d.isWeighed)}</p>
      <p className={d.pct >= 0 ? 'text-green-700' : 'text-red-600'}>
        Verschil: {fmtDiff(d.totaalB - d.totaalA, d.isWeighed)} ({d.pct > 0 ? '+' : ''}{d.pct}%)
      </p>
    </div>
  );
}

/* ============================ Pagina ============================ */

const Kerst = () => {
  const metaFile = useArticleMetaFile();

  const [activeTab, setActiveTab] = useState<string>('cijfers');
  // Tabinhoud blijft gemount zodra een tab voor het eerst is geopend; daarna
  // wordt alleen nog met 'hidden' gewisseld. Zo is het terugschakelen naar een
  // eerdere tab instant en blijft alleen de eerste keer opbouwen duur.
  const [gemounteTabs, setGemounteTabs] = useState<Set<string>>(() => new Set(['cijfers']));
  // De zware artikeldata (alle weken rond kerst, beide jaren) is pas nodig op
  // de bestelhulp- en dagvergelijking-tab. Pas bij de eerste keer openen
  // berekenen, zodat de pagina (en de cijfers-tab) snel laadt.
  const [rijenGeopend, setRijenGeopend] = useState(false);
  const [, startTransition] = useTransition();
  const [bgFilter, setBgFilter] = useState<string>('');
  const [tagFilter, setTagFilter] = useState<string>('');
  const [actieFilter, setActieFilter] = useState<'all' | 'only' | 'exclude'>('all');
  const [detailSearch, setDetailSearch] = useState<string>('');
  const [sortField, setSortField] = useState<SortField>('artikelNr');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [popup, setPopup] = useState<{ rij: KerstRij; seizoen: 'A' | 'B'; kolom: number | null } | null>(null);
  // Hoofdartikelen waarvan de gekoppelde nummers tijdelijk los worden getoond.
  const [uitgesplitstKerst, setUitgesplitstKerst] = useState<Set<string>>(new Set());
  // Bestelhulp: verberg de 7 kolommen van het jaar ervoor zodat er één jaar
  // overblijft voor de leesbaarheid.
  const [verbergVorigJaar, setVerbergVorigJaar] = useState(false);
  const [vergSortField, setVergSortField] = useState<VergSortField>('verschil');
  const [vergSortDir, setVergSortDir] = useState<'asc' | 'desc'>('desc');

  /* ---------- Seizoenkeuze ---------- */
  const seizoenOpties = useMemo(() => {
    const opts = getAvailableKerstSeizoenen();
    return opts.length ? opts : [standaardSeizoen()];
  }, []);
  const [seizoenKeuze, setSeizoenKeuze] = useState<number | null>(null);
  const seizoenB = seizoenKeuze ?? seizoenOpties[seizoenOpties.length - 1];
  const seizoenA = seizoenB - 1;

  // Klik op het link-icoontje: gekoppelde nummers los tonen of weer samenvoegen.
  const toggleUitsplitsing = useCallback((root: string) => {
    setPopup(null);
    setUitgesplitstKerst(prev => {
      const next = new Set(prev);
      if (next.has(root)) next.delete(root); else next.add(root);
      return next;
    });
  }, []);

  // Tabwissel: de selectie is synchroon zichtbaar (meteen feedback), het
  // eventueel opbouwen van nieuwe tabinhoud loopt daarna in een transition,
  // zodat de klik zelf niet traag wordt (INP).
  const openTab = useCallback((tab: string) => {
    setActiveTab(tab);
    startTransition(() => {
      if (tab !== 'cijfers') setRijenGeopend(true);
      setGemounteTabs(prev => (prev.has(tab) ? prev : new Set(prev).add(tab)));
    });
  }, []);

  /* ---------- Dagconfiguratie per seizoen ---------- */
  const dagenA = useMemo(() => bouwKerstDagen(seizoenA), [seizoenA]);
  const dagenB = useMemo(() => bouwKerstDagen(seizoenB), [seizoenB]);
  const kerstWeekA = useMemo(() => kerstWeekVan(dagenA), [dagenA]);
  const kerstWeekB = useMemo(() => kerstWeekVan(dagenB), [dagenB]);

  /* ---------- Cijfers tab ---------- */
  const kerstRows = useMemo(
    () => buildRows(kerstWeekA.jaar, kerstWeekA.week, kerstWeekB.jaar, kerstWeekB.week),
    [kerstWeekA, kerstWeekB]
  );
  const preBRows = useMemo(
    () => buildRows(kerstWeekB.jaar, kerstWeekB.week - 1, kerstWeekB.jaar, kerstWeekB.week),
    [kerstWeekB]
  );
  const preARows = useMemo(
    () => buildRows(kerstWeekA.jaar, kerstWeekA.week - 1, kerstWeekA.jaar, kerstWeekA.week),
    [kerstWeekA]
  );

  const activeDays = kerstRows.filter(r => r.omzet2 > 0 || r.klanten2 > 0);
  const kerstTotals = activeDays.reduce(
    (acc, r) => ({
      omzet1: acc.omzet1 + r.omzet1, omzet2: acc.omzet2 + r.omzet2,
      klanten1: acc.klanten1 + r.klanten1, klanten2: acc.klanten2 + r.klanten2,
    }),
    { omzet1: 0, omzet2: 0, klanten1: 0, klanten2: 0 }
  );
  const besteding1 = calcBesteding(kerstTotals.omzet1, kerstTotals.klanten1);
  const besteding2 = calcBesteding(kerstTotals.omzet2, kerstTotals.klanten2);

  /* ---------- Bestelhulp / dagvergelijking tabs ---------- */
  // Pas berekenen als een van beide rijen-tabs voor het eerst is geopend.
  const ruweRijen = useMemo(
    () => (rijenGeopend ? verzamelRuweKerstRijen(dagenA, dagenB) : ([] as RuweKerstRij[])),
    [rijenGeopend, dagenA, dagenB]
  );

  // Gekoppelde nummers vormen standaard één rij onder het hoofdartikelnummer;
  // via het link-icoontje is een groep tijdelijk uit te splitsen.
  const alleRijen = useMemo(() => {
    if (!rijenGeopend) return [] as KerstRij[];
    const rawMap = new Map(ruweRijen.map(r => [r.artikelNr, r]));
    const groepen = new Map<string, string[]>();
    for (const r of ruweRijen) {
      const root = resolveArtikelNr(r.artikelNr);
      const lijst = groepen.get(root);
      if (lijst) lijst.push(r.artikelNr); else groepen.set(root, [r.artikelNr]);
    }
    const resultaat: KerstRij[] = [];
    for (const [root, members] of groepen) {
      const keten = getArtikelGroep(root).filter(m => members.includes(m));
      const leden = keten.length ? [...keten, ...members.filter(m => !keten.includes(m))] : members;
      if (leden.length === 1 || uitgesplitstKerst.has(root)) {
        for (const m of leden) {
          const r = rawMap.get(m)!;
          resultaat.push(maakKerstRij({ ...r, groepNrs: [m], ...(leden.length > 1 ? { isDeelVan: root } : {}) }));
        }
      } else {
        const ledenRijen = leden
          .map(m => rawMap.get(m))
          .filter((r): r is RuweKerstRij => !!r);
        resultaat.push(maakKerstRij({ ...mergeRuweKerstRijen(ledenRijen, root, dagenA, dagenB), groepNrs: leden }));
      }
    }
    return resultaat;
  }, [rijenGeopend, ruweRijen, uitgesplitstKerst, metaFile, dagenA, dagenB]);

  const gefilterdeRijen = useMemo(() => {
    let list = alleRijen;

    if (bgFilter || tagFilter) {
      list = list.filter(r => matchesArticleFilter(r.artikelNr, metaFile.meta, bgFilter, tagFilter));
    }
    if (actieFilter !== 'all') {
      list = list.filter(r => {
        const act = r.acties.length > 0;
        return actieFilter === 'only' ? act : !act;
      });
    }
    if (detailSearch) {
      const term = detailSearch.toLowerCase();
      list = list.filter(r => {
        const naam = metaFile.meta[r.artikelNr]?.naamOverride || r.omschrijving || '';
        return naam.toLowerCase().includes(term) || r.artikelNr.toLowerCase().includes(term);
      });
    }
    return list;
  }, [alleRijen, bgFilter, tagFilter, actieFilter, detailSearch, metaFile]);

  /* ---------- Vergelijking tab ---------- */
  // Alleen artikelen met verkoop in de kerstdagen van ten minste één van beide
  // jaren, eenmalig verrijkt met de OOS- en actie-info per jaar.
  const vergelijkRijen = useMemo(() => {
    return gefilterdeRijen
      .filter(r => r.totaalA > 0 || r.totaalB > 0)
      .map(r => ({
        ...r,
        infoA: berekenJaarInfo(r, dagenA),
        infoB: berekenJaarInfo(r, dagenB),
      }));
  }, [gefilterdeRijen, dagenA, dagenB]);

  const vergelijkNaamVan = useCallback(
    (r: KerstRij) => metaFile.meta[r.artikelNr]?.naamOverride || r.omschrijving || '',
    [metaFile]
  );

  const vergelijkGesorteerd = useMemo(() => {
    const list = [...vergelijkRijen];
    list.sort((a, b) => {
      let va: string | number;
      let vb: string | number;
      if (vergSortField === 'artikelNr') { va = a.artikelNr; vb = b.artikelNr; }
      else if (vergSortField === 'naam') { va = vergelijkNaamVan(a); vb = vergelijkNaamVan(b); }
      else if (vergSortField === 'totaalA') { va = a.totaalA; vb = b.totaalA; }
      else if (vergSortField === 'totaalB') { va = a.totaalB; vb = b.totaalB; }
      else if (vergSortField === 'verschil') { va = a.totaalB - a.totaalA; vb = b.totaalB - b.totaalA; }
      else { va = vergelijkIndex(a); vb = vergelijkIndex(b); }

      if (typeof va === 'string' && typeof vb === 'string') {
        const cmp = va.localeCompare(vb, 'nl', { numeric: true });
        return vergSortDir === 'asc' ? cmp : -cmp;
      }
      const numA = typeof va === 'number' && isFinite(va) ? va : Number.MAX_SAFE_INTEGER;
      const numB = typeof vb === 'number' && isFinite(vb) ? vb : Number.MAX_SAFE_INTEGER;
      return vergSortDir === 'asc' ? numA - numB : numB - numA;
    });
    return list;
  }, [vergelijkRijen, vergSortField, vergSortDir, vergelijkNaamVan]);

  const vergToggleSort = (field: VergSortField) => {
    if (vergSortField === field) {
      setVergSortDir(d => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setVergSortField(field);
      setVergSortDir(field === 'artikelNr' || field === 'naam' ? 'asc' : 'desc');
    }
  };

  const VergSortIcon = ({ field }: { field: VergSortField }) => {
    if (vergSortField !== field) return <ArrowUpDown className="h-3 w-3 opacity-30" />;
    return vergSortDir === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />;
  };

  // Analyse-cijfers over alle gefilterde artikelen.
  const vergelijkStats = useMemo(() => {
    let stA = 0, stB = 0, kgA = 0, kgB = 0;
    let stijgers = 0, dalers = 0, gelijk = 0, nieuw = 0, verdwenen = 0;
    let oosA = 0, oosB = 0, actieA = 0, actieB = 0;
    for (const r of vergelijkRijen) {
      if (r.isWeighed) { kgA += r.totaalA; kgB += r.totaalB; } else { stA += r.totaalA; stB += r.totaalB; }
      const idx = vergelijkIndex(r);
      if (r.totaalA <= 0) nieuw++;
      else if (r.totaalB <= 0) verdwenen++;
      else if (idx > 105) stijgers++;
      else if (idx < 95) dalers++;
      else gelijk++;
      if (r.infoA.oos) oosA++;
      if (r.infoB.oos) oosB++;
      if (r.infoA.actieType !== 'none') actieA++;
      if (r.infoB.actieType !== 'none') actieB++;
    }
    return { stA, stB, kgA, kgB, stijgers, dalers, gelijk, nieuw, verdwenen, oosA, oosB, actieA, actieB, totaal: vergelijkRijen.length };
  }, [vergelijkRijen]);

  // Top-5 op index; alleen artikelen met genoeg verkoop om zinvolle vergelijking te geven.
  const topStijgers = useMemo(() =>
    vergelijkRijen
      .filter(r => r.totaalA > 0 && r.totaalB > 0 && r.totaalA + r.totaalB >= VERGELIJK_MIN_EENHEDEN)
      .sort((a, b) => vergelijkIndex(b) - vergelijkIndex(a))
      .slice(0, 5),
  [vergelijkRijen]);

  const topDalers = useMemo(() =>
    vergelijkRijen
      .filter(r => r.totaalA > 0 && r.totaalA + r.totaalB >= VERGELIJK_MIN_EENHEDEN)
      .sort((a, b) => vergelijkIndex(a) - vergelijkIndex(b))
      .slice(0, 5),
  [vergelijkRijen]);

  // Grafiek: top 5 procentuele stijgers en dalers (eenheidloos, dus st en kg
  // worden eerlijk vergeleken).
  const grafiekData = useMemo<GrafiekDatum[]>(() => {
    const metPct = vergelijkRijen
      .filter(r => r.totaalA > 0 && r.totaalA + r.totaalB >= VERGELIJK_MIN_EENHEDEN)
      .map(r => {
        const naam = vergelijkNaamVan(r);
        return {
          artikelNr: r.artikelNr,
          naam: naam.length > 18 ? `${naam.slice(0, 17)}…` : naam,
          pct: Math.round(((r.totaalB - r.totaalA) / r.totaalA) * 100),
          totaalA: r.totaalA,
          totaalB: r.totaalB,
          isWeighed: r.isWeighed,
        };
      });
    const pos = metPct.filter(d => d.pct > 0).sort((a, b) => b.pct - a.pct).slice(0, 5);
    const neg = metPct.filter(d => d.pct < 0).sort((a, b) => a.pct - b.pct).slice(0, 5);
    return [...neg, ...pos].sort((a, b) => a.pct - b.pct);
  }, [vergelijkRijen, vergelijkNaamVan]);

  const gesorteerdeRijen = useMemo(() => {
    const list = [...gefilterdeRijen];
    const naamVan = (r: KerstRij) => metaFile.meta[r.artikelNr]?.naamOverride || r.omschrijving || '';
    list.sort((a, b) => {
      let va: string | number;
      let vb: string | number;
      if (sortField === 'artikelNr') { va = a.artikelNr; vb = b.artikelNr; }
      else if (sortField === 'naam') { va = naamVan(a); vb = naamVan(b); }
      else if (sortField === 'totaalA') { va = a.totaalA; vb = b.totaalA; }
      else if (sortField === 'totaalB') { va = a.totaalB; vb = b.totaalB; }
      else if (sortField === 'extraA') { va = a.extraA; vb = b.extraA; }
      else if (sortField === 'idxA') { va = a.idxA; vb = b.idxA; }
      else if (sortField === 'extraB') { va = a.extraB; vb = b.extraB; }
      else if (sortField === 'idxB') { va = a.idxB; vb = b.idxB; }
      else if (sortField.startsWith('dA_')) {
        const i = parseInt(sortField.split('_')[1], 10);
        va = a.dagA[i] ?? 0;
        vb = b.dagA[i] ?? 0;
      } else if (sortField.startsWith('dB_')) {
        const i = parseInt(sortField.split('_')[1], 10);
        va = a.dagB[i] ?? 0;
        vb = b.dagB[i] ?? 0;
      } else { va = 0; vb = 0; }

      if (typeof va === 'string' && typeof vb === 'string') {
        const cmp = va.localeCompare(vb, 'nl', { numeric: true });
        return sortDir === 'asc' ? cmp : -cmp;
      }
      const numA = typeof va === 'number' && isFinite(va) ? va : Number.MAX_SAFE_INTEGER;
      const numB = typeof vb === 'number' && isFinite(vb) ? vb : Number.MAX_SAFE_INTEGER;
      return sortDir === 'asc' ? numA - numB : numB - numA;
    });
    return list;
  }, [gefilterdeRijen, sortField, sortDir, metaFile]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir(d => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      const isTekst = field === 'artikelNr' || field === 'naam';
      setSortDir(isTekst ? 'asc' : 'desc');
    }
  };

  const SortIcon = ({ field }: { field: SortField }) => {
    if (sortField !== field) return <ArrowUpDown className="h-3 w-3 opacity-30" />;
    return sortDir === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />;
  };

  const totaalRegel = useMemo(() => {
    const dagASt = dagenA.map(() => 0);
    const dagAKg = dagenA.map(() => 0);
    const dagBSt = dagenB.map(() => 0);
    const dagBKg = dagenB.map(() => 0);
    let totASt = 0, totAKg = 0, totBSt = 0, totBKg = 0;
    let verwASt = 0, verwAKg = 0, verwBSt = 0, verwBKg = 0;
    for (const r of gesorteerdeRijen) {
      r.dagA.forEach((v, i) => {
        if (r.isWeighed) dagAKg[i] += v; else dagASt[i] += v;
      });
      r.dagB.forEach((v, i) => {
        if (r.isWeighed) dagBKg[i] += v; else dagBSt[i] += v;
      });
      const gA = r.dagGemA.reduce((s, v) => s + v, 0);
      const gB = r.dagGemB.reduce((s, v) => s + v, 0);
      if (r.isWeighed) { totAKg += r.totaalA; totBKg += r.totaalB; verwAKg += gA; verwBKg += gB; }
      else { totASt += r.totaalA; totBSt += r.totaalB; verwASt += gA; verwBSt += gB; }
    }
    return { dagASt, dagAKg, dagBSt, dagBKg, totASt, totAKg, totBSt, totBKg, verwASt, verwAKg, verwBSt, verwBKg };
  }, [gesorteerdeRijen, dagenA, dagenB]);

  const toonA = !verbergVorigJaar;

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main className="container mx-auto px-2 sm:px-4 py-4 space-y-4">
        {/* Titel + seizoenkeuze + tabs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2">
              <TreePine className="h-5 w-5 text-primary" />
              <h1 className="text-base font-black">Kerst Analyse</h1>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold text-muted-foreground whitespace-nowrap">Seizoen:</span>
              <Select value={String(seizoenB)} onValueChange={v => setSeizoenKeuze(Number(v))}>
                <SelectTrigger className="w-20 h-8 text-xs font-semibold">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {seizoenOpties.map(s => (
                    <SelectItem key={s} value={String(s)}>{s}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <Tabs value={activeTab} onValueChange={openTab} className="w-full sm:w-auto">
            <TabsList className="grid grid-cols-3 h-8 p-1 w-full sm:w-96">
              <TabsTrigger value="cijfers" className="text-[11px] font-bold uppercase gap-1">
                <Layers className="h-3.5 w-3.5" /> Cijfers
              </TabsTrigger>
              <TabsTrigger value="bestelhulp" className="text-[11px] font-bold uppercase gap-1">
                <ShoppingBasket className="h-3.5 w-3.5" /> Bestelhulp
              </TabsTrigger>
              <TabsTrigger value="dagvergelijking" className="text-[11px] font-bold uppercase gap-1">
                <CalendarDays className="h-3.5 w-3.5" /> Vergelijking
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        {/* ==================== Cijfers ==================== */}
        {gemounteTabs.has('cijfers') && (
          <div className={cn('space-y-6 animate-in fade-in duration-300', activeTab !== 'cijfers' && 'hidden')}>
            <div>
              <h2 className="text-sm font-semibold mb-2 flex items-center gap-1.5">
                <TreePine className="h-4 w-4 text-primary" /> Kerstweek samenvatting — {seizoenA} vs {seizoenB}
              </h2>
              <div className="grid grid-cols-3 gap-2">
                <KpiSummaryCard
                  label="Omzet"
                  icon={ShoppingCart}
                  value1={kerstTotals.omzet1}
                  value2={kerstTotals.omzet2}
                  prefix="€"
                  prevLabel={String(seizoenA)}
                />
                <KpiSummaryCard
                  label="Klanten"
                  icon={Users}
                  value1={kerstTotals.klanten1}
                  value2={kerstTotals.klanten2}
                  prevLabel={String(seizoenA)}
                />
                <KpiSummaryCard
                  label="Besteding"
                  icon={CreditCard}
                  value1={besteding1}
                  value2={besteding2}
                  prefix="€"
                  decimals
                  prevLabel={String(seizoenA)}
                />
              </div>
            </div>

            {/* Tabel 1: kerstweek van beide jaren */}
            <ComparisonTable
              title={`Kerstweek — ${seizoenA} vs ${seizoenB}`}
              subtitle={`${seizoenA} week ${kerstWeekA.week} (${weekDatumLabel(kerstWeekA.jaar, kerstWeekA.week)}) vs ${seizoenB} week ${kerstWeekB.week} (${weekDatumLabel(kerstWeekB.jaar, kerstWeekB.week)})`}
              rows={kerstRows}
              col1Label={String(seizoenA)}
              col2Label={String(seizoenB)}
            />

            {/* Tabel 2: week ervoor vs kerstweek van het gekozen jaar */}
            <ComparisonTable
              title={`Kerst ${seizoenB} — week ervoor vs kerstweek`}
              subtitle={`Week ${kerstWeekB.week - 1} vs week ${kerstWeekB.week} (${seizoenB})`}
              rows={preBRows}
              col1Label={`W${kerstWeekB.week - 1}`}
              col2Label={`W${kerstWeekB.week}`}
            />

            {/* Tabel 3: week ervoor vs kerstweek van het vorige jaar */}
            <ComparisonTable
              title={`Kerst ${seizoenA} — week ervoor vs kerstweek`}
              subtitle={`Week ${kerstWeekA.week - 1} vs week ${kerstWeekA.week} (${seizoenA})`}
              rows={preARows}
              col1Label={`W${kerstWeekA.week - 1}`}
              col2Label={`W${kerstWeekA.week}`}
            />
          </div>
        )}

        {/* ==================== Bestelhulp ==================== */}
        {gemounteTabs.has('bestelhulp') && (
          <div className={cn('space-y-4 animate-in fade-in duration-300', activeTab !== 'bestelhulp' && 'hidden')}>
            {/* Filterbalk */}
            <div className="flex flex-wrap items-center gap-2 bg-muted/30 p-2 rounded-lg">
              <ArticleFilterBar
                bestelgroep={bgFilter}
                tag={tagFilter}
                onChange={c => {
                  if (c.bestelgroep !== undefined) setBgFilter(c.bestelgroep);
                  if (c.tag !== undefined) setTagFilter(c.tag);
                }}
              />

              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-muted-foreground whitespace-nowrap">Actie:</span>
                <Select value={actieFilter} onValueChange={v => setActieFilter(v as 'all' | 'only' | 'exclude')}>
                  <SelectTrigger className="w-32 h-8 text-xs font-semibold">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Alle artikelen</SelectItem>
                    <SelectItem value="only">Alleen acties</SelectItem>
                    <SelectItem value="exclude">Geen acties</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <label className="flex items-center gap-2 text-xs font-medium cursor-pointer whitespace-nowrap">
                <Switch checked={verbergVorigJaar} onCheckedChange={setVerbergVorigJaar} />
                Verberg {seizoenA} (jaar ervoor)
              </label>

              <div className="relative flex-1 min-w-[160px] max-w-xs">
                <Search className="absolute left-2 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  value={detailSearch}
                  onChange={e => setDetailSearch(e.target.value)}
                  placeholder="Zoek artikel..."
                  className="h-8 pl-8 pr-7 text-xs bg-background"
                />
                {detailSearch && (
                  <button
                    onClick={() => setDetailSearch('')}
                    className="absolute right-2.5 top-2.5 hover:text-foreground text-muted-foreground p-0.5"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>

              {(bgFilter || tagFilter || detailSearch || actieFilter !== 'all') && (
                <button
                  onClick={() => { setBgFilter(''); setTagFilter(''); setDetailSearch(''); setActieFilter('all'); }}
                  className="text-xs text-muted-foreground hover:text-foreground"
                >
                  Reset
                </button>
              )}
            </div>

            <p className="text-[10px] text-muted-foreground">
              het kleine getal onder een dag is het verschil met het gemiddelde van dezelfde dag in de 4 weken ervoor (de hoogste van die 4 telt niet mee).
              Totaal = som van de 4 dagen voor kerst. Extra = totaal minus de som van die 4 daggemiddelden. Klik op een dag of op Extra voor de verkoop van de afgelopen weken.
            </p>

            {/* Artikeltabel */}
            <Card className="border shadow-none overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse">
                  <thead>
                    <tr className="bg-muted/50 border-b text-[9px] sm:text-[11px]">
                      <th rowSpan={2} className="px-1 py-1 text-left font-bold cursor-pointer select-none hover:bg-muted w-14 sm:w-16 border-r"
                        onClick={() => toggleSort('artikelNr')}>
                        <span className="flex items-center gap-0.5">Art.nr <SortIcon field="artikelNr" /></span>
                      </th>
                      <th rowSpan={2} className="px-1 py-1 text-left font-bold cursor-pointer select-none hover:bg-muted min-w-[100px] sm:min-w-[140px] border-r"
                        onClick={() => toggleSort('naam')}>
                        <span className="flex items-center gap-0.5">Artikelnaam <SortIcon field="naam" /></span>
                      </th>
                      {toonA && (
                        <>
                          <th colSpan={dagenA.length + 1} className="px-1 py-1 text-center font-bold border-l bg-sky-50/60 text-sky-700">
                            Dagen voor kerst {seizoenA}
                          </th>
                          <th colSpan={2} className="px-1 py-1 text-center font-bold border-l" title="Extra (stuks/kg) en index t.o.v. week ervoor">
                            Extra & Idx {seizoenA}
                          </th>
                        </>
                      )}
                      <th colSpan={dagenB.length + 1} className="px-1 py-1 text-center font-bold border-l bg-emerald-50/60 text-emerald-700">
                        Dagen voor kerst {seizoenB}
                      </th>
                      <th colSpan={2} className="px-1 py-1 text-center font-bold border-l" title="Extra (stuks/kg) en index t.o.v. het gemiddelde van dezelfde dag in de 4 weken ervoor">
                        Extra & Idx {seizoenB}
                      </th>
                    </tr>
                    <tr className="border-b bg-muted/30 text-[9px]">
                      {toonA && (
                        <>
                          {dagenA.map((d, i) => (
                            <th key={`kA-${d.datum}`}
                              className={cn('px-0.5 py-0.5 text-center font-bold cursor-pointer select-none hover:bg-muted w-9 sm:w-11 border-l')}
                              onClick={() => toggleSort(`dA_${i}` as SortField)}>
                              <span className="flex items-center justify-center gap-0.5">
                                {d.label}
                                <SortIcon field={`dA_${i}` as SortField} />
                              </span>
                            </th>
                          ))}
                          <th className="px-0.5 py-0.5 text-center font-bold border-l cursor-pointer select-none hover:bg-muted w-11 bg-sky-50/60"
                            onClick={() => toggleSort('totaalA')}
                            title={`Totaal van de 4 dagen voor kerst ${seizoenA}`}>
                            Totaal
                          </th>
                          <th className="px-0.5 py-0.5 text-center font-bold border-l cursor-pointer select-none hover:bg-muted w-11"
                            onClick={() => toggleSort('extraA')}>
                            Extra
                          </th>
                          <th className="px-0.5 py-0.5 text-center font-bold border-l cursor-pointer select-none hover:bg-muted w-11"
                            onClick={() => toggleSort('idxA')}>
                            Idx
                          </th>
                        </>
                      )}
                      {dagenB.map((d, i) => (
                        <th key={`kB-${d.datum}`}
                          className={cn('px-0.5 py-0.5 text-center font-bold cursor-pointer select-none hover:bg-muted w-9 sm:w-11 border-l')}
                          onClick={() => toggleSort(`dB_${i}` as SortField)}>
                          <span className="flex items-center justify-center gap-0.5">
                            {d.label}
                            <SortIcon field={`dB_${i}` as SortField} />
                          </span>
                        </th>
                      ))}
                      <th className="px-0.5 py-0.5 text-center font-bold border-l cursor-pointer select-none hover:bg-muted w-11 bg-emerald-50/60"
                        onClick={() => toggleSort('totaalB')}
                        title={`Totaal van de 4 dagen voor kerst ${seizoenB}`}>
                        Totaal
                      </th>
                      <th className="px-0.5 py-0.5 text-center font-bold border-l cursor-pointer select-none hover:bg-muted w-11"
                        onClick={() => toggleSort('extraB')}>
                        Extra
                      </th>
                      <th className="px-0.5 py-0.5 text-center font-bold border-l cursor-pointer select-none hover:bg-muted w-11"
                        onClick={() => toggleSort('idxB')}>
                        Idx
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {gesorteerdeRijen.map(row => (
                      <KerstTableRow
                        key={row.artikelNr}
                        row={row}
                        dagenA={dagenA}
                        dagenB={dagenB}
                        toonA={toonA}
                        naamOverride={metaFile.meta[row.artikelNr]?.naamOverride ?? undefined}
                        isUitgesplitst={uitgesplitstKerst.has(row.isDeelVan ?? row.artikelNr)}
                        onPopup={setPopup}
                        onToggle={toggleUitsplitsing}
                      />
                    ))}

                    {gesorteerdeRijen.length === 0 && (
                      <tr>
                        <td colSpan={2 + (toonA ? dagenA.length + 3 : 0) + dagenB.length + 3} className="text-center py-8 text-muted-foreground">
                          Geen verkoopgegevens beschikbaar of gevonden voor dit filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                  {gesorteerdeRijen.length > 0 && (
                    <tfoot>
                      <tr className="border-t-2 bg-muted/50 font-bold text-[9px] sm:text-[10px]">
                        <td className="px-1 py-1 border-r" colSpan={2}>Totaal (st / kg)</td>
                        {toonA && (
                          <>
                            {totaalRegel.dagASt.map((t, i) => (
                              <td key={`tA-${i}`} className={cn('px-0.5 py-1 text-center border-l tabular-nums leading-tight')}>
                                <div>{t > 0 ? Math.round(t).toLocaleString('nl-NL') : '-'}</div>
                                <div className="text-primary text-[9px]">{totaalRegel.dagAKg[i] > 0 ? totaalRegel.dagAKg[i].toFixed(0) : ''}</div>
                              </td>
                            ))}
                            <td className="px-0.5 py-1 text-center border-l tabular-nums leading-tight bg-sky-50/40">
                              <div>{Math.round(totaalRegel.totASt).toLocaleString('nl-NL')}</div>
                              <div className="text-primary text-[9px]">{totaalRegel.totAKg > 0 ? totaalRegel.totAKg.toFixed(0) : ''}</div>
                            </td>
                            <td className={cn(
                              'px-0.5 py-1 text-center tabular-nums leading-tight border-l',
                              totaalRegel.totASt - totaalRegel.verwASt >= 0 ? 'text-green-700' : 'text-red-600'
                            )}>
                              {fmtDiff(totaalRegel.totASt - totaalRegel.verwASt, false)}
                            </td>
                            <td className={cn('px-0.5 py-1 text-center tabular-nums', indexColor(totaalRegel.totASt, totaalRegel.verwASt))}>
                              {index(totaalRegel.totASt, totaalRegel.verwASt)}
                            </td>
                          </>
                        )}
                        {totaalRegel.dagBSt.map((t, i) => (
                          <td key={`tB-${i}`} className={cn('px-0.5 py-1 text-center border-l tabular-nums leading-tight bg-emerald-50/20')}>
                            <div>{t > 0 ? Math.round(t).toLocaleString('nl-NL') : '-'}</div>
                            <div className="text-primary text-[9px]">{totaalRegel.dagBKg[i] > 0 ? totaalRegel.dagBKg[i].toFixed(0) : ''}</div>
                          </td>
                        ))}
                        <td className="px-0.5 py-1 text-center border-l tabular-nums leading-tight bg-emerald-50/40">
                          <div>{Math.round(totaalRegel.totBSt).toLocaleString('nl-NL')}</div>
                          <div className="text-primary text-[9px]">{totaalRegel.totBKg > 0 ? totaalRegel.totBKg.toFixed(0) : ''}</div>
                        </td>
                        <td className={cn(
                          'px-0.5 py-1 text-center tabular-nums leading-tight border-l',
                          totaalRegel.totBSt - totaalRegel.verwBSt >= 0 ? 'text-green-700' : 'text-red-600'
                        )}>
                          {fmtDiff(totaalRegel.totBSt - totaalRegel.verwBSt, false)}
                        </td>
                        <td className={cn('px-0.5 py-1 text-center tabular-nums', indexColor(totaalRegel.totBSt, totaalRegel.verwBSt))}>
                          {index(totaalRegel.totBSt, totaalRegel.verwBSt)}
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </Card>
          </div>
        )}
        {/* ==================== Vergelijking ==================== */}
        {gemounteTabs.has('dagvergelijking') && (
          <div className={cn('space-y-4 animate-in fade-in duration-300', activeTab !== 'dagvergelijking' && 'hidden')}>
            {/* Filterbalk */}
            <div className="flex flex-wrap items-center gap-2 bg-muted/30 p-2 rounded-lg">
              <ArticleFilterBar
                bestelgroep={bgFilter}
                tag={tagFilter}
                onChange={c => {
                  if (c.bestelgroep !== undefined) setBgFilter(c.bestelgroep);
                  if (c.tag !== undefined) setTagFilter(c.tag);
                }}
              />

              <div className="relative flex-1 min-w-[160px] max-w-xs">
                <Search className="absolute left-2 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  value={detailSearch}
                  onChange={e => setDetailSearch(e.target.value)}
                  placeholder="Zoek artikel..."
                  className="h-8 pl-8 pr-7 text-xs bg-background"
                />
                {detailSearch && (
                  <button
                    onClick={() => setDetailSearch('')}
                    className="absolute right-2.5 top-2.5 hover:text-foreground text-muted-foreground p-0.5"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>

              {(bgFilter || tagFilter || detailSearch) && (
                <button
                  onClick={() => { setBgFilter(''); setTagFilter(''); setDetailSearch(''); }}
                  className="text-xs text-muted-foreground hover:text-foreground"
                >
                  Reset
                </button>
              )}
            </div>

            <p className="text-[10px] text-muted-foreground">
              Per artikel de totale verkoop van de 4 koopdagen voor kerst in beide jaren
              ({seizoenA}: {dagenA[0].label} t/m {dagenA[dagenA.length - 1].label} · {seizoenB}: {dagenB[0].label} t/m {dagenB[dagenB.length - 1].label}),
              met het verschil en de index (100 = gelijk verkocht). Toeter = actie in de kerstweek of de week ervoor
              (celkleur hoort bij het actietype); OOS-icoon = out-of-stock op één of meer kerstdagen (hover voor details).
              Klik op een kolomkop om te sorteren.
            </p>

            {/* Analyse-kaarten */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <KpiSummaryCard
                label="Totaal (stuks)"
                icon={ShoppingBasket}
                value1={vergelijkStats.stA}
                value2={vergelijkStats.stB}
                prevLabel={String(seizoenA)}
              />
              <KpiSummaryCard
                label="Totaal (kg)"
                icon={Scale}
                value1={vergelijkStats.kgA}
                value2={vergelijkStats.kgB}
                decimals
                prevLabel={String(seizoenA)}
              />
              <Card className="border shadow-none">
                <CardContent className="p-3">
                  <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground mb-1">
                    Artikelen ({vergelijkStats.totaal})
                  </p>
                  <div className="space-y-0.5 text-[10px]">
                    <p className="flex justify-between items-center">
                      <span className="inline-flex items-center gap-1"><TrendingUp className="h-3 w-3 text-green-700" />Stijgers</span>
                      <span className="font-bold">{vergelijkStats.stijgers}</span>
                    </p>
                    <p className="flex justify-between items-center">
                      <span className="inline-flex items-center gap-1"><TrendingDown className="h-3 w-3 text-red-600" />Dalers</span>
                      <span className="font-bold">{vergelijkStats.dalers}</span>
                    </p>
                    <p className="flex justify-between items-center">
                      <span className="inline-flex items-center gap-1"><Minus className="h-3 w-3 text-muted-foreground" />Gelijk (95–105)</span>
                      <span className="font-bold">{vergelijkStats.gelijk}</span>
                    </p>
                    <p className="flex justify-between items-center">
                      <span>Nieuw in {seizoenB}</span>
                      <span className="font-bold">{vergelijkStats.nieuw}</span>
                    </p>
                    <p className="flex justify-between items-center">
                      <span>Verdwenen in {seizoenB}</span>
                      <span className="font-bold">{vergelijkStats.verdwenen}</span>
                    </p>
                  </div>
                </CardContent>
              </Card>
              <Card className="border shadow-none">
                <CardContent className="p-3">
                  <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground mb-1">
                    OOS &amp; acties
                  </p>
                  <div className="space-y-0.5 text-[10px]">
                    <p className="flex justify-between items-center">
                      <span>OOS {seizoenA}</span>
                      <span className="font-bold">{vergelijkStats.oosA}</span>
                    </p>
                    <p className="flex justify-between items-center">
                      <span>OOS {seizoenB}</span>
                      <span className="font-bold">{vergelijkStats.oosB}</span>
                    </p>
                    <p className="flex justify-between items-center">
                      <span>Actie {seizoenA}</span>
                      <span className="font-bold">{vergelijkStats.actieA}</span>
                    </p>
                    <p className="flex justify-between items-center">
                      <span>Actie {seizoenB}</span>
                      <span className="font-bold">{vergelijkStats.actieB}</span>
                    </p>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Top 5 stijgers / dalers */}
            <div className="grid sm:grid-cols-2 gap-2">
              <TopList
                title={`Top 5 stijgers — index t.o.v. ${seizoenA}`}
                icon={TrendingUp}
                iconClass="text-green-700"
                rijen={topStijgers}
                naamVan={vergelijkNaamVan}
                seizoenA={seizoenA}
                seizoenB={seizoenB}
              />
              <TopList
                title={`Top 5 dalers — index t.o.v. ${seizoenA}`}
                icon={TrendingDown}
                iconClass="text-red-600"
                rijen={topDalers}
                naamVan={vergelijkNaamVan}
                seizoenA={seizoenA}
                seizoenB={seizoenB}
              />
            </div>

            {/* Artikeltabel */}
            <Card className="border shadow-none overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse">
                  <thead>
                    <tr className="bg-muted/50 border-b text-[9px] sm:text-[11px]">
                      <th className="px-1 py-1 text-left font-bold cursor-pointer select-none hover:bg-muted w-14 sm:w-16 border-r"
                        onClick={() => vergToggleSort('artikelNr')}>
                        <span className="flex items-center gap-0.5">Art.nr <VergSortIcon field="artikelNr" /></span>
                      </th>
                      <th className="px-1 py-1 text-left font-bold cursor-pointer select-none hover:bg-muted min-w-[100px] sm:min-w-[140px] border-r"
                        onClick={() => vergToggleSort('naam')}>
                        <span className="flex items-center gap-0.5">Artikelnaam <VergSortIcon field="naam" /></span>
                      </th>
                      <th className="px-1 py-1 text-center font-bold border-l bg-sky-50/60 text-sky-700 cursor-pointer select-none hover:bg-muted"
                        onClick={() => vergToggleSort('totaalA')}>
                        <span className="inline-flex items-center gap-0.5">Totaal {seizoenA} <VergSortIcon field="totaalA" /></span>
                      </th>
                      <th className="px-1 py-1 text-center font-bold border-l bg-emerald-50/60 text-emerald-700 cursor-pointer select-none hover:bg-muted"
                        onClick={() => vergToggleSort('totaalB')}>
                        <span className="inline-flex items-center gap-0.5">Totaal {seizoenB} <VergSortIcon field="totaalB" /></span>
                      </th>
                      <th className="px-1 py-1 text-center font-bold border-l cursor-pointer select-none hover:bg-muted"
                        onClick={() => vergToggleSort('verschil')}>
                        <span className="inline-flex items-center gap-0.5">Verschil <VergSortIcon field="verschil" /></span>
                      </th>
                      <th className="px-1 py-1 text-center font-bold border-l cursor-pointer select-none hover:bg-muted"
                        onClick={() => vergToggleSort('index')}>
                        <span className="inline-flex items-center gap-0.5">Index <VergSortIcon field="index" /></span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {vergelijkGesorteerd.map(row => (
                      <VergelijkRow
                        key={row.artikelNr}
                        row={row}
                        naamOverride={metaFile.meta[row.artikelNr]?.naamOverride ?? undefined}
                      />
                    ))}
                    {vergelijkGesorteerd.length === 0 && (
                      <tr>
                        <td colSpan={6} className="text-center py-8 text-muted-foreground">
                          Geen verkoopgegevens in de kerstdagen gevonden voor dit filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>

            {/* Grafiek: grootste procentuele verschillen */}
            <Card className="border shadow-none">
              <CardHeader className="py-2">
                <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
                  <BarChart3 className="h-4 w-4 text-primary" />
                  Grootste procentuele verschillen — {seizoenB} t.o.v. {seizoenA}
                </CardTitle>
              </CardHeader>
              <CardContent className="px-1 pb-2 pt-2 sm:px-3">
                {grafiekData.length > 0 ? (
                  <div style={{ height: Math.max(180, grafiekData.length * 30 + 40) }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={grafiekData} layout="vertical" margin={{ top: 4, right: 24, bottom: 4, left: 8 }}>
                        <CartesianGrid stroke="hsl(var(--border))" strokeOpacity={0.7} strokeDasharray="3 3" horizontal={false} />
                        <XAxis type="number" fontSize={9} tickLine={false} axisLine={false} tickFormatter={(v: number) => `${v}%`} />
                        <YAxis type="category" dataKey="naam" fontSize={9} width={110} tickLine={false} axisLine={false} />
                        <ReferenceLine x={0} stroke="hsl(var(--foreground))" strokeOpacity={0.35} />
                        <Tooltip
                          cursor={{ fill: 'hsl(var(--muted))' }}
                          content={<VergelijkChartTooltip seizoenA={seizoenA} seizoenB={seizoenB} />}
                        />
                        <Bar dataKey="pct" isAnimationActive={false} maxBarSize={18}>
                          {grafiekData.map(d => (
                            <Cell key={d.artikelNr} fill={d.pct >= 0 ? 'hsl(var(--accent))' : 'hsl(var(--destructive))'} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <p className="text-[10px] text-muted-foreground p-2">
                    Geen artikelen met voldoende verkoop in beide jaren voor een grafiek.
                  </p>
                )}
                <p className="px-1 text-[9px] text-muted-foreground">
                  Top 5 stijgers (groen) en top 5 dalers (rood) op procentueel verschil; zo worden stuks en kg eerlijk
                  vergeleken. De tabel toont alle gefilterde artikelen; de top-5 en de grafiek alleen artikelen
                  met minimaal {VERGELIJK_MIN_EENHEDEN} verkochte eenheden over beide jaren samen.
                </p>
              </CardContent>
            </Card>
          </div>
        )}
      </main>

      {/* Popup: verkoop van de afgelopen weken van die dag */}
      {popup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setPopup(null)}>
          <div
            className="bg-background border rounded-lg shadow-lg w-full max-w-sm max-h-[80vh] overflow-y-auto"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 border-b px-3 py-2 sticky top-0 bg-background z-10">
              <p className="text-xs font-bold leading-tight">
                {popup.rij.artikelNr} — {metaFile.meta[popup.rij.artikelNr]?.naamOverride || popup.rij.omschrijving || 'Onbekend artikel'}
              </p>
              <button onClick={() => setPopup(null)} className="text-muted-foreground hover:text-foreground p-0.5">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="p-3">
              {(() => {
                const dagen = popup.seizoen === 'A' ? dagenA : dagenB;
                const getRefs = (j: number) => (popup.seizoen === 'A' ? popup.rij.dagRefA[j] : popup.rij.dagRefB[j]);
                const getGem = (j: number) => (popup.seizoen === 'A' ? popup.rij.dagGemA[j] : popup.rij.dagGemB[j]);
                const getKerstW = (j: number) => (popup.seizoen === 'A' ? popup.rij.dagA[j] : popup.rij.dagB[j]);
                const cellCls = (j: number) => cn('py-0.5 text-center tabular-nums px-1', j === popup.kolom && 'bg-primary/10');

                return (
                  <table className="w-full text-[10px]">
                    <thead>
                      <tr className="border-b">
                        <th className="text-left py-0.5 font-normal text-muted-foreground w-12" />
                        {dagen.map((cfg, j) => (
                          <th key={j} className={cn('py-0.5 text-center font-bold px-1', j === popup.kolom && 'bg-primary/10 rounded-t')}>
                            {cfg.label.split(' ')[0]}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {[0, 1, 2, 3].map(i => (
                        <tr key={i} className="border-b">
                          <td className="py-0.5 text-muted-foreground">{i === 3 ? '-1w' : `-${4 - i}w`}</td>
                          {dagen.map((cfg, j) => {
                            const refs = getRefs(j);
                            const maxIdx = refs.indexOf(Math.max(...refs, 0));
                            const isMax = i === maxIdx && refs[maxIdx] > 0;
                            return (
                              <td key={j} className={cellCls(j)}>
                                <span className={cn(isMax && 'text-red-600 font-semibold')}>
                                  {fmtVal(refs[i], popup.rij.isWeighed)}
                                </span>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                      <tr className="border-b bg-muted/40 font-semibold">
                        <td className="py-0.5">Gem.</td>
                        {dagen.map((_, j) => (
                          <td key={j} className={cellCls(j)}>{fmtVal(getGem(j), popup.rij.isWeighed)}</td>
                        ))}
                      </tr>
                      <tr className="border-b font-bold">
                        <td className="py-0.5">Kerstweek</td>
                        {dagen.map((cfg, j) => {
                          const actieType = getArtikelActieType(popup.rij.artikelNr, cfg.jaar, cfg.week);
                          return (
                            <td key={j} className={cn(cellCls(j), actieType !== 'none' && actieBgClass[actieType])}>
                              <span className="inline-flex items-center justify-center gap-0.5">
                                {actieType !== 'none' && (
                                  <Megaphone className={cn('h-3 w-3 shrink-0', actieIconColor[actieType])} />
                                )}
                                {fmtVal(getKerstW(j), popup.rij.isWeighed)}
                              </span>
                            </td>
                          );
                        })}
                      </tr>
                      <tr>
                        <td className="py-0.5 text-muted-foreground">Extra</td>
                        {dagen.map((cfg, j) => {
                          const verschil = getKerstW(j) - getGem(j);
                          return (
                            <td key={j} className={cn(cellCls(j), verschil >= 0 ? 'text-green-600' : 'text-red-600')}>
                              {fmtDiff(verschil, popup.rij.isWeighed)}
                            </td>
                          );
                        })}
                      </tr>
                    </tbody>
                  </table>
                );
              })()}
              <p className="text-[9px] text-muted-foreground mt-2">
                Rood = hoogste week, niet meegeteld in het gemiddelde. Gem. = gemiddelde over 3 weken. Extra = kerstdag minus gem. Toeter = artikel zat die week in de actie; de celkleur hoort bij het actietype (rood = weekactie, oranje = weekendactie, blauw = nieuwsbrief, paars = eigen actie).
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Kerst;
