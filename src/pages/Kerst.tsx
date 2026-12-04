import React, { useMemo, useState } from 'react';
import { Header } from '@/components/Header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { DAYS, DAY_LABELS, calcBesteding } from '@/lib/kpi-types';
import { getWeekData } from '@/lib/kpi-storage';
import { getArticleWeekData } from '@/lib/article-storage';
import { useArticleMetaFile, matchesArticleFilter } from '@/lib/use-article-meta';
import { ArticleFilterBar } from '@/components/ArticleFilterBar';
import { getArtikelActieType } from '@/lib/article-utils';
import { SALE_DAYS } from '@/lib/article-types';
import type { ActieType, ArticleRow, WeekArticleData } from '@/lib/article-types';
import {
  TreePine, TrendingUp, TrendingDown, Users, ShoppingCart, CreditCard, Layers, ShoppingBasket,
  Search, ArrowUpDown, ArrowUp, ArrowDown, X, Megaphone,
} from 'lucide-react';
import { cn } from '@/lib/utils';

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
  liftWeek: number;  // referentieweek voor het dagverschil
}

// De koopdagen vlak voor kerst (zondag gesloten; gesloten kerstdagen geen kolom):
// 2025: za 20 dec (week 51) + ma 22, di 23, wo 24 (week 52). Do 25 + vr 26 gesloten.
// 2026: ma 21 t/m do 24 (week 52). Vr 25 + za 26 gesloten.
const DAGEN_2025: DagKolom[] = [
  { day: 'zaterdag', label: 'Za 20', jaar: 2025, week: 51, liftWeek: 50 },
  { day: 'maandag', label: 'Ma 22', jaar: 2025, week: 52, liftWeek: 51 },
  { day: 'dinsdag', label: 'Di 23', jaar: 2025, week: 52, liftWeek: 51 },
  { day: 'woensdag', label: 'Wo 24', jaar: 2025, week: 52, liftWeek: 51 },
];
const DAGEN_2026: DagKolom[] = [
  { day: 'maandag', label: 'Ma 21', jaar: 2026, week: 52, liftWeek: 51 },
  { day: 'dinsdag', label: 'Di 22', jaar: 2026, week: 52, liftWeek: 51 },
  { day: 'woensdag', label: 'Wo 23', jaar: 2026, week: 52, liftWeek: 51 },
  { day: 'donderdag', label: 'Do 24', jaar: 2026, week: 52, liftWeek: 51 },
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
  lift2025: number[];
  lift2026: number[];
  totaal25: number;
  totaal26: number;
  gem51_25: number;
  gem51_26: number;
  extra25: number;
  idx25: number;
  extra26: number;
  idx26: number;
  acties: { jaar: number; week: number; type: ActieType }[];
}

type SortField =
  | 'artikelNr' | 'naam' | 'totaal25' | 'totaal26'
  | 'gem51_25' | 'gem51_26'
  | 'extra25' | 'idx25' | 'extra26' | 'idx26'
  | `d25_${number}` | `d26_${number}`;

function activeDaysCount(wk: WeekArticleData | null): number {
  if (!wk) return SALE_DAYS.length;
  const n = SALE_DAYS.filter(d => wk.articles.some(a => (a.dagen[d]?.aantal || 0) > 0)).length;
  return n || SALE_DAYS.length;
}

