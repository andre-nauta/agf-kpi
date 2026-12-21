import React, { useCallback, useMemo, useState } from 'react';
import { Header } from '@/components/Header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { DAYS, calcBesteding, type Day } from '@/lib/kpi-types';
import { getWeekData, getAvailableYears } from '@/lib/kpi-storage';
import { getArticleWeekData } from '@/lib/article-storage';
import { useArticleMetaFile, matchesArticleFilter } from '@/lib/use-article-meta';
import { ArticleFilterBar } from '@/components/ArticleFilterBar';
import { getArtikelActieType } from '@/lib/article-utils';
import type { ActieType, ArticleRow, WeekArticleData } from '@/lib/article-types';
import {
  PartyPopper, TrendingUp, TrendingDown, Users, ShoppingCart, CreditCard, Layers, ShoppingBasket,
  Search, ArrowUpDown, ArrowUp, ArrowDown, X, Megaphone, Link2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { getDateFromWeekAndDay, getIsoYearWeek } from '@/lib/weather-service';
import { OosIcon } from '@/components/oos-visuals';
import { getOosRecord, oosStatusLabel, type OosRecord } from '@/lib/oos-storage';
import { resolveArtikelNr, getArtikelGroep } from '@/lib/article-links';

/* ============================ Configuratie ============================ */

/** Referentieweken voor de bestelhulp: dezelfde 4 weken als waar de kerstweek
 *  mee wordt vergeleken (per dag dezelfde weekdag, hoogste week valt af).
 *  De kerstweek zelf en de O&N-week tellen niet mee. */
const REF_WEKEN: readonly number[] = [48, 49, 50, 51];

const DAY_SHORT: Record<string, string> = {
  maandag: 'Ma', dinsdag: 'Di', woensdag: 'Wo',
  donderdag: 'Do', vrijdag: 'Vr', zaterdag: 'Za',
};

/** Seizoenlabel: decemberjaar -> bijv. 2026 -> '2026/27'. */
function seizoenLabel(decemberJaar: number): string {
  return `${decemberJaar}/${String((decemberJaar + 1) % 100).padStart(2, '0')}`;
}

interface DagKolom {
  day: Day;
  label: string;   // bijv. 'Za 27'
  datum: string;   // YYYY-MM-DD
  jaar: number;    // ISO-jaar van de dag (kan het jaar erna zijn)
  week: number;   // ISO-week van de dag
}

/** De 4 open koopdagen direct voor 1 januari (zondag gesloten), oudste eerst. */
function bouwOnDagen(decemberJaar: number): DagKolom[] {
  const kolommen: DagKolom[] = [];
  const d = new Date(Date.UTC(decemberJaar, 11, 31));
  while (kolommen.length < 4 && d.getUTCMonth() === 11) {
    const dow = d.getUTCDay(); // 0 = zondag
    if (dow !== 0) {
      const datum = d.toISOString().slice(0, 10);
      const iso = getIsoYearWeek(datum);
      const day = DAYS[dow - 1];
      kolommen.push({
        day,
        label: `${DAY_SHORT[day]} ${d.getUTCDate()}`,
        datum,
        jaar: iso.year,
        week: iso.week,
      });
    }
    d.setUTCDate(d.getUTCDate() - 1);
  }
  return kolommen.reverse();
}

/** ISO-jaar/week van een datum minus N dagen. */
function isoWeekMinus(datum: string, minDagen: number): { jaar: number; week: number } {
  const d = new Date(`${datum}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - minDagen);
  return getIsoYearWeek(d.toISOString().slice(0, 10));
}

/** Seizoenen (decemberjaren) met data rond de jaarwisseling: omzet in
 *  week 48 t/m 53 van het jaar zelf, of in week 1 van het jaar erna
 *  (de dagen vlak voor 1 januari horen ISO-technisch soms bij dat jaar). */
function getAvailableSeizoenen(): number[] {
  const seizoenen = new Set<number>();
  const heeftOmzet = (year: number, week: number) => {
    const wd = getWeekData(year, week);
    if ((wd.weekOmzet ?? 0) > 0) return true;
    return Object.values(wd.days ?? {}).some(dv => (dv?.omzet ?? 0) > 0);
  };
  for (const y of getAvailableYears()) {
    for (let w = 48; w <= 53; w++) {
      if (heeftOmzet(y, w)) { seizoenen.add(y); break; }
    }
    if (heeftOmzet(y, 1)) seizoenen.add(y - 1);
  }
  return [...seizoenen].sort((a, b) => a - b);
}

/** Standaardseizoen als er nog geen data is: het meest recente O&N. */
function standaardSeizoen(): number {
  const now = new Date();
  return now.getMonth() >= 10 ? now.getFullYear() : now.getFullYear() - 1;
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

interface OnCompRow {
  label: string;
  omzet1: number; omzet2: number;
  klanten1: number; klanten2: number;
  besteding1: number; besteding2: number;
}

/** Vergelijkt de 4 O&N-dagen van twee seizoenen positie voor positie. */
function buildOnRows(dagenA: DagKolom[], dagenB: DagKolom[]): OnCompRow[] {
  return dagenA.map((a, i) => {
    const b = dagenB[i];
    const wa = getWeekData(a.jaar, a.week).days[a.day];
    const wb = getWeekData(b.jaar, b.week).days[b.day];
    return {
      label: `Dag ${i + 1}`,
      omzet1: wa.omzet, omzet2: wb.omzet,
      klanten1: wa.klanten, klanten2: wb.klanten,
      besteding1: calcBesteding(wa.omzet, wa.klanten),
      besteding2: calcBesteding(wb.omzet, wb.klanten),
    };
  });
}

/** Vergelijkt elke O&N-dag met dezelfde weekdag één week eerder (kerstdagen). */
function buildKerstRefRows(dagen: DagKolom[]): OnCompRow[] {
  return dagen.map(k => {
    const ref = isoWeekMinus(k.datum, 7);
    const wa = getWeekData(ref.jaar, ref.week).days[k.day];
    const wb = getWeekData(k.jaar, k.week).days[k.day];
    return {
      label: k.label,
      omzet1: wa.omzet, omzet2: wb.omzet,
      klanten1: wa.klanten, klanten2: wb.klanten,
      besteding1: calcBesteding(wa.omzet, wa.klanten),
      besteding2: calcBesteding(wb.omzet, wb.klanten),
    };
  });
}

function ComparisonTable({ title, subtitle, rows, col1Label, col2Label }: {
  title: string; subtitle: string; rows: OnCompRow[];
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
          <PartyPopper className="h-4 w-4 text-primary" />{title}
        </CardTitle>
        <p className="text-[10px] text-muted-foreground">{subtitle}</p>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-[10px] sm:text-xs" style={{ borderCollapse: 'collapse' }}>
            <thead>
              <tr className="border-b bg-muted/50">
                <th className="px-1 py-1 text-left font-semibold w-14">Dag</th>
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
                <tr key={r.label} className="border-b">
                  <td className="px-1 py-0.5 font-medium">{r.label}</td>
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

interface OnRij {
  artikelNr: string;
  omschrijving: string;
  inhoud: string;
  isWeighed: boolean;
  dagA: number[];      // 4 O&N-dagen vorig seizoen
  dagB: number[];      // 4 O&N-dagen gekozen seizoen
  dagRefA: number[][]; // per kolom de 4 referentieweken (week 48-51, oud -> nieuw)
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

/** Ruwe O&N-rij: alleen dagwaarden en referentieweken. De afgeleide waarden
 *  (gemiddelden, lift, totalen, extra, idx) worden pas bij de weergave berekend,
 *  zodat gekoppelde artikelnummers eerst samengevoegd kunnen worden. */
interface RuweOnRij {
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

function verzamelRuweOnRijen(
  seizoenA: number, seizoenB: number,
  dagenA: DagKolom[], dagenB: DagKolom[],
): RuweOnRij[] {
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
  // (referentieweken 48-51 van het seizoensjaar + de weken van de O&N-dagen zelf)
  const nrs = new Set<string>();
  for (const [seizoen, dagen] of [[seizoenA, dagenA], [seizoenB, dagenB]] as [number, DagKolom[]][]) {
    for (const w of REF_WEKEN) weekMap(seizoen, w).forEach((_, nr) => nrs.add(nr));
    for (const d of dagen) weekMap(d.jaar, d.week).forEach((_, nr) => nrs.add(nr));
  }

  const rijen: RuweOnRij[] = [];
  for (const nr of nrs) {
    const dagA: number[] = [];
    const dagRefA: number[][] = [];
    for (const d of dagenA) {
      dagA.push(weekMap(d.jaar, d.week).get(nr)?.dagen[d.day]?.aantal || 0);
      const refs: number[] = [];
      for (const w of REF_WEKEN) {
        refs.push(weekMap(seizoenA, w).get(nr)?.dagen[d.day]?.aantal || 0);
      }
      dagRefA.push(refs);
    }

    const dagB: number[] = [];
    const dagRefB: number[][] = [];
    for (const d of dagenB) {
      dagB.push(weekMap(d.jaar, d.week).get(nr)?.dagen[d.day]?.aantal || 0);
      const refs: number[] = [];
      for (const w of REF_WEKEN) {
        refs.push(weekMap(seizoenB, w).get(nr)?.dagen[d.day]?.aantal || 0);
      }
      dagRefB.push(refs);
    }

    // Acties tijdens de O&N-dagen van beide seizoenen
    const actiesMap = new Map<string, { jaar: number; week: number; type: ActieType }>();
    for (const d of [...dagenA, ...dagenB]) {
      const type = getArtikelActieType(nr, d.jaar, d.week);
      if (type !== 'none') actiesMap.set(`${d.jaar}-${d.week}`, { jaar: d.jaar, week: d.week, type });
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
      acties: Array.from(actiesMap.values()),
    });
  }
  return rijen;
}

/** Afgeleide waarden (gemiddelde zonder hoogste week, lift, totalen, extra, idx). */
function maakOnRij(ruw: RuweOnRij & { groepNrs?: string[]; isDeelVan?: string }): OnRij {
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
function mergeRuweOnRijen(leden: RuweOnRij[], rootNr: string, dagenA: DagKolom[], dagenB: DagKolom[]): RuweOnRij {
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
const OnTableRow = React.memo(function OnTableRow({
  row, dagenA, dagenB, naamOverride, isUitgesplitst, onPopup, onToggle,
}: {
  row: OnRij;
  dagenA: DagKolom[];
  dagenB: DagKolom[];
  naamOverride?: string;
  isUitgesplitst: boolean;
  onPopup: (p: { rij: OnRij; seizoen: 'A' | 'B'; kolom: number | null }) => void;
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
    <tr className="border-b hover:bg-muted/30 transition-colors text-[8px] sm:text-[11px]">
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

/* ============================ Pagina ============================ */

const OudEnNieuw = () => {
  const metaFile = useArticleMetaFile();

  const [activeTab, setActiveTab] = useState<string>('cijfers');
  const [bgFilter, setBgFilter] = useState<string>('');
  const [tagFilter, setTagFilter] = useState<string>('');
  const [actieFilter, setActieFilter] = useState<'all' | 'only' | 'exclude'>('all');
  const [detailSearch, setDetailSearch] = useState<string>('');
  const [sortField, setSortField] = useState<SortField>('artikelNr');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [popup, setPopup] = useState<{ rij: OnRij; seizoen: 'A' | 'B'; kolom: number | null } | null>(null);
  // Hoofdartikelen waarvan de gekoppelde nummers tijdelijk los worden getoond.
  const [uitgesplitstOn, setUitgesplitstOn] = useState<Set<string>>(new Set());

  /* ---------- Seizoenkeuze ---------- */
  const seizoenOpties = useMemo(() => {
    const opts = getAvailableSeizoenen();
    return opts.length ? opts : [standaardSeizoen()];
  }, []);
  const [seizoenKeuze, setSeizoenKeuze] = useState<number | null>(null);
  const seizoenB = seizoenKeuze ?? seizoenOpties[seizoenOpties.length - 1];
  const seizoenA = seizoenB - 1;

  // Klik op het link-icoontje: gekoppelde nummers los tonen of weer samenvoegen.
  const toggleUitsplitsing = useCallback((root: string) => {
    setPopup(null);
    setUitgesplitstOn(prev => {
      const next = new Set(prev);
      if (next.has(root)) next.delete(root); else next.add(root);
      return next;
    });
  }, []);

  /* ---------- Dagconfiguratie per seizoen ---------- */
  const dagenA = useMemo(() => bouwOnDagen(seizoenA), [seizoenA]);
  const dagenB = useMemo(() => bouwOnDagen(seizoenB), [seizoenB]);

  /* ---------- Cijfers tab ---------- */
  const onRows = useMemo(() => buildOnRows(dagenA, dagenB), [dagenA, dagenB]);
  const kerstRefRowsA = useMemo(() => buildKerstRefRows(dagenA), [dagenA]);
  const kerstRefRowsB = useMemo(() => buildKerstRefRows(dagenB), [dagenB]);

  const activeRows = onRows.filter(r => r.omzet2 > 0 || r.klanten2 > 0);
  const onTotals = activeRows.reduce(
    (acc, r) => ({
      omzet1: acc.omzet1 + r.omzet1, omzet2: acc.omzet2 + r.omzet2,
      klanten1: acc.klanten1 + r.klanten1, klanten2: acc.klanten2 + r.klanten2,
    }),
    { omzet1: 0, omzet2: 0, klanten1: 0, klanten2: 0 }
  );
  const besteding1 = calcBesteding(onTotals.omzet1, onTotals.klanten1);
  const besteding2 = calcBesteding(onTotals.omzet2, onTotals.klanten2);

  /* ---------- Bestelhulp tab ---------- */
  const ruweRijen = useMemo(() => verzamelRuweOnRijen(seizoenA, seizoenB, dagenA, dagenB), [seizoenA, seizoenB, dagenA, dagenB]);

  // Gekoppelde nummers vormen standaard één rij onder het hoofdartikelnummer;
  // via het link-icoontje is een groep tijdelijk uit te splitsen.
  const alleRijen = useMemo(() => {
    const rawMap = new Map(ruweRijen.map(r => [r.artikelNr, r]));
    const groepen = new Map<string, string[]>();
    for (const r of ruweRijen) {
      const root = resolveArtikelNr(r.artikelNr);
      const lijst = groepen.get(root);
      if (lijst) lijst.push(r.artikelNr); else groepen.set(root, [r.artikelNr]);
    }
    const resultaat: OnRij[] = [];
    for (const [root, members] of groepen) {
      const keten = getArtikelGroep(root).filter(m => members.includes(m));
      const leden = keten.length ? [...keten, ...members.filter(m => !keten.includes(m))] : members;
      if (leden.length === 1 || uitgesplitstOn.has(root)) {
        for (const m of leden) {
          const r = rawMap.get(m)!;
          resultaat.push(maakOnRij({ ...r, groepNrs: [m], ...(leden.length > 1 ? { isDeelVan: root } : {}) }));
        }
      } else {
        const ledenRijen = leden
          .map(m => rawMap.get(m))
          .filter((r): r is RuweOnRij => !!r);
        resultaat.push(maakOnRij({ ...mergeRuweOnRijen(ledenRijen, root, dagenA, dagenB), groepNrs: leden }));
      }
    }
    return resultaat;
  }, [ruweRijen, uitgesplitstOn, metaFile, dagenA, dagenB]);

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

  const gesorteerdeRijen = useMemo(() => {
    const list = [...gefilterdeRijen];
    const naamVan = (r: OnRij) => metaFile.meta[r.artikelNr]?.naamOverride || r.omschrijving || '';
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

  const dagenTekst = (dagen: DagKolom[]) => dagen.map(d => d.label).join(', ');

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main className="container mx-auto px-2 sm:px-4 py-4 space-y-4">
        {/* Titel + seizoenkeuze + tabs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2">
              <PartyPopper className="h-5 w-5 text-primary" />
              <h1 className="text-base font-black">Oud &amp; Nieuw Analyse</h1>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold text-muted-foreground whitespace-nowrap">Seizoen:</span>
              <Select value={String(seizoenB)} onValueChange={v => setSeizoenKeuze(Number(v))}>
                <SelectTrigger className="w-[104px] h-8 text-xs font-semibold">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {seizoenOpties.map(s => (
                    <SelectItem key={s} value={String(s)}>{seizoenLabel(s)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full sm:w-auto">
            <TabsList className="grid grid-cols-2 h-8 p-1 w-full sm:w-64">
              <TabsTrigger value="cijfers" className="text-[11px] font-bold uppercase gap-1">
                <Layers className="h-3.5 w-3.5" /> Cijfers
              </TabsTrigger>
              <TabsTrigger value="bestelhulp" className="text-[11px] font-bold uppercase gap-1">
                <ShoppingBasket className="h-3.5 w-3.5" /> Bestelhulp
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        {/* ==================== Cijfers ==================== */}
        {activeTab === 'cijfers' && (
          <div className="space-y-6 animate-in fade-in duration-300">
            <div>
              <h2 className="text-sm font-semibold mb-2 flex items-center gap-1.5">
                <PartyPopper className="h-4 w-4 text-primary" /> Oud &amp; Nieuw samenvatting — {seizoenLabel(seizoenA)} vs {seizoenLabel(seizoenB)}
              </h2>
              <div className="grid grid-cols-3 gap-2">
                <KpiSummaryCard
                  label="Omzet"
                  icon={ShoppingCart}
                  value1={onTotals.omzet1}
                  value2={onTotals.omzet2}
                  prefix="€"
                  prevLabel={seizoenLabel(seizoenA)}
                />
                <KpiSummaryCard
                  label="Klanten"
                  icon={Users}
                  value1={onTotals.klanten1}
                  value2={onTotals.klanten2}
                  prevLabel={seizoenLabel(seizoenA)}
                />
                <KpiSummaryCard
                  label="Besteding"
                  icon={CreditCard}
                  value1={besteding1}
                  value2={besteding2}
                  prefix="€"
                  decimals
                  prevLabel={seizoenLabel(seizoenA)}
                />
              </div>
            </div>

            {/* Tabel 1: O&N-dagen vorig seizoen vs gekozen seizoen */}
            <ComparisonTable
              title={`O&N-dagen — ${seizoenLabel(seizoenA)} vs ${seizoenLabel(seizoenB)}`}
              subtitle={`${seizoenLabel(seizoenA)}: ${dagenTekst(dagenA)} dec · ${seizoenLabel(seizoenB)}: ${dagenTekst(dagenB)} dec`}
              rows={onRows}
              col1Label={seizoenLabel(seizoenA)}
              col2Label={seizoenLabel(seizoenB)}
            />

            {/* Tabel 2: kerstdagen vs O&N-dagen (gekozen seizoen) */}
            <ComparisonTable
              title={`O&N ${seizoenLabel(seizoenB)} — kerstdagen vs O&N-dagen`}
              subtitle="Per dag: dezelfde weekdag één week eerder (in de kerstweek) tegenover de O&N-dag"
              rows={kerstRefRowsB}
              col1Label="Kerst"
              col2Label="O&N"
            />

            {/* Tabel 3: kerstdagen vs O&N-dagen (vorig seizoen) */}
            <ComparisonTable
              title={`O&N ${seizoenLabel(seizoenA)} — kerstdagen vs O&N-dagen`}
              subtitle="Per dag: dezelfde weekdag één week eerder (in de kerstweek) tegenover de O&N-dag"
              rows={kerstRefRowsA}
              col1Label="Kerst"
              col2Label="O&N"
            />
          </div>
        )}

        {/* ==================== Bestelhulp ==================== */}
        {activeTab === 'bestelhulp' && (
          <div className="space-y-4 animate-in fade-in duration-300">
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
              het kleine getal onder een dag is het verschil met het gemiddelde van dezelfde weekdag in week 48 t/m 51 (de hoogste van die 4 weken telt niet mee).
              Totaal = som van de 4 dagen voor O&amp;N. Extra = totaal minus de som van die 4 daggemiddelden. Klik op een dag of op Extra voor de verkoop van de referentieweken.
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
                      <th colSpan={dagenA.length + 1} className="px-1 py-1 text-center font-bold border-l bg-sky-50/60 text-sky-700">
                        Dagen voor O&amp;N {seizoenLabel(seizoenA)}
                      </th>
                      <th colSpan={2} className="px-1 py-1 text-center font-bold border-l" title="Extra (stuks/kg) en index t.o.v. het gemiddelde van week 48-51">
                        Extra &amp; Idx {seizoenLabel(seizoenA)}
                      </th>
                      <th colSpan={dagenB.length + 1} className="px-1 py-1 text-center font-bold border-l bg-emerald-50/60 text-emerald-700">
                        Dagen voor O&amp;N {seizoenLabel(seizoenB)}
                      </th>
                      <th colSpan={2} className="px-1 py-1 text-center font-bold border-l" title="Extra (stuks/kg) en index t.o.v. het gemiddelde van week 48-51">
                        Extra &amp; Idx {seizoenLabel(seizoenB)}
                      </th>
                    </tr>
                    <tr className="border-b bg-muted/30 text-[9px]">
                      {dagenA.map((d, i) => (
                        <th key={`kA-${d.day}-${i}`}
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
                        title="Totaal van de 4 dagen voor O&N">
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
                      {dagenB.map((d, i) => (
                        <th key={`kB-${d.day}-${i}`}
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
                        title="Totaal van de 4 dagen voor O&N">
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
                      <OnTableRow
                        key={row.artikelNr}
                        row={row}
                        dagenA={dagenA}
                        dagenB={dagenB}
                        naamOverride={metaFile.meta[row.artikelNr]?.naamOverride ?? undefined}
                        isUitgesplitst={uitgesplitstOn.has(row.isDeelVan ?? row.artikelNr)}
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
      </main>

      {/* Popup: verkoop van de referentieweken van die dag */}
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
                const getOnW = (j: number) => (popup.seizoen === 'A' ? popup.rij.dagA[j] : popup.rij.dagB[j]);
                const cellCls = (j: number) => cn('py-0.5 text-center tabular-nums px-1', j === popup.kolom && 'bg-primary/10');

                return (
                  <table className="w-full text-[10px]">
                    <thead>
                      <tr className="border-b">
                        <th className="text-left py-0.5 font-normal text-muted-foreground w-12" />
                        {dagen.map((cfg, j) => (
                          <th key={j} className={cn('py-0.5 text-center font-bold px-1', j === popup.kolom && 'bg-primary/10 rounded-t')}>
                            {cfg.label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {REF_WEKEN.map((w, i) => (
                        <tr key={i} className="border-b">
                          <td className="py-0.5 text-muted-foreground">W{w}</td>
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
                        <td className="py-0.5">O&amp;N</td>
                        {dagen.map((cfg, j) => {
                          const actieType = getArtikelActieType(popup.rij.artikelNr, cfg.jaar, cfg.week);
                          return (
                            <td key={j} className={cn(cellCls(j), actieType !== 'none' && actieBgClass[actieType])}>
                              <span className="inline-flex items-center justify-center gap-0.5">
                                {actieType !== 'none' && (
                                  <Megaphone className={cn('h-3 w-3 shrink-0', actieIconColor[actieType])} />
                                )}
                                {fmtVal(getOnW(j), popup.rij.isWeighed)}
                              </span>
                            </td>
                          );
                        })}
                      </tr>
                      <tr>
                        <td className="py-0.5 text-muted-foreground">Extra</td>
                        {dagen.map((cfg, j) => {
                          const verschil = getOnW(j) - getGem(j);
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
                Rood = hoogste week, niet meegeteld in het gemiddelde. Gem. = gemiddelde over 3 weken (week 48 t/m 51, dezelfde weekdag).
                Extra = O&amp;N-dag minus gem. Toeter = artikel zat die week in de actie; de celkleur hoort bij het actietype
                (rood = weekactie, oranje = weekendactie, blauw = nieuwsbrief, paars = eigen actie).
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default OudEnNieuw;
