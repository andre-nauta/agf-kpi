import React, { useMemo, useState } from 'react';
import { Header } from '@/components/Header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { DAYS, DAY_LABELS, calcBesteding } from '@/lib/kpi-types';
import type { Day } from '@/lib/kpi-types';
import { getWeekData } from '@/lib/kpi-storage';
import { getArticleWeekData } from '@/lib/article-storage';
import { useArticleMetaFile, matchesArticleFilter } from '@/lib/use-article-meta';
import { ArticleFilterBar } from '@/components/ArticleFilterBar';
import { getArtikelActieType } from '@/lib/article-utils';
import { SALE_DAYS } from '@/lib/article-types';
import type { ActieType, ArticleRow, WeekArticleData } from '@/lib/article-types';
import {
  TreePine, TrendingUp, TrendingDown, Users, ShoppingCart, CreditCard, Layers, ShoppingBasket,
  Search, ArrowUpDown, ArrowUp, ArrowDown, X, Snowflake, Megaphone,
} from 'lucide-react';
import { cn } from '@/lib/utils';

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

/** ISO week én ISO jaar van een datum (week van de donderdag). */
function isoWeekOf(date: Date): { week: number; year: number } {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const year = d.getUTCFullYear();
  const yearStart = new Date(Date.UTC(year, 0, 1));
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return { week, year };
}

type Soort = 'voor' | 'na';

interface DagSlot {
  label: string;
  datum: Date;
  week: number;
  weekYear: number;
  dayKey: Day;
  soort: Soort;
}

const KERST_LABEL = 'Kerst 25+26';

/**
 * Bepaalt de koopdagen rond kerst (op datum, niet op weekdag):
 * - de open dagen van 21 t/m 24 december,
 * - 25 + 26 december zijn altijd gesloten (smalle kolom),
 * - daarna de eerste 3 open dagen vanaf 27 december (zondagen overgeslagen).
 */
function buildKerstDagen(kerstJaar: number): DagSlot[] {
  const dagen: DagSlot[] = [];
  const push = (d: Date, soort: Soort) => {
    const dow = d.getDay();
    if (dow === 0) return; // zondag: winkel dicht
    const wd = DAYS[dow - 1];
    const iw = isoWeekOf(d);
    dagen.push({
      label: `${DAY_LABELS[wd]} ${d.getDate()}`,
      datum: d,
      week: iw.week,
      weekYear: iw.year,
      dayKey: wd,
      soort,
    });
  };

  for (let dd = 21; dd <= 24; dd++) push(new Date(kerstJaar, 11, dd), 'voor');
  let count = 0;
  for (let dd = 27; count < 3 && dd <= 34; dd++) {
    const d = new Date(kerstJaar, 11, dd);
    if (d.getMonth() === 0 && d.getDate() > 2) break; // niet verder dan 2 januari
    const dow = d.getDay();
    if (dow === 0) continue;
    push(d, 'na');
    count++;
  }
  return dagen;
}

const KERST_GESLOTEN_TEKST = 'Winkel gesloten op 25 en 26 december';

function indexColor(cur: number, prev: number) {
  if (prev === 0) return '';
  const idx = (cur / prev) * 100;
  if (idx >= 105) return 'text-green-700 font-bold';
  if (idx >= 100) return 'text-green-600';
  if (idx >= 95) return 'text-orange-600';
  return 'text-red-600 font-bold';
}

/* ============================ Actie-hulp ============================ */

const actieLabel: Record<ActieType, string> = {
  none: '',
  week: 'Weekactie',
  weekend: 'Weekendactie',
  'weekend-nieuwsbrief': 'Weekendactie (nieuwsbrief)',
  'eigen-actie': 'Eigen actie',
};

const actieIconColor: Record<ActieType, string> = {
  none: '',
  week: 'text-red-600',
  weekend: 'text-orange-600',
  'weekend-nieuwsbrief': 'text-blue-600',
  'eigen-actie': 'text-purple-600',
};

/* ============================ Cijfers: tabellen ============================ */

interface PeriodeDagRij {
  dag: string;
  datumLabel: string;
  omzet: number;
  klanten: number;
  besteding: number;
  basisOmzet: number; // gemiddelde zelfde weekdag W50+W51
  basisKlanten: number;
}