function verzamelKerstRijen(): KerstRij[] {
  const wk25 = getArticleWeekData(KERST_2025.jaar, KERST_2025.week);
  const wk26 = getArticleWeekData(KERST_2026.jaar, KERST_2026.week);
  const v25 = getArticleWeekData(VOOR_2025.jaar, VOOR_2025.week);
  const v26 = getArticleWeekData(VOOR_2026.jaar, VOOR_2026.week);
  const z25 = getArticleWeekData(2025, 50); // zaterdagreferentie voor Za 20 dec

  const mapOf = (wk: WeekArticleData | null) => {
    const m = new Map<string, ArticleRow>();
    wk?.articles.forEach(a => m.set(a.artikelNr, a));
    return m;
  };
  const m25 = mapOf(wk25);
  const m26 = mapOf(wk26);
  const mv25 = mapOf(v25);
  const mv26 = mapOf(v26);
  const mz25 = mapOf(z25);

  const koopV25 = activeDaysCount(v25);
  const koopV26 = activeDaysCount(v26);

  const nrs = new Set<string>();
  [m25, m26, mv25, mv26, mz25].forEach(m => m.forEach((_, nr) => nrs.add(nr)));

  const rijen: KerstRij[] = [];
  for (const nr of nrs) {
    const a25 = m25.get(nr);
    const a26 = m26.get(nr);
    const av25 = mv25.get(nr);
    const av26 = mv26.get(nr);
    const az25 = mz25.get(nr);
    const anyArt = a25 || a26 || av25 || av26 || az25;

    const dag2025 = DAGEN_2025.map(d => {
      const src = d.week === VOOR_2025.week ? av25 : a25;
      return src?.dagen[d.day]?.aantal || 0;
    });
    const lift2025 = DAGEN_2025.map((d, i) => {
      const ref = d.liftWeek === 50 ? az25 : av25;
      return dag2025[i] - (ref?.dagen[d.day]?.aantal || 0);
    });
    const dag2026 = DAGEN_2026.map(d => a26?.dagen[d.day]?.aantal || 0);
    const lift2026 = DAGEN_2026.map((d, i) => dag2026[i] - (av26?.dagen[d.day]?.aantal || 0));

    const totaal25 = dag2025.reduce((s, v) => s + v, 0);
    const totaal26 = dag2026.reduce((s, v) => s + v, 0);
    const gem51_25 = (av25?.totaalAantal ?? 0) / koopV25;
    const gem51_26 = (av26?.totaalAantal ?? 0) / koopV26;

    const verwacht25 = gem51_25 * DAGEN_2025.length;
    const verwacht26 = gem51_26 * DAGEN_2026.length;
    const extra25 = totaal25 - verwacht25;
    const extra26 = totaal26 - verwacht26;
    const idx25 = verwacht25 > 0 ? (totaal25 / verwacht25) * 100 : (totaal25 > 0 ? Infinity : 0);
    const idx26 = verwacht26 > 0 ? (totaal26 / verwacht26) * 100 : (totaal26 > 0 ? Infinity : 0);

    const acties: { jaar: number; week: number; type: ActieType }[] = [];
    const weekPairs: { jaar: number; week: number }[] = [
      { jaar: VOOR_2025.jaar, week: VOOR_2025.week },
      { jaar: KERST_2025.jaar, week: KERST_2025.week },
      { jaar: VOOR_2026.jaar, week: VOOR_2026.week },
      { jaar: KERST_2026.jaar, week: KERST_2026.week },
    ];
    for (const wp of weekPairs) {
      const type = getArtikelActieType(nr, wp.jaar, wp.week);
      if (type !== 'none') acties.push({ ...wp, type });
    }

    rijen.push({
      artikelNr: nr,
      omschrijving: (a25?.omschrijving || a26?.omschrijving || av25?.omschrijving || av26?.omschrijving || ''),
      inhoud: (a25?.inhoud || a26?.inhoud || av25?.inhoud || av26?.inhoud || ''),
      isWeighed: anyArt?.isWeighed ?? false,
      dag2025, dag2026, lift2025, lift2026,
      totaal25, totaal26, gem51_25, gem51_26,
      extra25, idx25, extra26, idx26,
      acties,
    });
  }
  return rijen;
}

/* ============================ Pagina ============================ */

