import React, { useCallback, useMemo, useState, useTransition } from 'react';
import { Header } from '@/components/Header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { DAYS, calcBesteding } from '@/lib/kpi-types';
import { getWeekData } from '@/lib/kpi-storage';
import { getArticleWeekData } from '@/lib/article-storage';
import { useArticleMetaFile, matchesArticleFilter } from '@/lib/use-article-meta';
import { ArticleFilterBar } from '@/components/ArticleFilterBar';
import { getArtikelActieType } from '@/lib/article-utils';
import type { ActieType, ArticleRow, WeekArticleData } from '@/lib/article-types';
import {
  TreePine, TrendingUp, TrendingDown, Users, ShoppingCart, CreditCard, Layers, ShoppingBasket,
  Search, ArrowUpDown, ArrowUp, ArrowDown, X, Megaphone, Link2, CalendarDays,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { getDateFromWeekAndDay } from '@/lib/weather-service';
import { OosIcon } from '@/components/oos-visuals';
import { getOosRecord, oosStatusLabel, type OosRecord } from '@/lib/oos-storage';
import { resolveArtikelNr, getArtikelGroep } from '@/lib/article-links';

/* ============================ Configuratie ============================ */

// Kerstweken en week ervoor (op verzoek: kerst = week 52 beide jaren)
const KERST_2025 = { jaar: 2025, week: 52 };
const KERST_2026 = { jaar: 2026, week: 52 };
const VOOR_2025 = { jaar: 2025, week: 51 };
const VOOR_2026 = { jaar: 2026, week: 51 };

const DAY_SHORT: Record<string, string> = {
  maandag: 'Ma', dinsdag: 'Di', woensdag: 'Wo',
  donderdag: 'Do', vrijdag: 'Vr', zaterdag: 'Za',
};

interface DagKolom {
  day: string;
  label: string;
  jaar: number;
  week: number;      // week waar de dag vandaan komt
}

// De koopdagen vlak voor kerst (zondag gesloten; gesloten kerstdagen geen kolom):
// 2025: za 20 dec (week 51) + ma 22, di 23, wo 24 (week 52). Do 25 + vr 26 gesloten.
// 2026: ma 21 t/m do 24 (week 52). Vr 25 + za 26 gesloten.
const DAGEN_2025: DagKolom[] = [
  { day: 'zaterdag', label: 'Za 20', jaar: 2025, week: 51 },
  { day: 'maandag', label: 'Ma 22', jaar: 2025, week: 52 },
  { day: 'dinsdag', label: 'Di 23', jaar: 2025, week: 52 },
  { day: 'woensdag', label: 'Wo 24', jaar: 2025, week: 52 },
];
const DAGEN_2026: DagKolom[] = [
  { day: 'maandag', label: 'Ma 21', jaar: 2026, week: 52 },
  { day: 'dinsdag', label: 'Di 22', jaar: 2026, week: 52 },
  { day: 'woensdag', label: 'Wo 23', jaar: 2026, week: 52 },
  { day: 'donderdag', label: 'Do 24', jaar: 2026, week: 52 },
];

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

function KpiSummaryCard({ label, icon: Icon, value1, value2, prefix, decimals }: {
  label: string; icon: React.ElementType; value1: number; value2: number; prefix?: string; decimals?: boolean;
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
            <span className="text-[10px] text-muted-foreground">2025</span>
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
  dag2025: number[];
  dag2026: number[];
  dagRef25: number[][]; // per kolom de 4 referentieweken (oud -> nieuw)
  dagRef26: number[][];
  dagGem25: number[];   // gemiddelde per kolom (4 weken, hoogste buiten beschouwing)
  dagGem26: number[];
  lift2025: number[];
  lift2026: number[];
  totaal25: number;
  totaal26: number;
  extra25: number;
  idx25: number;
  extra26: number;
  idx26: number;
  acties: { jaar: number; week: number; type: ActieType }[];
  /** Leden van de koppelingsgroep (oudste eerst) bij samengevoegde weergave. */
  groepNrs?: string[];
  /** Gezet als deze rij een los nummer is van een uitgesplitste groep. */
  isDeelVan?: string;
}

type SortField =
  | 'artikelNr' | 'naam' | 'totaal25' | 'totaal26'
  | 'extra25' | 'idx25' | 'extra26' | 'idx26'
  | `d25_${number}` | `d26_${number}`;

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
  dag2025: number[];
  dagRef25: number[][];
  dag2026: number[];
  dagRef26: number[][];
  acties: { jaar: number; week: number; type: ActieType }[];
}

function verzamelRuweKerstRijen(): RuweKerstRij[] {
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
  DAGEN_2025.forEach(d => {
    for (let w = d.week - 4; w <= d.week; w++) weekMap(d.jaar, w).forEach((_, nr) => nrs.add(nr));
  });
  DAGEN_2026.forEach(d => {
    for (let w = d.week - 4; w <= d.week; w++) weekMap(d.jaar, w).forEach((_, nr) => nrs.add(nr));
  });

  const rijen: RuweKerstRij[] = [];
  for (const nr of nrs) {
    const dag2025: number[] = [];
    const dagRef25: number[][] = [];
    for (const d of DAGEN_2025) {
      const kerstArt = weekMap(d.jaar, d.week).get(nr);
      dag2025.push(kerstArt?.dagen[d.day]?.aantal || 0);
      const refs: number[] = [];
      for (let w = d.week - 4; w <= d.week - 1; w++) {
        refs.push(weekMap(d.jaar, w).get(nr)?.dagen[d.day]?.aantal || 0);
      }
      dagRef25.push(refs);
    }

    const dag2026: number[] = [];
    const dagRef26: number[][] = [];
    for (const d of DAGEN_2026) {
      const kerstArt = weekMap(d.jaar, d.week).get(nr);
      dag2026.push(kerstArt?.dagen[d.day]?.aantal || 0);
      const refs: number[] = [];
      for (let w = d.week - 4; w <= d.week - 1; w++) {
        refs.push(weekMap(d.jaar, w).get(nr)?.dagen[d.day]?.aantal || 0);
      }
      dagRef26.push(refs);
    }

    const acties: { jaar: number; week: number; type: ActieType }[] = [];
    const weekPairs: { jaar: number; week: number }[] = [
      { jaar: KERST_2025.jaar, week: KERST_2025.week - 1 },
      { jaar: KERST_2025.jaar, week: KERST_2025.week },
      { jaar: KERST_2026.jaar, week: KERST_2026.week - 1 },
      { jaar: KERST_2026.jaar, week: KERST_2026.week },
    ];
    for (const wp of weekPairs) {
      const type = getArtikelActieType(nr, wp.jaar, wp.week);
      if (type !== 'none') acties.push({ ...wp, type });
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
      dag2025, dagRef25, dag2026, dagRef26,
      acties,
    });
  }
  return rijen;
}