function PeriodeDagTabel({ rijen, jaar }: { rijen: PeriodeDagRij[]; jaar: number }) {
  const tot = rijen.reduce(
    (a, r) => ({
      omzet: a.omzet + r.omzet, klanten: a.klanten + r.klanten,
      basisOmzet: a.basisOmzet + r.basisOmzet, basisKlanten: a.basisKlanten + r.basisKlanten,
    }),
    { omzet: 0, klanten: 0, basisOmzet: 0, basisKlanten: 0 }
  );

  return (
    <Card>
      <CardHeader className="py-2">
        <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
          <TreePine className="h-4 w-4 text-primary" /> Kerstperiode {jaar} per dag
        </CardTitle>
        <p className="text-[10px] text-muted-foreground">
          Verkoop per koopdag t.o.v. het gemiddelde van dezelfde weekdag in week 50 en 51. {KERST_GESLOTEN_TEKST}.
        </p>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-[10px] sm:text-xs" style={{ borderCollapse: 'collapse' }}>
            <thead>
              <tr className="border-b bg-muted/50">
                <th className="px-1 py-1 text-left font-semibold w-16">Dag</th>
                <th className="px-1 py-1 text-center font-semibold border-l" colSpan={4}>Omzet (€)</th>
                <th className="px-1 py-1 text-center font-semibold border-l" colSpan={4}>Klanten</th>
                <th className="px-1 py-1 text-center font-semibold border-l" colSpan={2}>Besteding (€)</th>
              </tr>
              <tr className="border-b bg-muted/30 text-[9px]">
                <th className="px-1 py-0.5"></th>
                <th className="px-1 py-0.5 text-center border-l">Gem.</th>
                <th className="px-1 py-0.5 text-center">Kerst</th>
                <th className="px-1 py-0.5 text-center">+/-</th>
                <th className="px-1 py-0.5 text-center">Idx</th>
                <th className="px-1 py-0.5 text-center border-l">Gem.</th>
                <th className="px-1 py-0.5 text-center">Kerst</th>
                <th className="px-1 py-0.5 text-center">+/-</th>
                <th className="px-1 py-0.5 text-center">Idx</th>
                <th className="px-1 py-0.5 text-center border-l">Kerst</th>
                <th className="px-1 py-0.5 text-center">Idx</th>
              </tr>
            </thead>
            <tbody>
              {rijen.map(r => (
                <tr key={r.dag} className="border-b">
                  <td className="px-1 py-0.5 font-medium" title={r.datumLabel}>{r.dag}</td>
                  <td className="px-1 py-0.5 text-center border-l">{fmt(r.basisOmzet)}</td>
                  <td className="px-1 py-0.5 text-center font-semibold">{fmt(r.omzet)}</td>
                  <td className={cn('px-1 py-0.5 text-center', r.omzet >= r.basisOmzet ? 'text-green-700' : 'text-red-600')}>
                    {fmtDiff(r.omzet - r.basisOmzet, false)}
                  </td>
                  <td className={cn('px-1 py-0.5 text-center', indexColor(r.omzet, r.basisOmzet))}>
                    {r.basisOmzet > 0 ? ((r.omzet / r.basisOmzet) * 100).toFixed(1) : '-'}
                  </td>
                  <td className="px-1 py-0.5 text-center border-l">{fmt(r.basisKlanten)}</td>
                  <td className="px-1 py-0.5 text-center font-semibold">{fmt(r.klanten)}</td>
                  <td className={cn('px-1 py-0.5 text-center', r.klanten >= r.basisKlanten ? 'text-green-700' : 'text-red-600')}>
                    {fmtDiff(r.klanten - r.basisKlanten, false)}
                  </td>
                  <td className={cn('px-1 py-0.5 text-center', indexColor(r.klanten, r.basisKlanten))}>
                    {r.basisKlanten > 0 ? ((r.klanten / r.basisKlanten) * 100).toFixed(1) : '-'}
                  </td>
                  <td className="px-1 py-0.5 text-center border-l">{r.klanten > 0 ? r.besteding.toFixed(2) : '-'}</td>
                  <td className={cn('px-1 py-0.5 text-center', indexColor(r.omzet * r.basisKlanten, r.klanten * r.basisOmzet))}>
                    {r.omzet > 0 && r.klanten > 0 && r.basisOmzet > 0 && r.basisKlanten > 0
                      ? ((r.besteding / calcBesteding(r.basisOmzet, r.basisKlanten)) * 100).toFixed(1)
                      : '-'}
                  </td>
                </tr>
              ))}
              <tr className="border-t-2 bg-muted/50 font-bold">
                <td className="px-1 py-1 font-bold">Tot.</td>
                <td className="px-1 py-1 text-center border-l">{fmt(tot.basisOmzet)}</td>
                <td className="px-1 py-1 text-center">{fmt(tot.omzet)}</td>
                <td className={cn('px-1 py-1 text-center', tot.omzet >= tot.basisOmzet ? 'text-green-700' : 'text-red-600')}>
                  {fmtDiff(tot.omzet - tot.basisOmzet, false)}
                </td>
                <td className={cn('px-1 py-1 text-center', indexColor(tot.omzet, tot.basisOmzet))}>
                  {tot.basisOmzet > 0 ? ((tot.omzet / tot.basisOmzet) * 100).toFixed(1) : '-'}
                </td>
                <td className="px-1 py-1 text-center border-l">{fmt(tot.basisKlanten)}</td>
                <td className="px-1 py-1 text-center">{fmt(tot.klanten)}</td>
                <td className={cn('px-1 py-1 text-center', tot.klanten >= tot.basisKlanten ? 'text-green-700' : 'text-red-600')}>
                  {fmtDiff(tot.klanten - tot.basisKlanten, false)}
                </td>
                <td className={cn('px-1 py-1 text-center', indexColor(tot.klanten, tot.basisKlanten))}>
                  {tot.basisKlanten > 0 ? ((tot.klanten / tot.basisKlanten) * 100).toFixed(1) : '-'}
                </td>
                <td className="px-1 py-1 text-center border-l">{tot.klanten > 0 ? calcBesteding(tot.omzet, tot.klanten).toFixed(2) : '-'}</td>
                <td className={cn('px-1 py-1 text-center', indexColor(tot.omzet * tot.basisKlanten, tot.klanten * tot.basisOmzet))}>
                  {tot.omzet > 0 && tot.klanten > 0 && tot.basisOmzet > 0 && tot.basisKlanten > 0
                    ? ((calcBesteding(tot.omzet, tot.klanten) / calcBesteding(tot.basisOmzet, tot.basisKlanten)) * 100).toFixed(1)
                    : '-'}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

function TotaalVergelijking({ jaar, rijen }: {
  jaar: number;
  rijen: { label: string; kerst: number; v50: number; v51: number; decimals?: boolean }[];
}) {
  return (
    <Card>
      <CardHeader className="py-2">
        <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
          <Layers className="h-4 w-4 text-primary" /> Kerstperiode {jaar} vs week 50 en week 51
        </CardTitle>
        <p className="text-[10px] text-muted-foreground">
          Totaal van de kerstperiode versus verwacht op basis van het gemiddelde per dag van elke week apart.
        </p>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-[10px] sm:text-xs" style={{ borderCollapse: 'collapse' }}>
            <thead>
              <tr className="border-b bg-muted/50">
                <th className="px-1 py-1 text-left font-semibold">Metric</th>
                <th className="px-1 py-1 text-center font-semibold border-l">Kerstperiode</th>
                <th className="px-1 py-1 text-center font-semibold border-l">Verwacht W50</th>
                <th className="px-1 py-1 text-center">+/-</th>
                <th className="px-1 py-1 text-center">Idx</th>
                <th className="px-1 py-1 text-center font-semibold border-l">Verwacht W51</th>
                <th className="px-1 py-1 text-center">+/-</th>
                <th className="px-1 py-1 text-center">Idx</th>
              </tr>
            </thead>
            <tbody>
              {rijen.map(r => (
                <tr key={r.label} className="border-b">
                  <td className="px-1 py-0.5 font-medium">{r.label}</td>
                  <td className="px-1 py-0.5 text-center font-semibold border-l">{r.decimals ? r.kerst.toFixed(2) : fmt(r.kerst)}</td>
                  <td className="px-1 py-0.5 text-center border-l">{r.decimals ? r.v50.toFixed(2) : fmt(r.v50)}</td>
                  <td className={cn('px-1 py-0.5 text-center', r.kerst >= r.v50 ? 'text-green-700' : 'text-red-600')}>
                    {r.decimals ? fmtDiff(r.kerst - r.v50, true) : fmtDiff(r.kerst - r.v50, false)}
                  </td>
                  <td className={cn('px-1 py-0.5 text-center', indexColor(r.kerst, r.v50))}>
                    {r.v50 > 0 ? ((r.kerst / r.v50) * 100).toFixed(1) : '-'}
                  </td>
                  <td className="px-1 py-0.5 text-center border-l">{r.decimals ? r.v51.toFixed(2) : fmt(r.v51)}</td>
                  <td className={cn('px-1 py-0.5 text-center', r.kerst >= r.v51 ? 'text-green-700' : 'text-red-600')}>
                    {r.decimals ? fmtDiff(r.kerst - r.v51, true) : fmtDiff(r.kerst - r.v51, false)}
                  </td>
                  <td className={cn('px-1 py-0.5 text-center', indexColor(r.kerst, r.v51))}>
                    {r.v51 > 0 ? ((r.kerst / r.v51) * 100).toFixed(1) : '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

function KpiSummaryCard({ label, icon: Icon, value1, value2, prefix, decimals }: {
  label: string; icon: React.ElementType; value1: number; value2: number; prefix?: string; decimals?: boolean;
}) {
  const idx = value1 === 0 ? 0 : (value2 / value1) * 100;
  const isUp = idx >= 100;
  const TrendIcon = isUp ? TrendingUp : TrendingDown;
  const trendColor = isUp ? 'text-accent' : 'text-destructive';
  const bgClass = isUp ? 'bg-accent/5 border-accent/20' : 'bg-destructive/5 border-destructive/20';
  const display = decimals ? fmtDecLoc(value2) : fmt(value2);
  const displayPrev = decimals ? fmtDecLoc(value1) : fmt(value1);
  const pctChange = idx - 100;
  const pctDisplay = (pctChange >= 0 ? '+' : '') + pctChange.toFixed(1) + '%';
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
          <span className={`text-[10px] font-semibold ${trendColor}`}>{pctDisplay}</span>
        </div>
        <div className="mt-2 space-y-1 border-t pt-2">
          <div className="flex justify-between items-center">
            <span className="text-[10px] text-muted-foreground">Verschil</span>
            <span className={`text-xs font-semibold ${trendColor}`}>{prefix}{diffDisplay}</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-[10px] text-muted-foreground">Verwacht (W50/W51)</span>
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

function fmtDecLoc(v: number) {
  return v === 0 ? '-' : v.toLocaleString('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/* ============================ Verkoop details (bestelhulp) ============================ */

interface DagWaarde {
  aantal: number;
  lift: number; // t.o.v. gemiddelde van dezelfde weekdag in W50+W51
}

interface KerstRij {
  artikelNr: string;
  omschrijving: string;
  inhoud: string;
  isWeighed: boolean;
  dagWaarden: DagWaarde[];
  totaal: number;
  dag50: number;
  dag51: number;
  gemDag: number;
  verwacht: number;
  extra: number;
  idx: number;
  acties: { jaar: number; week: number; type: ActieType }[];
  inKerstperiodiek: boolean;
}

type SortField =
  | 'artikelNr' | 'naam' | 'totaal' | 'dag50' | 'dag51' | 'gemDag' | 'extra' | 'idx'
  | `dag_${number}`;

interface ActieWelGevonden {
  jaar: number;
  week: number;
  type: ActieType;
}

function verzamelKerstRijen(kerstJaar: number, dagen: DagSlot[]): KerstRij[] {
  const weekCache = new Map<string, WeekArticleData | null>();
  const weekOf = (y: number, w: number) => {
    const key = `${y}-${w}`;
    if (!weekCache.has(key)) weekCache.set(key, getArticleWeekData(y, w));
    return weekCache.get(key) ?? null;
  };
  const rowsOf = (wk: WeekArticleData | null) => {
    const m = new Map<string, ArticleRow>();
    wk?.articles.forEach(a => m.set(a.artikelNr, a));
    return m;
  };

  const wk50 = weekOf(kerstJaar, 50);
  const wk51 = weekOf(kerstJaar, 51);
  const map50 = rowsOf(wk50);
  const map51 = rowsOf(wk51);

  const activeDays = (wk: WeekArticleData | null) => {
    if (!wk) return SALE_DAYS.length;
    const n = SALE_DAYS.filter(d => wk.articles.some(a => (a.dagen[d]?.aantal || 0) > 0)).length;
    return n || SALE_DAYS.length;
  };
  const ad50 = activeDays(wk50);
  const ad51 = activeDays(wk51);

  const slotWeekKeys = Array.from(new Set(dagen.map(d => `${d.weekYear}-${d.week}`)));

  // Alle artikelen: kerstweken ∪ W50 ∪ W51
  const nrs = new Set<string>();
  for (const key of slotWeekKeys) {
    const [yy, ww] = key.split('-').map(Number);
    weekOf(yy, ww)?.articles.forEach(a => nrs.add(a.artikelNr));
  }
  map50.forEach((_, nr) => nrs.add(nr));
  map51.forEach((_, nr) => nrs.add(nr));

  const rijen: KerstRij[] = [];
  for (const nr of nrs) {
    const a50 = map50.get(nr);
    const a51 = map51.get(nr);

    let inKerstperiodiek = false;
    const dagWaarden: DagWaarde[] = dagen.map(slot => {
      const wk = weekOf(slot.weekYear, slot.week);
      const art = wk?.articles.find(a => a.artikelNr === nr);
      const val = art?.dagen[slot.dayKey]?.aantal || 0;
      if (val > 0) inKerstperiodiek = true;
      const base = ((a50?.dagen[slot.dayKey]?.aantal || 0) + (a51?.dagen[slot.dayKey]?.aantal || 0)) / 2;
      return { aantal: val, lift: val - base };
    });

    const totaal = dagWaarden.reduce((s, d) => s + d.aantal, 0);
    const w50 = a50?.totaalAantal ?? 0;
    const w51 = a51?.totaalAantal ?? 0;
    const dag50 = w50 / ad50;
    const dag51 = w51 / ad51;
    const gemDag = (dag50 + dag51) / 2;
    const verwacht = gemDag * dagen.length;
    const extra = totaal - verwacht;
    const idx = verwacht > 0 ? (totaal / verwacht) * 100 : (totaal > 0 ? Infinity : 0);

    // Actie-status in de kerstweken (vorig jaar)
    const acties: ActieWelGevonden[] = [];
    const gezien = new Set<string>();
    for (const slot of dagen) {
      const key = `${slot.weekYear}-${slot.week}`;
      if (gezien.has(key)) continue;
      gezien.add(key);
      const type = getArtikelActieType(nr, slot.weekYear, slot.week);
      if (type !== 'none') acties.push({ jaar: slot.weekYear, week: slot.week, type });
    }

    const art = weekCache.get(`${dagen[0]?.weekYear}-${dagen[0]?.week}`)?.articles.find(a => a.artikelNr === nr);
    const anyArt = art || a50 || a51;

    rijen.push({
      artikelNr: nr,
      omschrijving: (art?.omschrijving || a50?.omschrijving || a51?.omschrijving || ''),
      inhoud: (art?.inhoud || a50?.inhoud || a51?.inhoud || ''),
      isWeighed: anyArt?.isWeighed ?? false,
      dagWaarden,
      totaal,
      dag50,
      dag51,
      gemDag,
      verwacht,
      extra,
      idx,
      acties,
      inKerstperiodiek,
    });
  }
  return rijen;
}

/* ============================ Pagina ============================ */

const Kerst = () => {
  const metaFile = useArticleMetaFile();

  const [activeTab, setActiveTab] = useState<string>('cijfers');
  const [kerstJaar, setKerstJaar] = useState<number>(2025);
  const [bgFilter, setBgFilter] = useState<string>('');
  const [tagFilter, setTagFilter] = useState<string>('');
  const [actieFilter, setActieFilter] = useState<'all' | 'only' | 'exclude'>('all');
  const [detailSearch, setDetailSearch] = useState<string>('');
  const [sortField, setSortField] = useState<SortField>('artikelNr');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const dagen = useMemo(() => buildKerstDagen(kerstJaar), [kerstJaar]);
  const aantalKoopdagen = dagen.length;

  /* ---------- Cijfers tab ---------- */
  const w50Kpi = getWeekData(kerstJaar, 50);
  const w51Kpi = getWeekData(kerstJaar, 51);
  const kpiActiveDays = (w: ReturnType<typeof getWeekData>) => {
    if (!w) return DAYS.length;
    const n = DAYS.filter(d => w.days[d].omzet > 0).length;
    return n || DAYS.length;
  };
  const kad50 = kpiActiveDays(w50Kpi);
  const kad51 = kpiActiveDays(w51Kpi);

  const periodeRijen: PeriodeDagRij[] = useMemo(() => {
    return dagen.map(slot => {
      const wk = getWeekData(slot.weekYear, slot.week);
      const omzet = wk?.days[slot.dayKey]?.omzet ?? 0;
      const klanten = wk?.days[slot.dayKey]?.klanten ?? 0;
      const bO = ((w50Kpi?.days[slot.dayKey]?.omzet ?? 0) + (w51Kpi?.days[slot.dayKey]?.omzet ?? 0)) / 2;
      const bK = ((w50Kpi?.days[slot.dayKey]?.klanten ?? 0) + (w51Kpi?.days[slot.dayKey]?.klanten ?? 0)) / 2;
      return {
        dag: slot.label,
        datumLabel: slot.datum.toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' }),
        omzet,
        klanten,
        besteding: calcBesteding(omzet, klanten),
        basisOmzet: bO,
        basisKlanten: bK,
      };
    });
  }, [dagen, w50Kpi, w51Kpi]);

  const periodeTotaal = periodeRijen.reduce(
    (a, r) => ({ omzet: a.omzet + r.omzet, klanten: a.klanten + r.klanten }),
    { omzet: 0, klanten: 0 }
  );
  const weekOmzetTotal = (w: ReturnType<typeof getWeekData>) =>
    w ? ((w.weekOmzet && w.weekOmzet > 0) ? w.weekOmzet : DAYS.reduce((s, d) => s + w.days[d].omzet, 0)) : 0;
  const weekKlantenTotal = (w: ReturnType<typeof getWeekData>) =>
    w ? DAYS.reduce((s, d) => s + w.days[d].klanten, 0) : 0;

  const verwachtOmzet50 = (weekOmzetTotal(w50Kpi) / kad50) * aantalKoopdagen;
  const verwachtOmzet51 = (weekOmzetTotal(w51Kpi) / kad51) * aantalKoopdagen;
  const verwachtKlanten50 = (weekKlantenTotal(w50Kpi) / kad50) * aantalKoopdagen;
  const verwachtKlanten51 = (weekKlantenTotal(w51Kpi) / kad51) * aantalKoopdagen;
  const bestKerst = calcBesteding(periodeTotaal.omzet, periodeTotaal.klanten);

  const totaalRijen = [
    { label: 'Omzet (€)', kerst: periodeTotaal.omzet, v50: verwachtOmzet50, v51: verwachtOmzet51 },
    { label: 'Klanten', kerst: periodeTotaal.klanten, v50: verwachtKlanten50, v51: verwachtKlanten51 },
    { label: 'Besteding (€)', kerst: bestKerst, v50: calcBesteding(verwachtOmzet50, verwachtKlanten50), v51: calcBesteding(verwachtOmzet51, verwachtKlanten51), decimals: true },
  ];

  /* ---------- Bestelhulp tab ---------- */
  const alleRijen = useMemo(() => verzamelKerstRijen(kerstJaar, dagen), [kerstJaar, dagen]);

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
    const naamVan = (r: KerstRij) => metaFile.meta[r.artikelNr]?.naamOverride || r.omschrijving || '';
    list.sort((a, b) => {
      let va: string | number;
      let vb: string | number;
      if (sortField === 'artikelNr') { va = a.artikelNr; vb = b.artikelNr; }
      else if (sortField === 'naam') { va = naamVan(a); vb = naamVan(b); }
      else if (sortField === 'totaal') { va = a.totaal; vb = b.totaal; }
      else if (sortField === 'dag50') { va = a.dag50; vb = b.dag50; }
      else if (sortField === 'dag51') { va = a.dag51; vb = b.dag51; }
      else if (sortField === 'gemDag') { va = a.gemDag; vb = b.gemDag; }
      else if (sortField === 'extra') { va = a.extra; vb = b.extra; }
      else if (sortField === 'idx') { va = a.idx; vb = b.idx; }
      else if (sortField.startsWith('dag_')) {
        const i = parseInt(sortField.split('_')[1], 10);
        va = a.dagWaarden[i]?.aantal ?? 0;
        vb = b.dagWaarden[i]?.aantal ?? 0;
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

  const renderDagCel = (val: number, lift: number, isWeighed: boolean) => {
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
      <div className="flex flex-col items-center justify-center leading-tight">
        <span className="tabular-nums">{formattedVal}</span>
        {liftText && (
          <span className={cn('text-[7.5px] sm:text-[8px] select-none tracking-tighter sm:tracking-tight', liftClass)}>
            {liftText}
          </span>
        )}
      </div>
    );
  };

  const totaalRegel = useMemo(() => {
    const dagSt = dagen.map(() => 0);
    const dagKg = dagen.map(() => 0);
    let totSt = 0, totKg = 0;
    let w50St = 0, w50Kg = 0, w51St = 0, w51Kg = 0;
    for (const r of gesorteerdeRijen) {
      r.dagWaarden.forEach((d, i) => {
        if (r.isWeighed) dagKg[i] += d.aantal;
        else dagSt[i] += d.aantal;
      });
      if (r.isWeighed) { totKg += r.totaal; w50Kg += r.dag50; w51Kg += r.dag51; }
      else { totSt += r.totaal; w50St += r.dag50; w51St += r.dag51; }
    }
    const verwSt50 = w50St * aantalKoopdagen;
    const verwSt51 = w51St * aantalKoopdagen;
    const verwKg50 = w50Kg * aantalKoopdagen;
    const verwKg51 = w51Kg * aantalKoopdagen;
    return { dagSt, dagKg, totSt, totKg, w50St, w50Kg, w51St, w51Kg, verwSt50, verwSt51, verwKg50, verwKg51 };
  }, [gesorteerdeRijen, dagen, aantalKoopdagen]);

  const totIdx = (t: number, v: number) => (v > 0 ? ((t / v) * 100).toFixed(1) : '-');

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

          <div className="flex flex-wrap items-center gap-2">
            {/* Kerstjaar */}
            <Select value={String(kerstJaar)} onValueChange={v => setKerstJaar(Number(v))}>
              <SelectTrigger className="w-32 h-8 text-xs font-bold">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[2025, 2024].map(y => (
                  <SelectItem key={y} value={String(y)}>Kerst {y}</SelectItem>
                ))}
              </SelectContent>
            </Select>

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
        </div>

        {/* ==================== Cijfers ==================== */}
        {activeTab === 'cijfers' && (
          <div className="space-y-6 animate-in fade-in duration-300">
            <div>
              <h2 className="text-sm font-semibold mb-2 flex items-center gap-1.5">
                <TreePine className="h-4 w-4 text-primary" /> Kerstperiode {kerstJaar} samenvatting
              </h2>
              <div className="grid grid-cols-3 gap-2">
                <KpiSummaryCard
                  label="Omzet"
                  icon={ShoppingCart}
                  value1={(verwachtOmzet50 + verwachtOmzet51) / 2}
                  value2={periodeTotaal.omzet}
                  prefix="€"
                />
                <KpiSummaryCard
                  label="Klanten"
                  icon={Users}
                  value1={(verwachtKlanten50 + verwachtKlanten51) / 2}
                  value2={periodeTotaal.klanten}
                />
                <KpiSummaryCard
                  label="Besteding"
                  icon={CreditCard}
                  value1={calcBesteding((verwachtOmzet50 + verwachtOmzet51) / 2, (verwachtKlanten50 + verwachtKlanten51) / 2)}
                  value2={bestKerst}
                  prefix="€"
                  decimals
                />
              </div>
            </div>

            <PeriodeDagTabel rijen={periodeRijen} jaar={kerstJaar} />

            <TotaalVergelijking jaar={kerstJaar} rijen={totaalRijen} />
          </div>
        )}

        {/* ==================== Bestelhulp ==================== */}
        {activeTab === 'bestelhulp' && (
          <div className="space-y-4 animate-in fade-in duration-300">
            {/* Filterbalk */}
            <div className="flex flex-wrap items-center gap-2 bg-muted/30 p-2 rounded-lg">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-muted-foreground whitespace-nowrap">Kerstjaar:</span>
                <Select value={String(kerstJaar)} onValueChange={v => setKerstJaar(Number(v))}>
                  <SelectTrigger className="w-28 h-8 text-xs font-bold">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {[2025, 2024].map(y => (
                      <SelectItem key={y} value={String(y)}>{y}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <ArticleFilterBar
                bestelgroep={bgFilter}
                tag={tagFilter}
                onChange={c => {
                  if (c.bestelgroep !== undefined) setBgFilter(c.bestelgroep);
                  if (c.tag !== undefined) setTagFilter(c.tag);
                }}
              />

              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-muted-foreground whitespace-nowrap">Actie vorig jaar:</span>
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
              het kleine getal onder een dag is het verschil met het gemiddelde van diezelfde weekdag in week 50 + 51.
              Extra = totaal kerstperiode minus het verwachte aantal op basis van het gemiddelde per dag van W50 en W51 (× {aantalKoopdagen} koopdagen).
              Actie-kolom: dit artikel zat vorig jaar in de kerstweken in de actie; de extra verkoop is dan (deels) door de actie veroorzaakt.
            </p>

            {/* Artikeltabel */}
            <Card className="border shadow-none overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse">
                  <thead>
                    <tr className="bg-muted/50 border-b text-[9px] sm:text-[11px]">
                      <th
                        className="px-1 py-1 text-left font-bold cursor-pointer select-none hover:bg-muted w-14 sm:w-16"
                        onClick={() => toggleSort('artikelNr')}
                      >
                        <span className="flex items-center gap-0.5">Art.nr <SortIcon field="artikelNr" /></span>
                      </th>
                      <th
                        className="px-1 py-1 text-left font-bold cursor-pointer select-none hover:bg-muted min-w-[100px] sm:min-w-[140px]"
                        onClick={() => toggleSort('naam')}
                      >
                        <span className="flex items-center gap-0.5">Artikelnaam <SortIcon field="naam" /></span>
                      </th>
                      {dagen.map((slot, i) => (
                        <th
                          key={slot.label}
                          className={cn(
                            'px-0.5 py-1 text-center font-bold cursor-pointer select-none hover:bg-muted w-9 sm:w-12 border-l',
                            slot.soort === 'na' && 'bg-muted/20'
                          )}
                          onClick={() => toggleSort(`dag_${i}` as SortField)}
                          title={slot.datum.toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' })}
                        >
                          <span className="flex items-center justify-center gap-0.5">
                            {slot.label} <SortIcon field={`dag_${i}` as SortField} />
                          </span>
                        </th>
                      ))}
                      <th className="px-0.5 py-1 text-center font-bold w-10 sm:w-12 border-l bg-sky-50/60 text-sky-700" title={KERST_GESLOTEN_TEKST}>
                        <span className="inline-flex items-center gap-0.5">
                          <Snowflake className="h-3 w-3" /> Kerst
                        </span>
                      </th>
                      <th
                        className="px-1 py-1 text-center font-black cursor-pointer select-none hover:bg-muted w-10 sm:w-14 border-l bg-muted/20"
                        onClick={() => toggleSort('totaal')}
                      >
                        <span className="flex items-center justify-center gap-0.5">Totaal <SortIcon field="totaal" /></span>
                      </th>
                      <th
                        className="px-1 py-1 text-center font-bold cursor-pointer select-none hover:bg-muted w-11 sm:w-12 border-l"
                        onClick={() => toggleSort('dag50')}
                        title="Gemiddelde verkoop per dag in week 50"
                      >
                        <span className="flex items-center justify-center gap-0.5">W50 <SortIcon field="dag50" /></span>
                      </th>
                      <th
                        className="px-1 py-1 text-center font-bold cursor-pointer select-none hover:bg-muted w-11 sm:w-12 border-l"
                        onClick={() => toggleSort('dag51')}
                        title="Gemiddelde verkoop per dag in week 51"
                      >
                        <span className="flex items-center justify-center gap-0.5">W51 <SortIcon field="dag51" /></span>
                      </th>
                      <th
                        className="px-1 py-1 text-center font-bold cursor-pointer select-none hover:bg-muted w-11 sm:w-12 border-l"
                        onClick={() => toggleSort('gemDag')}
                        title="Gemiddelde per dag van W50 en W51 samen"
                      >
                        <span className="flex items-center justify-center gap-0.5">Gem. <SortIcon field="gemDag" /></span>
                      </th>
                      <th
                        className="px-1 py-1 text-right font-bold cursor-pointer select-none hover:bg-muted w-11 sm:w-14 border-l"
                        onClick={() => toggleSort('extra')}
                        title="Extra verkoop in stuks/kg t.o.v. verwacht"
                      >
                        <span className="flex items-center justify-end gap-0.5">Extra <SortIcon field="extra" /></span>
                      </th>
                      <th
                        className="px-1 py-1 text-right font-bold cursor-pointer select-none hover:bg-muted w-11 sm:w-14 border-l"
                        onClick={() => toggleSort('idx')}
                        title="Index: kerstperiode / verwacht x 100"
                      >
                        <span className="flex items-center justify-end gap-0.5">Idx <SortIcon field="idx" /></span>
                      </th>
                      <th className="px-1 py-1 text-center font-bold w-10 border-l" title="Actie vorig jaar in de kerstweken">
                        <Megaphone className="h-3 w-3 mx-auto opacity-60" />
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {gesorteerdeRijen.map(row => {
                      const finalName = metaFile.meta[row.artikelNr]?.naamOverride || row.omschrijving;
                      const isUp = row.extra > 0;
                      const idxIsUp = row.idx >= 100;

                      return (
                        <tr
                          key={row.artikelNr}
                          className={cn(
                            'border-b hover:bg-muted/30 transition-colors text-[8px] sm:text-[11px]',
                            !row.inKerstperiodiek && 'opacity-60'
                          )}
                        >
                          <td className="px-1 py-1 text-muted-foreground whitespace-nowrap align-middle">
                            {row.artikelNr}
                          </td>
                          <td className="px-1 py-1 font-medium align-middle">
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
                          {row.dagWaarden.map((d, i) => (
                            <td key={i} className={cn('px-0.5 py-1 text-center border-l align-middle', dagen[i]?.soort === 'na' && 'bg-muted/10')}>
                              {renderDagCel(d.aantal, d.lift, row.isWeighed)}
                            </td>
                          ))}
                          <td className="px-0.5 py-1 text-center border-l bg-muted/20 align-middle" title={KERST_GESLOTEN_TEKST}>
                            <Snowflake className="h-3 w-3 mx-auto text-sky-300/70" />
                          </td>
                          <td className="px-1 py-1 text-center border-l bg-muted/10 align-middle font-bold">
                            {fmtVal(row.totaal, row.isWeighed)}
                          </td>
                          <td className={cn('px-1 py-1 text-center border-l align-middle tabular-nums', row.isWeighed ? 'text-[8px]' : '')}>
                            {fmtVal(row.dag50, row.isWeighed)}
                          </td>
                          <td className={cn('px-1 py-1 text-center border-l align-middle tabular-nums', row.isWeighed ? 'text-[8px]' : '')}>
                            {fmtVal(row.dag51, row.isWeighed)}
                          </td>
                          <td className="px-1 py-1 text-center border-l align-middle tabular-nums">
                            {fmtVal(row.gemDag, row.isWeighed)}
                          </td>
                          <td className={cn(
                            'px-1 py-1 text-right font-bold tabular-nums border-l align-middle',
                            isUp ? 'text-green-600' : row.extra < 0 ? 'text-red-600' : 'text-muted-foreground'
                          )}>
                            {row.extra === 0 ? '-' : fmtDiff(row.extra, row.isWeighed)}
                          </td>
                          <td className={cn(
                            'px-1 py-1 text-right font-bold tabular-nums border-l align-middle',
                            !isFinite(row.idx)
                              ? 'text-primary'
                              : row.idx > 100
                                ? 'text-green-600'
                                : row.idx > 0
                                  ? 'text-red-600'
                                  : 'text-muted-foreground'
                          )}>
                            {!isFinite(row.idx) ? '∞' : row.idx > 0 ? `${row.idx.toFixed(1)}%` : '-'}
                          </td>
                          <td className="px-1 py-1 text-center border-l align-middle">
                            {row.acties.length > 0 ? (
                              <span
                                title={row.acties.map(a => `W${a.week} (${a.jaar}): ${actieLabel[a.type]}`).join(', ')}
                                className="inline-flex"
                              >
                                <Megaphone className={cn('h-3 w-3', actieIconColor[row.acties[0].type])} />
                              </span>
                            ) : null}
                          </td>
                        </tr>
                      );
                    })}

                    {gesorteerdeRijen.length === 0 && (
                      <tr>
                        <td colSpan={dagen.length + 10} className="text-center py-8 text-muted-foreground">
                          Geen verkoopgegevens beschikbaar of gevonden voor dit filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                  {gesorteerdeRijen.length > 0 && (
                    <tfoot>
                      <tr className="border-t-2 bg-muted/50 font-bold text-[9px] sm:text-[10px]">
                        <td className="px-1 py-1" colSpan={2}>Totaal (st / kg)</td>
                        {totaalRegel.dagSt.map((t, i) => (
                          <td key={i} className={cn('px-0.5 py-1 text-center border-l tabular-nums leading-tight', dagen[i]?.soort === 'na' && 'bg-muted/20')}>
                            <div>{t > 0 ? Math.round(t).toLocaleString('nl-NL') : '-'}</div>
                            <div className="text-primary text-[9px]">{totaalRegel.dagKg[i] > 0 ? totaalRegel.dagKg[i].toFixed(0) : ''}</div>
                          </td>
                        ))}
                        <td className="px-0.5 py-1 text-center border-l bg-muted/20">
                          <Snowflake className="h-3 w-3 mx-auto text-sky-300/70" />
                        </td>
                        <td className="px-1 py-1 text-center border-l bg-muted/10 tabular-nums leading-tight">
                          <div className="text-[10px]">{Math.round(totaalRegel.totSt).toLocaleString('nl-NL')}</div>
                          <div className="text-primary text-[9px]">{totaalRegel.totKg.toFixed(0)}</div>
                        </td>
                        <td className="px-1 py-1 text-center border-l tabular-nums leading-tight text-muted-foreground">
                          <div className="text-[10px]">{Math.round(totaalRegel.w50St).toLocaleString('nl-NL')}</div>
                          <div className="text-[9px]">{totaalRegel.w50Kg.toFixed(0)}</div>
                        </td>
                        <td className="px-1 py-1 text-center border-l tabular-nums leading-tight text-muted-foreground">
                          <div className="text-[10px]">{Math.round(totaalRegel.w51St).toLocaleString('nl-NL')}</div>
                          <div className="text-[9px]">{totaalRegel.w51Kg.toFixed(0)}</div>
                        </td>
                        <td className="px-1 py-1 text-center border-l tabular-nums leading-tight text-muted-foreground">
                          <div className="text-[10px]">
                            {totaalRegel.w50St + totaalRegel.w51St > 0
                              ? Math.round((totaalRegel.w50St + totaalRegel.w51St) / 2).toLocaleString('nl-NL')
                              : '-'}
                          </div>
                          <div className="text-[9px]">
                            {totaalRegel.w50Kg + totaalRegel.w51Kg > 0
                              ? ((totaalRegel.w50Kg + totaalRegel.w51Kg) / 2).toFixed(0)
                              : ''}
                          </div>
                        </td>
                        <td className="px-1 py-1 text-right border-l tabular-nums leading-tight">
                          <div className={cn(
                            totaalRegel.totSt - totaalRegel.verwSt50 >= 0 ? 'text-green-700' : 'text-red-600',
                            'text-[10px]'
                          )}>
                            {fmtDiff(totaalRegel.totSt - totaalRegel.verwSt50, false)}
                          </div>
                          <div className={cn(
                            totaalRegel.totKg - totaalRegel.verwKg50 >= 0 ? 'text-green-700' : 'text-red-600',
                            'text-[9px]'
                          )}>
                            {fmtDiff(totaalRegel.totKg - totaalRegel.verwKg50, true)}
                          </div>
                        </td>
                        <td className={cn('px-1 py-1 text-right tabular-nums border-l', indexColor(totaalRegel.totSt, totaalRegel.verwSt50))}>
                          {totIdx(totaalRegel.totSt, totaalRegel.verwSt50)}
                        </td>
                        <td />
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </Card>
          </div>
        )}
      </main>
    </div>
  );
};

export default Kerst;