const Kerst = () => {
  const metaFile = useArticleMetaFile();

  const [activeTab, setActiveTab] = useState<string>('cijfers');
  const [bgFilter, setBgFilter] = useState<string>('');
  const [tagFilter, setTagFilter] = useState<string>('');
  const [actieFilter, setActieFilter] = useState<'all' | 'only' | 'exclude'>('all');
  const [detailSearch, setDetailSearch] = useState<string>('');
  const [sortField, setSortField] = useState<SortField>('artikelNr');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  /* ---------- Cijfers tab (zoals Pinksteren) ---------- */
  const kerstRows = buildRows(KERST_2025.jaar, KERST_2025.week, KERST_2026.jaar, KERST_2026.week);
  const pre2026Rows = buildRows(VOOR_2026.jaar, VOOR_2026.week, KERST_2026.jaar, KERST_2026.week);
  const pre2025Rows = buildRows(VOOR_2025.jaar, VOOR_2025.week, KERST_2025.jaar, KERST_2025.week);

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

  /* ---------- Bestelhulp tab ---------- */
  const alleRijen = useMemo(() => verzamelKerstRijen(), []);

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
  }, [bgFilter, tagFilter, actieFilter, detailSearch, metaFile]);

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
      else if (sortField === 'gem51_25') { va = a.gem51_25; vb = b.gem51_25; }
      else if (sortField === 'gem51_26') { va = a.gem51_26; vb = b.gem51_26; }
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
    const dag25St = DAGEN_2025.map(() => 0);
    const dag25Kg = DAGEN_2025.map(() => 0);
    const dag26St = DAGEN_2026.map(() => 0);
    const dag26Kg = DAGEN_2026.map(() => 0);
    let tot25St = 0, tot25Kg = 0, tot26St = 0, tot26Kg = 0;
    let v25St = 0, v25Kg = 0, v26St = 0, v26Kg = 0;
    for (const r of gesorteerdeRijen) {
      r.dag2025.forEach((v, i) => {
        if (r.isWeighed) dag25Kg[i] += v; else dag25St[i] += v;
      });
      r.dag2026.forEach((v, i) => {
        if (r.isWeighed) dag26Kg[i] += v; else dag26St[i] += v;
      });
      if (r.isWeighed) { tot25Kg += r.totaal25; tot26Kg += r.totaal26; v25Kg += r.gem51_25; v26Kg += r.gem51_26; }
      else { tot25St += r.totaal25; tot26St += r.totaal26; v25St += r.gem51_25; v26St += r.gem51_26; }
    }
    const verw25St = v25St * DAGEN_2025.length; // 4 koopdagen vóór kerst 2025
    const verw25Kg = v25Kg * 4;
    const verw26St = v26St * DAGEN_2026.length; // 4 koopdagen vóór kerst 2026
    const verw26Kg = v26Kg * 4;
    return { dag25St, dag25Kg, dag26St, dag26Kg, tot25St, tot25Kg, tot26St, tot26Kg, v25St, v25Kg, v26St, v26Kg, verw25St, verw25Kg, verw26St, verw26Kg };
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
              het kleine getal onder een dag is het verschil met dezelfde dag in de week ervoor (voor Za 20 dec: dezelfde dag in week 50).
              Totaal = som van de 4 dagen voor kerst. Extra = totaal minus het verwachte aantal op basis van het gemiddelde per dag van de week ervoor (× 4 dagen).
              Actie-kolom: het artikel zat in week 51 of 52 in de actie; de extra verkoop is dan (deels) door de actie veroorzaakt.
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
                      <th colSpan={2} className="px-1 py-1 text-center font-bold border-l" title="Extra (stuks/kg) en index t.o.v. week ervoor">
                        Extra & Idx 2026
                      </th>
                      <th colSpan={2} className="px-1 py-1 text-center font-bold border-l" title="Gemiddelde verkoop per dag in de week ervoor">
                        Week ervoor/dag
                      </th>
                      <th rowSpan={2} className="px-1 py-1 text-center font-bold w-10 border-l" title="Actie in week 51 of 52">
                        <Megaphone className="h-3 w-3 mx-auto opacity-60" />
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
                      <th className="px-0.5 py-0.5 text-center font-bold border-l cursor-pointer select-none hover:bg-muted w-11"
                        onClick={() => toggleSort('gem51_25')}
                        title="Gem. per dag W51 2025">
                        W51/25
                      </th>
                      <th className="px-0.5 py-0.5 text-center font-bold border-l cursor-pointer select-none hover:bg-muted w-11"
                        onClick={() => toggleSort('gem51_26')}
                        title="Gem. per dag W51 2026">
                        W51/26
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {gesorteerdeRijen.map(row => {
                      const finalName = metaFile.meta[row.artikelNr]?.naamOverride || row.omschrijving;

                      return (
                        <tr
                          key={row.artikelNr}
                          className="border-b hover:bg-muted/30 transition-colors text-[8px] sm:text-[11px]"
                        >
                          <td className="px-1 py-1 text-muted-foreground whitespace-nowrap align-middle border-r">
                            {row.artikelNr}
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
                          {row.dag2025.map((v, i) => (
                            <td key={`d25-${i}`} className={cn('px-0.5 py-1 text-center border-l align-middle')}>
                              {renderDagCel(v, row.lift2025[i], row.isWeighed)}
                            </td>
                          ))}
                          <td className="px-0.5 py-1 text-center border-l align-middle font-bold tabular-nums bg-sky-50/40">
                            {fmtVal(row.totaal25, row.isWeighed)}
                          </td>
                          <td className={cn(
                            'px-0.5 py-1 text-center tabular-nums align-middle',
                            row.extra25 > 0 ? 'text-green-600' : row.extra25 < 0 ? 'text-red-600' : 'text-muted-foreground'
                          )}>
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
                            {!isFinite(row.idx25) ? '∞' : row.idx25 > 0 ? `${row.idx25.toFixed(1)}%` : '-'}
                          </td>
                          {row.dag2026.map((v, i) => (
                            <td key={`d26-${i}`} className={cn('px-0.5 py-1 text-center border-l align-middle bg-emerald-50/20')}>
                              {renderDagCel(v, row.lift2026[i], row.isWeighed)}
                            </td>
                          ))}
                          <td className="px-0.5 py-1 text-center border-l align-middle font-bold tabular-nums bg-emerald-50/40">
                            {fmtVal(row.totaal26, row.isWeighed)}
                          </td>
                          <td className={cn(
                            'px-0.5 py-1 text-center tabular-nums align-middle',
                            row.extra26 > 0 ? 'text-green-600' : row.extra26 < 0 ? 'text-red-600' : 'text-muted-foreground'
                          )}>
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
                            {!isFinite(row.idx26) ? '∞' : row.idx26 > 0 ? `${row.idx26.toFixed(1)}%` : '-'}
                          </td>
                          <td className="px-0.5 py-1 text-center border-l align-middle tabular-nums text-muted-foreground">
                            {fmtVal(row.gem51_25, row.isWeighed)}
                          </td>
                          <td className="px-0.5 py-1 text-center border-l align-middle tabular-nums text-muted-foreground">
                            {fmtVal(row.gem51_26, row.isWeighed)}
                          </td>
                          <td className="px-0.5 py-1 text-center border-l align-middle">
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
                        <td colSpan={19} className="text-center py-8 text-muted-foreground">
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
                          'px-0.5 py-1 text-center tabular-nums leading-tight',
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
                          'px-0.5 py-1 text-center tabular-nums leading-tight',
                          totaalRegel.tot26St - totaalRegel.verw26St >= 0 ? 'text-green-700' : 'text-red-600'
                        )}>
                          {fmtDiff(totaalRegel.tot26St - totaalRegel.verw26St, false)}
                        </td>
                        <td className={cn('px-0.5 py-1 text-center tabular-nums', indexColor(totaalRegel.tot26St, totaalRegel.verw26St))}>
                          {index(totaalRegel.tot26St, totaalRegel.verw26St)}
                        </td>
                        <td className="px-0.5 py-1 text-center border-l tabular-nums leading-tight text-muted-foreground">
                          <div>{Math.round(totaalRegel.v25St).toLocaleString('nl-NL')}</div>
                          <div className="text-[9px]">{totaalRegel.v25Kg > 0 ? totaalRegel.v25Kg.toFixed(0) : ''}</div>
                        </td>
                        <td className="px-0.5 py-1 text-center border-l tabular-nums leading-tight text-muted-foreground">
                          <div>{Math.round(totaalRegel.v26St).toLocaleString('nl-NL')}</div>
                          <div className="text-[9px]">{totaalRegel.v26Kg > 0 ? totaalRegel.v26Kg.toFixed(0) : ''}</div>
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