/** Afgeleide waarden (gemiddelde zonder hoogste week, lift, totalen, extra, idx). */
function maakKerstRij(ruw: RuweKerstRij & { groepNrs?: string[]; isDeelVan?: string }): KerstRij {
  const dagGem25 = ruw.dagRef25.map(refs => gemZonderHoogste(refs));
  const dagGem26 = ruw.dagRef26.map(refs => gemZonderHoogste(refs));
  const lift2025 = ruw.dag2025.map((v, i) => v - dagGem25[i]);
  const lift2026 = ruw.dag2026.map((v, i) => v - dagGem26[i]);
  const totaal25 = ruw.dag2025.reduce((s, v) => s + v, 0);
  const totaal26 = ruw.dag2026.reduce((s, v) => s + v, 0);
  const verwacht25 = dagGem25.reduce((s, v) => s + v, 0);
  const verwacht26 = dagGem26.reduce((s, v) => s + v, 0);
  const extra25 = totaal25 - verwacht25;
  const extra26 = totaal26 - verwacht26;
  const idx25 = verwacht25 > 0 ? (totaal25 / verwacht25) * 100 : (totaal25 > 0 ? Infinity : 0);
  const idx26 = verwacht26 > 0 ? (totaal26 / verwacht26) * 100 : (totaal26 > 0 ? Infinity : 0);
  return {
    ...ruw,
    dagGem25, dagGem26, lift2025, lift2026,
    totaal25, totaal26,
    extra25, idx25, extra26, idx26,
  };
}

/** Meerdere ruwe rijen (gekoppelde nummers, zelfde product) samenvoegen tot één
 *  rij onder het hoofdartikelnummer. Referenties worden per dag opgeteld; de
 *  gemiddelden en de index worden daarna over de som berekend. */
function mergeRuweKerstRijen(leden: RuweKerstRij[], rootNr: string): RuweKerstRij {
  const som = (waarden: number[]) => waarden.reduce((s, v) => s + v, 0);
  const dag2025 = DAGEN_2025.map((_, i) => som(leden.map(r => r.dag2025[i] ?? 0)));
  const dagRef25 = DAGEN_2025.map((_, i) => [0, 1, 2, 3].map(j => som(leden.map(r => r.dagRef25[i]?.[j] ?? 0))));
  const dag2026 = DAGEN_2026.map((_, i) => som(leden.map(r => r.dag2026[i] ?? 0)));
  const dagRef26 = DAGEN_2026.map((_, i) => [0, 1, 2, 3].map(j => som(leden.map(r => r.dagRef26[i]?.[j] ?? 0))));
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
    dag2025, dagRef25, dag2026, dagRef26,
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
  row, naamOverride, isUitgesplitst, onPopup, onToggle,
}: {
  row: KerstRij;
  naamOverride?: string;
  isUitgesplitst: boolean;
  onPopup: (p: { rij: KerstRij; jaar: 2025 | 2026; kolom: number | null }) => void;
  onToggle: (root: string) => void;
}) {
  const info25 = useMemo(() => DAGEN_2025.map(k => ({
    oos: getOosRecord(getDateFromWeekAndDay(k.jaar, k.week, k.day), row.artikelNr),
    actie: getArtikelActieType(row.artikelNr, k.jaar, k.week),
  })), [row]);
  const info26 = useMemo(() => DAGEN_2026.map(k => ({
    oos: getOosRecord(getDateFromWeekAndDay(k.jaar, k.week, k.day), row.artikelNr),
    actie: getArtikelActieType(row.artikelNr, k.jaar, k.week),
  })), [row]);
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
      {row.dag2025.map((v, i) => {
        const kolom = DAGEN_2025[i];
        const { oos: oosRec, actie: actieType } = info25[i];
        return (
          <td key={`d25-${i}`} className={cn('px-0.5 py-1 text-center border-l align-middle cursor-pointer hover:bg-muted/50', actieType !== 'none' ? actieBgClass[actieType] : '', oosRec && 'ring-1 ring-inset ring-black')} onClick={() => onPopup({ rij: row, jaar: 2025, kolom: i })}>
            {renderDagCel(v, row.lift2025[i], row.isWeighed, actieType, oosRec)}
          </td>
        );
      })}
      <td className="px-0.5 py-1 text-center border-l align-middle font-bold tabular-nums bg-sky-50/40">
        {fmtVal(row.totaal25, row.isWeighed)}
      </td>
      <td className={cn(
        'px-0.5 py-1 text-center tabular-nums align-middle cursor-pointer hover:bg-muted/50 border-l',
        row.extra25 > 0 ? 'text-green-600' : row.extra25 < 0 ? 'text-red-600' : 'text-muted-foreground'
      )} onClick={() => onPopup({ rij: row, jaar: 2025, kolom: null })}>
        {row.extra25 === 0 ? '-' : fmtDiff(row.extra25, row.isWeighed)}
      </td>
      <td className={cn(
        'px-0.5 py-1 text-center tabular-nums align-middle',
        !isFinite(row.idx25)
          ? 'text-primary'
          : row.idx25 > 100
            ? 'text-green-600'
            : row.idx25 > 0
              ? 'text-red-600'
              : 'text-muted-foreground'
      )}>
        {!isFinite(row.idx25) ? '∞' : row.idx25 > 0 ? Math.round(row.idx25).toString() : '-'}
      </td>
      {row.dag2026.map((v, i) => {
        const kolom = DAGEN_2026[i];
        const { oos: oosRec, actie: actieType } = info26[i];
        return (
          <td key={`d26-${i}`} className={cn('px-0.5 py-1 text-center border-l align-middle cursor-pointer hover:bg-muted/50', actieType !== 'none' ? actieBgClass[actieType] : 'bg-emerald-50/20', oosRec && 'ring-1 ring-inset ring-black')} onClick={() => onPopup({ rij: row, jaar: 2026, kolom: i })}>
            {renderDagCel(v, row.lift2026[i], row.isWeighed, actieType, oosRec)}
          </td>
        );
      })}
      <td className="px-0.5 py-1 text-center border-l align-middle font-bold tabular-nums bg-emerald-50/40">
        {fmtVal(row.totaal26, row.isWeighed)}
      </td>
      <td className={cn(
        'px-0.5 py-1 text-center tabular-nums align-middle cursor-pointer hover:bg-muted/50 border-l',
        row.extra26 > 0 ? 'text-green-600' : row.extra26 < 0 ? 'text-red-600' : 'text-muted-foreground'
      )} onClick={() => onPopup({ rij: row, jaar: 2026, kolom: null })}>
        {row.extra26 === 0 ? '-' : fmtDiff(row.extra26, row.isWeighed)}
      </td>
      <td className={cn(
        'px-0.5 py-1 text-center tabular-nums align-middle',
        !isFinite(row.idx26)
          ? 'text-primary'
          : row.idx26 > 100
            ? 'text-green-600'
            : row.idx26 > 0
              ? 'text-red-600'
              : 'text-muted-foreground'
      )}>
        {!isFinite(row.idx26) ? '∞' : row.idx26 > 0 ? Math.round(row.idx26).toString() : '-'}
      </td>
    </tr>
  );
});

/* ============================ Dagvergelijking: rij ============================ */

/** Één artikelrij: per dag de verkoop 2026 (vet), 2025 (grijs) en het verschil (groen/rood). */
const KerstDagVergelijkRow = React.memo(function KerstDagVergelijkRow({
  row,
  naamOverride,
}: {
  row: KerstRij;
  naamOverride?: string;
}) {
  const naam = naamOverride || row.omschrijving || 'Onbekend artikel';
  const cel = (v26: number, v25: number) => {
    const d = v26 - v25;
    return (
      <td className="px-0.5 py-1 text-center border-l tabular-nums leading-tight">
        <div className="font-bold">{fmtVal(v26, row.isWeighed)}</div>
        <div className="text-muted-foreground text-[7.5px] sm:text-[8px]">{fmtVal(v25, row.isWeighed)}</div>
        <div
          className={cn(
            'text-[7.5px] sm:text-[8px] font-bold',
            d > 0 ? 'text-green-700' : d < 0 ? 'text-red-600' : 'text-muted-foreground'
          )}
        >
          {d === 0 ? '' : fmtDiff(d, row.isWeighed)}
        </div>
      </td>
    );
  };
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
      {DAGEN_2026.map((_, i) => cel(row.dag2026[i] ?? 0, row.dag2025[i] ?? 0))}
      {cel(row.totaal26, row.totaal25)}
    </tr>
  );
});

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
  const [popup, setPopup] = useState<{ rij: KerstRij; jaar: 2025 | 2026; kolom: number | null } | null>(null);
  // Hoofdartikelen waarvan de gekoppelde nummers tijdelijk los worden getoond.
  const [uitgesplitstKerst, setUitgesplitstKerst] = useState<Set<string>>(new Set());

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

  /* ---------- Cijfers tab (zoals Pinksteren) ---------- */
  const kerstRows = useMemo(() => buildRows(KERST_2025.jaar, KERST_2025.week, KERST_2026.jaar, KERST_2026.week), []);
  const pre2026Rows = useMemo(() => buildRows(VOOR_2026.jaar, VOOR_2026.week, KERST_2026.jaar, KERST_2026.week), []);
  const pre2025Rows = useMemo(() => buildRows(VOOR_2025.jaar, VOOR_2025.week, KERST_2025.jaar, KERST_2025.week), []);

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
    () => (rijenGeopend ? verzamelRuweKerstRijen() : ([] as RuweKerstRij[])),
    [rijenGeopend]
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
        resultaat.push(maakKerstRij({ ...mergeRuweKerstRijen(ledenRijen, root), groepNrs: leden }));
      }
    }
    return resultaat;
  }, [rijenGeopend, ruweRijen, uitgesplitstKerst, metaFile]);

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

  /* ---------- Dagvergelijking tab ---------- */
  // Alleen artikelen met verkoop in de kerstdagen van ten minste één van beide jaren.
  const dagVergelijkRijen = useMemo(
    () =>
      gefilterdeRijen
        .filter(r => r.totaal25 > 0 || r.totaal26 > 0)
        .sort((a, b) => b.totaal26 - a.totaal26),
    [gefilterdeRijen]
  );

  // Totalen per dag, gesplitst in stuks en kilogrammen zoals de bestelhulp.
  const dagVergelijkTotaal = useMemo(() => {
    const som = (rijen: KerstRij[], sel: (r: KerstRij) => number[], st: boolean) =>
      rijen.reduce((acc, r) => acc + (r.isWeighed === st ? 0 : sel(r).reduce((x, v) => x + v, 0)), 0);
    const kolomSom = (rijen: KerstRij[], key: 'dag2025' | 'dag2026', st: boolean) =>
      DAGEN_2025.map((_, i) =>
        rijen.reduce((acc, r) => acc + (r.isWeighed === st ? 0 : (r[key][i] ?? 0)), 0)
      );
    const dag25St = kolomSom(dagVergelijkRijen, 'dag2025', true);
    const dag25Kg = kolomSom(dagVergelijkRijen, 'dag2025', false);
    const dag26St = kolomSom(dagVergelijkRijen, 'dag2026', true);
    const dag26Kg = kolomSom(dagVergelijkRijen, 'dag2026', false);
    const tot25St = som(dagVergelijkRijen, r => [r.totaal25], true);
    const tot25Kg = som(dagVergelijkRijen, r => [r.totaal25], false);
    const tot26St = som(dagVergelijkRijen, r => [r.totaal26], true);
    const tot26Kg = som(dagVergelijkRijen, r => [r.totaal26], false);
    return { dag25St, dag25Kg, dag26St, dag26Kg, tot25St, tot25Kg, tot26St, tot26Kg };
  }, [dagVergelijkRijen]);

  const gesorteerdeRijen = useMemo(() => {
    const list = [...gefilterdeRijen];
    const naamVan = (r: KerstRij) => metaFile.meta[r.artikelNr]?.naamOverride || r.omschrijving || '';
    list.sort((a, b) => {
      let va: string | number;
      let vb: string | number;
      if (sortField === 'artikelNr') { va = a.artikelNr; vb = b.artikelNr; }
      else if (sortField === 'naam') { va = naamVan(a); vb = naamVan(b); }
      else if (sortField === 'totaal25') { va = a.totaal25; vb = b.totaal25; }
      else if (sortField === 'totaal26') { va = a.totaal26; vb = b.totaal26; }
      else if (sortField === 'extra25') { va = a.extra25; vb = b.extra25; }
      else if (sortField === 'idx25') { va = a.idx25; vb = b.idx25; }
      else if (sortField === 'extra26') { va = a.extra26; vb = b.extra26; }
      else if (sortField === 'idx26') { va = a.idx26; vb = b.idx26; }
      else if (sortField.startsWith('d25_')) {
        const i = parseInt(sortField.split('_')[1], 10);
        va = a.dag2025[i] ?? 0;
        vb = b.dag2025[i] ?? 0;
      } else if (sortField.startsWith('d26_')) {
        const i = parseInt(sortField.split('_')[1], 10);
        va = a.dag2026[i] ?? 0;
        vb = b.dag2026[i] ?? 0;
      } else { va = 0; vb = 0; }

      if (typeof va === 'string') {
        const cmp = va.localeCompare(vb, 'nl', { numeric: true });
        return sortDir === 'asc' ? cmp : -cmp;
      }
      if (!isFinite(va)) va = Number.MAX_SAFE_INTEGER;
      if (!isFinite(vb)) vb = Number.MAX_SAFE_INTEGER;
      return sortDir === 'asc' ? va - vb : vb - va;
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
    const dag25St = DAGEN_2025.map(() => 0);
    const dag25Kg = DAGEN_2025.map(() => 0);
    const dag26St = DAGEN_2026.map(() => 0);
    const dag26Kg = DAGEN_2026.map(() => 0);
    let tot25St = 0, tot25Kg = 0, tot26St = 0, tot26Kg = 0;
    let verw25St = 0, verw25Kg = 0, verw26St = 0, verw26Kg = 0;
    for (const r of gesorteerdeRijen) {
      r.dag2025.forEach((v, i) => {
        if (r.isWeighed) dag25Kg[i] += v; else dag25St[i] += v;
      });
      r.dag2026.forEach((v, i) => {
        if (r.isWeighed) dag26Kg[i] += v; else dag26St[i] += v;
      });
      const g25 = r.dagGem25.reduce((s, v) => s + v, 0);
      const g26 = r.dagGem26.reduce((s, v) => s + v, 0);
      if (r.isWeighed) { tot25Kg += r.totaal25; tot26Kg += r.totaal26; verw25Kg += g25; verw26Kg += g26; }
      else { tot25St += r.totaal25; tot26St += r.totaal26; verw25St += g25; verw26St += g26; }
    }
    return { dag25St, dag25Kg, dag26St, dag26Kg, tot25St, tot25Kg, tot26St, tot26Kg, verw25St, verw25Kg, verw26St, verw26Kg };
  }, [gesorteerdeRijen]);

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main className="container mx-auto px-2 sm:px-4 py-4 space-y-4">
        {/* Titel + tabs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-2">
          <div className="flex items-center gap-2">
            <TreePine className="h-5 w-5 text-primary" />
            <h1 className="text-base font-black">Kerst Analyse</h1>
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
                <CalendarDays className="h-3.5 w-3.5" /> Dagvergelijking
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        {/* ==================== Cijfers ==================== */}
        {gemounteTabs.has('cijfers') && (
          <div className={cn('space-y-6 animate-in fade-in duration-300', activeTab !== 'cijfers' && 'hidden')}>
            <div>
              <h2 className="text-sm font-semibold mb-2 flex items-center gap-1.5">
                <TreePine className="h-4 w-4 text-primary" /> Kerstweek samenvatting — 2025 vs 2026
              </h2>
              <div className="grid grid-cols-3 gap-2">
                <KpiSummaryCard
                  label="Omzet"
                  icon={ShoppingCart}
                  value1={kerstTotals.omzet1}
                  value2={kerstTotals.omzet2}
                  prefix="€"
                />
                <KpiSummaryCard
                  label="Klanten"
                  icon={Users}
                  value1={kerstTotals.klanten1}
                  value2={kerstTotals.klanten2}
                />
                <KpiSummaryCard
                  label="Besteding"
                  icon={CreditCard}
                  value1={besteding1}
                  value2={besteding2}
                  prefix="€"
                  decimals
                />
              </div>
            </div>

            {/* Tabel 1: Kerstweek 2025 vs 2026 */}
            <ComparisonTable
              title="Kerstweek — 2025 vs 2026"
              subtitle={`2025 week ${KERST_2025.week} (22-28 dec) vs 2026 week ${KERST_2026.week} (21-27 dec)`}
              rows={kerstRows}
              col1Label="2025"
              col2Label="2026"
            />

            {/* Tabel 2: Week ervoor vs kerstweek 2026 */}
            <ComparisonTable
              title="Kerst 2026 — week ervoor vs kerstweek"
              subtitle={`Week ${VOOR_2026.week} vs week ${KERST_2026.week} (2026)`}
              rows={pre2026Rows}
              col1Label={`W${VOOR_2026.week}`}
              col2Label={`W${KERST_2026.week}`}
            />

            {/* Tabel 3: Week ervoor vs kerstweek 2025 */}
            <ComparisonTable
              title="Kerst 2025 — week ervoor vs kerstweek"
              subtitle={`Week ${VOOR_2025.week} vs week ${KERST_2025.week} (2025)`}
              rows={pre2025Rows}
              col1Label={`W${VOOR_2025.week}`}
              col2Label={`W${KERST_2025.week}`}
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
                      <th colSpan={DAGEN_2025.length + 1} className="px-1 py-1 text-center font-bold border-l bg-sky-50/60 text-sky-700">
                        Dagen voor kerst 2025
                      </th>
                      <th colSpan={2} className="px-1 py-1 text-center font-bold border-l" title="Extra (stuks/kg) en index t.o.v. week ervoor">
                        Extra & Idx 2025
                      </th>
                      <th colSpan={DAGEN_2026.length + 1} className="px-1 py-1 text-center font-bold border-l bg-emerald-50/60 text-emerald-700">
                        Dagen voor kerst 2026
                      </th>
                      <th colSpan={2} className="px-1 py-1 text-center font-bold border-l" title="Extra (stuks/kg) en index t.o.v. het gemiddelde van dezelfde dag in de 4 weken ervoor">
                        Extra & Idx 2026
                      </th>
                    </tr>
                    <tr className="border-b bg-muted/30 text-[9px]">
                      {DAGEN_2025.map((d, i) => (
                        <th key={`k25-${d.day}`}
                          className={cn('px-0.5 py-0.5 text-center font-bold cursor-pointer select-none hover:bg-muted w-9 sm:w-11 border-l')}
                          onClick={() => toggleSort(`d25_${i}` as SortField)}>
                          <span className="flex items-center justify-center gap-0.5">
                            {d.label}
                            <SortIcon field={`d25_${i}` as SortField} />
                          </span>
                        </th>
                      ))}
                      <th className="px-0.5 py-0.5 text-center font-bold border-l cursor-pointer select-none hover:bg-muted w-11 bg-sky-50/60"
                        onClick={() => toggleSort('totaal25')}
                        title="Totaal van de 4 dagen voor kerst 2025">
                        Totaal
                      </th>
                      <th className="px-0.5 py-0.5 text-center font-bold border-l cursor-pointer select-none hover:bg-muted w-11"
                        onClick={() => toggleSort('extra25')}>
                        Extra
                      </th>
                      <th className="px-0.5 py-0.5 text-center font-bold border-l cursor-pointer select-none hover:bg-muted w-11"
                        onClick={() => toggleSort('idx25')}>
                        Idx
                      </th>
                      {DAGEN_2026.map((d, i) => (
                        <th key={`k26-${d.day}`}
                          className={cn('px-0.5 py-0.5 text-center font-bold cursor-pointer select-none hover:bg-muted w-9 sm:w-11 border-l')}
                          onClick={() => toggleSort(`d26_${i}` as SortField)}>
                          <span className="flex items-center justify-center gap-0.5">
                            {d.label}
                            <SortIcon field={`d26_${i}` as SortField} />
                          </span>
                        </th>
                      ))}
                      <th className="px-0.5 py-0.5 text-center font-bold border-l cursor-pointer select-none hover:bg-muted w-11 bg-emerald-50/60"
                        onClick={() => toggleSort('totaal26')}
                        title="Totaal van de 4 dagen voor kerst 2026">
                        Totaal
                      </th>
                      <th className="px-0.5 py-0.5 text-center font-bold border-l cursor-pointer select-none hover:bg-muted w-11"
                        onClick={() => toggleSort('extra26')}>
                        Extra
                      </th>
                      <th className="px-0.5 py-0.5 text-center font-bold border-l cursor-pointer select-none hover:bg-muted w-11"
                        onClick={() => toggleSort('idx26')}>
                        Idx
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {gesorteerdeRijen.map(row => (
                      <KerstTableRow
                        key={row.artikelNr}
                        row={row}
                        naamOverride={metaFile.meta[row.artikelNr]?.naamOverride ?? undefined}
                        isUitgesplitst={uitgesplitstKerst.has(row.isDeelVan ?? row.artikelNr)}
                        onPopup={setPopup}
                        onToggle={toggleUitsplitsing}
                      />
                    ))}

                    {gesorteerdeRijen.length === 0 && (
                      <tr>
                        <td colSpan={16} className="text-center py-8 text-muted-foreground">
                          Geen verkoopgegevens beschikbaar of gevonden voor dit filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                  {gesorteerdeRijen.length > 0 && (
                    <tfoot>
                      <tr className="border-t-2 bg-muted/50 font-bold text-[9px] sm:text-[10px]">
                        <td className="px-1 py-1 border-r" colSpan={2}>Totaal (st / kg)</td>
                        {totaalRegel.dag25St.map((t, i) => (
                          <td key={`t25-${i}`} className={cn('px-0.5 py-1 text-center border-l tabular-nums leading-tight')}>
                            <div>{t > 0 ? Math.round(t).toLocaleString('nl-NL') : '-'}</div>
                            <div className="text-primary text-[9px]">{totaalRegel.dag25Kg[i] > 0 ? totaalRegel.dag25Kg[i].toFixed(0) : ''}</div>
                          </td>
                        ))}
                        <td className="px-0.5 py-1 text-center border-l tabular-nums leading-tight bg-sky-50/40">
                          <div>{Math.round(totaalRegel.tot25St).toLocaleString('nl-NL')}</div>
                          <div className="text-primary text-[9px]">{totaalRegel.tot25Kg > 0 ? totaalRegel.tot25Kg.toFixed(0) : ''}</div>
                        </td>
                        <td className={cn(
                          'px-0.5 py-1 text-center tabular-nums leading-tight border-l',
                          totaalRegel.tot25St - totaalRegel.verw25St >= 0 ? 'text-green-700' : 'text-red-600'
                        )}>
                          {fmtDiff(totaalRegel.tot25St - totaalRegel.verw25St, false)}
                        </td>
                        <td className={cn('px-0.5 py-1 text-center tabular-nums', indexColor(totaalRegel.tot25St, totaalRegel.verw25St))}>
                          {index(totaalRegel.tot25St, totaalRegel.verw25St)}
                        </td>
                        {totaalRegel.dag26St.map((t, i) => (
                          <td key={`t26-${i}`} className={cn('px-0.5 py-1 text-center border-l tabular-nums leading-tight bg-emerald-50/20')}>
                            <div>{t > 0 ? Math.round(t).toLocaleString('nl-NL') : '-'}</div>
                            <div className="text-primary text-[9px]">{totaalRegel.dag26Kg[i] > 0 ? totaalRegel.dag26Kg[i].toFixed(0) : ''}</div>
                          </td>
                        ))}
                        <td className="px-0.5 py-1 text-center border-l tabular-nums leading-tight bg-emerald-50/40">
                          <div>{Math.round(totaalRegel.tot26St).toLocaleString('nl-NL')}</div>
                          <div className="text-primary text-[9px]">{totaalRegel.tot26Kg > 0 ? totaalRegel.tot26Kg.toFixed(0) : ''}</div>
                        </td>
                        <td className={cn(
                          'px-0.5 py-1 text-center tabular-nums leading-tight border-l',
                          totaalRegel.tot26St - totaalRegel.verw26St >= 0 ? 'text-green-700' : 'text-red-600'
                        )}>
                          {fmtDiff(totaalRegel.tot26St - totaalRegel.verw26St, false)}
                        </td>
                        <td className={cn('px-0.5 py-1 text-center tabular-nums', indexColor(totaalRegel.tot26St, totaalRegel.verw26St))}>
                          {index(totaalRegel.tot26St, totaalRegel.verw26St)}
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </Card>
          </div>
        )}
        {/* ==================== Dagvergelijking ==================== */}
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
              Per cel van boven naar beneden: verkoop 2026 (vet), verkoop 2025 (grijs) en het verschil
              (groen = meer, rood = minder). Dag 1 t/m 4 zijn de koopdagen direct voor kerst:
              2025 za 20 t/m wo 24, 2026 ma 21 t/m do 24. Totalen: stuks, met kilo’s eronder waar van toepassing.
            </p>

            {/* Artikeltabel */}
            <Card className="border shadow-none overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse">
                  <thead>
                    <tr className="bg-muted/50 border-b text-[9px] sm:text-[11px]">
                      <th className="px-1 py-1 text-left font-bold w-10 sm:w-14 border-r">Art.nr</th>
                      <th className="px-1 py-1 text-left font-bold min-w-[70px] sm:min-w-[140px] border-r">Artikelnaam</th>
                      {DAGEN_2026.map((d, i) => (
                        <th key={`dvh-${i}`} className="px-0.5 py-0.5 text-center font-bold border-l w-10 sm:w-12">
                          <div>Dag {i + 1}</div>
                          <div className="text-[7px] sm:text-[8px] font-semibold text-muted-foreground whitespace-nowrap leading-tight">
                            {DAGEN_2025[i].label} ’25
                          </div>
                          <div className="text-[7px] sm:text-[8px] font-semibold text-muted-foreground whitespace-nowrap leading-tight">
                            {d.label} ’26
                          </div>
                        </th>
                      ))}
                      <th className="px-0.5 py-0.5 text-center font-bold border-l w-10 sm:w-12">
                        <div>Totaal</div>
                        <div className="text-[7px] sm:text-[8px] font-semibold text-muted-foreground whitespace-nowrap leading-tight">4 dagen</div>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {dagVergelijkRijen.map(row => (
                      <KerstDagVergelijkRow
                        key={row.artikelNr}
                        row={row}
                        naamOverride={metaFile.meta[row.artikelNr]?.naamOverride ?? undefined}
                      />
                    ))}
                    {dagVergelijkRijen.length === 0 && (
                      <tr>
                        <td colSpan={7} className="text-center py-8 text-muted-foreground">
                          Geen verkoopgegevens in de kerstdagen gevonden voor dit filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                  {dagVergelijkRijen.length > 0 && (
                    <tfoot>
                      <tr className="border-t-2 bg-muted/50 font-bold text-[9px] sm:text-[10px]">
                        <td className="px-1 py-1 border-r" colSpan={2}>Totaal</td>
                        {[0, 1, 2, 3].map(i => {
                          const st26 = dagVergelijkTotaal.dag26St[i];
                          const st25 = dagVergelijkTotaal.dag25St[i];
                          const kg26 = dagVergelijkTotaal.dag26Kg[i];
                          const kg25 = dagVergelijkTotaal.dag25Kg[i];
                          const d = st26 - st25;
                          return (
                            <td key={`dvt-${i}`} className="px-0.5 py-1 text-center border-l tabular-nums leading-tight">
                              <div>{st26 > 0 ? Math.round(st26).toLocaleString('nl-NL') : '-'}</div>
                              <div className="text-primary text-[7px] sm:text-[8px]">{kg26 > 0 ? `${kg26.toFixed(0)} kg` : ''}</div>
                              <div className="text-muted-foreground text-[7.5px] sm:text-[8px] font-semibold">{st25 > 0 ? Math.round(st25).toLocaleString('nl-NL') : '-'}</div>
                              <div className="text-muted-foreground text-[7px] sm:text-[8px]">{kg25 > 0 ? `${kg25.toFixed(0)} kg` : ''}</div>
                              <div className={cn('text-[7px] sm:text-[8px]', d > 0 ? 'text-green-700' : d < 0 ? 'text-red-600' : 'text-muted-foreground')}>
                                {d === 0 ? '' : fmtDiff(d, false)}
                              </div>
                            </td>
                          );
                        })}
                        <td className="px-0.5 py-1 text-center border-l tabular-nums leading-tight">
                          <div>{Math.round(dagVergelijkTotaal.tot26St).toLocaleString('nl-NL')}</div>
                          <div className="text-primary text-[7px] sm:text-[8px]">{dagVergelijkTotaal.tot26Kg > 0 ? `${dagVergelijkTotaal.tot26Kg.toFixed(0)} kg` : ''}</div>
                          <div className="text-muted-foreground text-[7.5px] sm:text-[8px] font-semibold">{Math.round(dagVergelijkTotaal.tot25St).toLocaleString('nl-NL')}</div>
                          <div className="text-muted-foreground text-[7px] sm:text-[8px]">{dagVergelijkTotaal.tot25Kg > 0 ? `${dagVergelijkTotaal.tot25Kg.toFixed(0)} kg` : ''}</div>
                          <div className={cn('text-[7px] sm:text-[8px]', dagVergelijkTotaal.tot26St - dagVergelijkTotaal.tot25St >= 0 ? 'text-green-700' : 'text-red-600')}>
                            {fmtDiff(dagVergelijkTotaal.tot26St - dagVergelijkTotaal.tot25St, false)}
                          </div>
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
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
                const dagen = popup.jaar === 2025 ? DAGEN_2025 : DAGEN_2026;
                const getRefs = (j: number) => (popup.jaar === 2025 ? popup.rij.dagRef25[j] : popup.rij.dagRef26[j]);
                const getGem = (j: number) => (popup.jaar === 2025 ? popup.rij.dagGem25[j] : popup.rij.dagGem26[j]);
                const getKerstW = (j: number) => (popup.jaar === 2025 ? popup.rij.dag2025[j] : popup.rij.dag2026[j]);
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
