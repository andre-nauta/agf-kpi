import React, { useState, useMemo } from 'react';
import { AppMenu } from '@/components/AppMenu';
import { NavBar } from '@/components/NavBar';
import { LogoBanner } from '@/components/LogoBanner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DAYS, calcBesteding } from '@/lib/kpi-types';
import { getWeekData } from '@/lib/kpi-storage';
import { getArticleWeekData } from '@/lib/article-storage';
import { useArticleMetaFile } from '@/lib/use-article-meta';
import { BESTELGROEPEN } from '@/lib/article-meta-types';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Egg, TrendingUp, TrendingDown, Users, ShoppingCart, CreditCard, Layers, ShoppingBasket, Search, ArrowUpDown, ArrowUp, ArrowDown, X } from 'lucide-react';
import { cn } from '@/lib/utils';

const DAY_SHORT: Record<string, string> = {
  maandag: 'Ma', dinsdag: 'Di', woensdag: 'Wo',
  donderdag: 'Do', vrijdag: 'Vr', zaterdag: 'Za',
};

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

function fmt(v: number) {
  return v === 0 ? '-' : v.toLocaleString('nl-NL', { maximumFractionDigits: 0 });
}

function fmtDec(v: number) {
  return v === 0 ? '-' : v.toLocaleString('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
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
          <Egg className="h-4 w-4 text-primary" />{title}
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
                  <td className="px-1 py-0.5 text-center font-mono border-l">{fmt(r.omzet1)}</td>
                  <td className="px-1 py-0.5 text-center font-mono">{fmt(r.omzet2)}</td>
                  <td className="px-1 py-0.5 text-center font-mono">{diff(r.omzet2, r.omzet1)}</td>
                  <td className={`px-1 py-0.5 text-center font-mono ${indexColor(r.omzet2, r.omzet1)}`}>{index(r.omzet2, r.omzet1)}</td>
                  <td className="px-1 py-0.5 text-center font-mono border-l">{fmt(r.klanten1)}</td>
                  <td className="px-1 py-0.5 text-center font-mono">{fmt(r.klanten2)}</td>
                  <td className="px-1 py-0.5 text-center font-mono">{diff(r.klanten2, r.klanten1)}</td>
                  <td className={`px-1 py-0.5 text-center font-mono ${indexColor(r.klanten2, r.klanten1)}`}>{index(r.klanten2, r.klanten1)}</td>
                  <td className="px-1 py-0.5 text-center font-mono border-l">{fmtDec(r.besteding1)}</td>
                  <td className="px-1 py-0.5 text-center font-mono">{fmtDec(r.besteding2)}</td>
                  <td className="px-1 py-0.5 text-center font-mono">{diffDec(r.besteding2, r.besteding1)}</td>
                  <td className={`px-1 py-0.5 text-center font-mono ${indexColor(r.besteding2, r.besteding1)}`}>{index(r.besteding2, r.besteding1)}</td>
                </tr>
              ))}
              <tr className="border-t-2 bg-muted/50 font-bold">
                <td className="px-1 py-1 font-bold">Tot.</td>
                <td className="px-1 py-1 text-center font-mono border-l">{fmt(totals.omzet1)}</td>
                <td className="px-1 py-1 text-center font-mono">{fmt(totals.omzet2)}</td>
                <td className="px-1 py-1 text-center font-mono">{diff(totals.omzet2, totals.omzet1)}</td>
                <td className={`px-1 py-1 text-center font-mono ${indexColor(totals.omzet2, totals.omzet1)}`}>{index(totals.omzet2, totals.omzet1)}</td>
                <td className="px-1 py-1 text-center font-mono border-l">{fmt(totals.klanten1)}</td>
                <td className="px-1 py-1 text-center font-mono">{fmt(totals.klanten2)}</td>
                <td className="px-1 py-1 text-center font-mono">{diff(totals.klanten2, totals.klanten1)}</td>
                <td className={`px-1 py-1 text-center font-mono ${indexColor(totals.klanten2, totals.klanten1)}`}>{index(totals.klanten2, totals.klanten1)}</td>
                <td className="px-1 py-1 text-center font-mono border-l">{fmtDec(totBest1)}</td>
                <td className="px-1 py-1 text-center font-mono">{fmtDec(totBest2)}</td>
                <td className="px-1 py-1 text-center font-mono">{diffDec(totBest2, totBest1)}</td>
                <td className={`px-1 py-1 text-center font-mono ${indexColor(totBest2, totBest1)}`}>{index(totBest2, totBest1)}</td>
              </tr>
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
  const display = decimals ? fmtDec(value2) : fmt(value2);
  const displayPrev = decimals ? fmtDec(value1) : fmt(value1);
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
            <span className="text-[10px] text-muted-foreground">VJ</span>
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

const Pasen = () => {
  const metaFile = useArticleMetaFile();

  // Tab control states
  const [activeTab, setActiveTab] = useState<string>('cijfers');

  // Easter year selector state for details tab
  const [selectedYear, setSelectedYear] = useState<number>(2026);
  const [bgFilter, setBgFilter] = useState<string>('');
  const [detailSearch, setDetailSearch] = useState<string>('');
  
  // Sorting states: Default to ascending on article number
  const [sortField, setSortField] = useState<string>('artikelNr');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  // Easter week mapping: 2026 -> Week 14, 2025 -> Week 16
  const selectedEasterWeek = useMemo(() => {
    return selectedYear === 2026 ? 14 : 16;
  }, [selectedYear]);

  // Pasen vergelijkingen
  const easterRows = buildRows(2025, 16, 2026, 14);
  const pre2026Rows = buildRows(2026, 2026 === 2026 ? 13 : 15, 2026, 14);
  const pre2025Rows = buildRows(2025, 15, 2025, 16);

  const activeDays = easterRows.filter(r => r.omzet2 > 0 || r.klanten2 > 0);
  const easterTotals = activeDays.reduce(
    (acc, r) => ({
      omzet1: acc.omzet1 + r.omzet1, omzet2: acc.omzet2 + r.omzet2,
      klanten1: acc.klanten1 + r.klanten1, klanten2: acc.klanten2 + r.klanten2,
    }),
    { omzet1: 0, omzet2: 0, klanten1: 0, klanten2: 0 }
  );
  const besteding1 = calcBesteding(easterTotals.omzet1, easterTotals.klanten1);
  const besteding2 = calcBesteding(easterTotals.omzet2, easterTotals.klanten2);

  // Fetch verkoop details data dynamically for the chosen Easter year
  const detailRows = useMemo(() => {
    const currentWeekData = getArticleWeekData(selectedYear, selectedEasterWeek);
    const previousWeekData = getArticleWeekData(selectedYear, selectedEasterWeek - 1);

    if (!currentWeekData) return [];

    const prevMap = new Map<string, any>();
    if (previousWeekData) {
      previousWeekData.articles.forEach(art => {
        prevMap.set(art.artikelNr, art);
      });
    }

    return currentWeekData.articles.map(art => {
      const prevArt = prevMap.get(art.artikelNr);
      
      const ma = art.dagen['maandag']?.aantal || 0;
      const di = art.dagen['dinsdag']?.aantal || 0;
      const wo = art.dagen['woensdag']?.aantal || 0;
      const doVal = art.dagen['donderdag']?.aantal || 0;
      const vr = art.dagen['vrijdag']?.aantal || 0;
      const za = art.dagen['zaterdag']?.aantal || 0;
      
      const totaal = art.totaalAantal; // Total calculated over the entire week

      // Previous week day values
      const maPrev = prevArt?.dagen['maandag']?.aantal || 0;
      const diPrev = prevArt?.dagen['dinsdag']?.aantal || 0;
      const woPrev = prevArt?.dagen['woensdag']?.aantal || 0;
      const doPrev = prevArt?.dagen['donderdag']?.aantal || 0;
      const vrPrev = prevArt?.dagen['vrijdag']?.aantal || 0;
      const zaPrev = prevArt?.dagen['zaterdag']?.aantal || 0;

      // Daily differences (lift)
      const maLift = ma - maPrev;
      const diLift = di - diPrev;
      const woLift = wo - woPrev;
      const doLift = doVal - doPrev;
      const vrLift = vr - vrPrev;
      const zaLift = za - zaPrev;

      // Lift and Index calculated over the entire week
      const lift = art.totaalAantal - (prevArt?.totaalAantal || 0);
      const indexVal = prevArt && prevArt.totaalAantal > 0 
        ? (art.totaalAantal / prevArt.totaalAantal) * 100 
        : (art.totaalAantal > 0 ? 100 : 0);

      return {
        artikelNr: art.artikelNr,
        omschrijving: art.omschrijving,
        inhoud: art.inhoud,
        isWeighed: art.isWeighed,
        ma,
        di,
        wo,
        do: doVal,
        vr,
        za,
        totaal,
        maLift,
        diLift,
        woLift,
        doLift,
        vrLift,
        zaLift,
        lift,
        indexVal,
      };
    });
  }, [selectedYear, selectedEasterWeek]);

  // Filter and Sort detail rows
  const sortedDetails = useMemo(() => {
    const list = detailRows.filter(row => {
      // filter by bestelgroep
      if (bgFilter) {
        const m = metaFile.meta[row.artikelNr];
        if (bgFilter === '__none__') {
          if (m?.bestelgroep) return false;
        } else {
          if (!m || m.bestelgroep !== bgFilter) return false;
        }
      }
      // search filter
      if (detailSearch) {
        const term = detailSearch.toLowerCase();
        const name = metaFile.meta[row.artikelNr]?.naamOverride || row.omschrijving || '';
        if (!name.toLowerCase().includes(term) && !row.artikelNr.toLowerCase().includes(term)) {
          return false;
        }
      }
      return true;
    });

    list.sort((a, b) => {
      let va: any;
      let vb: any;

      if (sortField === 'artikelNr') {
        va = a.artikelNr;
        vb = b.artikelNr;
      } else if (sortField === 'omschrijving') {
        const nameA = metaFile.meta[a.artikelNr]?.naamOverride || a.omschrijving || '';
        const nameB = metaFile.meta[b.artikelNr]?.naamOverride || b.omschrijving || '';
        va = nameA;
        vb = nameB;
      } else if (sortField === 'ma') {
        va = a.ma; vb = b.ma;
      } else if (sortField === 'di') {
        va = a.di; vb = b.di;
      } else if (sortField === 'wo') {
        va = a.wo; vb = b.wo;
      } else if (sortField === 'do') {
        va = a.do; vb = b.do;
      } else if (sortField === 'vr') {
        va = a.vr; vb = b.vr;
      } else if (sortField === 'za') {
        va = a.za; vb = b.za;
      } else if (sortField === 'totaal') {
        va = a.totaal; vb = b.totaal;
      } else if (sortField === 'lift') {
        va = a.lift; vb = b.lift;
      } else if (sortField === 'index') {
        va = a.indexVal; vb = b.indexVal;
      } else {
        va = 0; vb = 0;
      }

      if (typeof va === 'string') {
        const cmp = va.localeCompare(vb);
        return sortDir === 'asc' ? cmp : -cmp;
      }
      return sortDir === 'asc' ? va - vb : vb - va;
    });

    return list;
  }, [detailRows, bgFilter, detailSearch, sortField, sortDir, metaFile]);

  const toggleSort = (field: string) => {
    if (sortField === field) {
      setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDir('asc'); // Default sorting asc
    }
  };

  const SortIcon = ({ field }: { field: string }) => {
    if (sortField !== field) return <ArrowUpDown className="h-3 w-3 opacity-30" />;
    return sortDir === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />;
  };

  const renderDailyValueCell = (val: number, lift: number, isWeighed: boolean) => {
    const formattedVal = val > 0 ? (isWeighed ? val.toFixed(1) : Math.round(val).toString()) : '-';
    
    // Lift text formatting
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
        <span className="font-mono tabular-nums">{formattedVal}</span>
        {liftText && (
          <span className={cn("text-[7.5px] sm:text-[8px] font-mono select-none tracking-tighter sm:tracking-tight", liftClass)}>
            {liftText}
          </span>
        )}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <LogoBanner />
        <div className="container mx-auto px-4 py-2 flex items-center justify-between">
          <NavBar />
          <AppMenu />
        </div>
      </header>

      <main className="container mx-auto px-2 sm:px-4 py-4 space-y-4">
        {/* Title and Tabs Trigger Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-2">
          <div className="flex items-center gap-2">
            <Egg className="h-5 w-5 text-primary" />
            <h1 className="text-base font-black">Pasen Analyse</h1>
          </div>

          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full sm:w-auto">
            <TabsList className="grid grid-cols-2 h-8 p-1 w-full sm:w-60">
              <TabsTrigger value="cijfers" className="text-[11px] font-bold uppercase gap-1">
                <Layers className="h-3.5 w-3.5" /> Cijfers
              </TabsTrigger>
              <TabsTrigger value="verkoop-details" className="text-[11px] font-bold uppercase gap-1">
                <ShoppingBasket className="h-3.5 w-3.5" /> Verkoop details
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        {/* Cijfers Tab Content */}
        {activeTab === 'cijfers' && (
          <div className="space-y-6 animate-in fade-in duration-300">
            {/* KPI Summary Cards */}
            <div>
              <h2 className="text-sm font-semibold mb-2 flex items-center gap-1.5">
                <Egg className="h-4 w-4 text-primary" /> Paasweek samenvatting — 2025 vs 2026
              </h2>
              <div className="grid grid-cols-3 gap-2">
                <KpiSummaryCard
                  label="Omzet"
                  icon={ShoppingCart}
                  value1={easterTotals.omzet1}
                  value2={easterTotals.omzet2}
                  prefix="€"
                />
                <KpiSummaryCard
                  label="Klanten"
                  icon={Users}
                  value1={easterTotals.klanten1}
                  value2={easterTotals.klanten2}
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

            {/* Table 1: Easter week 2025 vs 2026 */}
            <ComparisonTable
              title="Paasweek — 2025 vs 2026"
              subtitle="2025 week 16 vs 2026 week 14"
              rows={easterRows}
              col1Label="2025"
              col2Label="2026"
            />

            {/* Table 2: Week before vs easter week 2026 */}
            <ComparisonTable
              title="Pasen 2026 — week ervoor vs paasweek"
              subtitle="Week 13 vs week 14 (2026)"
              rows={pre2026Rows}
              col1Label="W13"
              col2Label="W14"
            />

            {/* Table 3: Week before vs easter week 2025 */}
            <ComparisonTable
              title="Pasen 2025 — week ervoor vs paasweek"
              subtitle="Week 15 vs week 16 (2025)"
              rows={pre2025Rows}
              col1Label="W15"
              col2Label="W16"
            />
          </div>
        )}

        {/* Verkoop Details Tab Content */}
        {activeTab === 'verkoop-details' && (
          <div className="space-y-4 animate-in fade-in duration-300">
            {/* Filtering and Controls Bar */}
            <div className="flex flex-wrap items-center gap-2 bg-muted/30 p-2 rounded-lg">
              {/* Year Selector */}
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-muted-foreground whitespace-nowrap">Paasjaar:</span>
                <Select value={String(selectedYear)} onValueChange={v => setSelectedYear(Number(v))}>
                  <SelectTrigger className="w-28 h-8 text-xs font-bold">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="2026">2026 (W14)</SelectItem>
                    <SelectItem value="2025">2025 (W16)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Bestelgroep Selector */}
              <div className="flex items-center gap-1.5 ml-auto sm:ml-0">
                <span className="text-xs font-bold text-muted-foreground whitespace-nowrap">Groep:</span>
                <Select value={bgFilter || '__all__'} onValueChange={v => setBgFilter(v === '__all__' ? '' : v)}>
                  <SelectTrigger className="w-36 h-8 text-xs font-semibold">
                    <SelectValue placeholder="Alle bestelgroepen" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__all__">Alle bestelgroepen</SelectItem>
                    <SelectItem value="__none__">⚠︎ Zonder groep</SelectItem>
                    {BESTELGROEPEN.map(bg => (
                      <SelectItem key={bg} value={bg}>{bg}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Live Search Input */}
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
            </div>

            {/* Articles Details Table */}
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
                        onClick={() => toggleSort('omschrijving')}
                      >
                        <span className="flex items-center gap-0.5">Artikelnaam <SortIcon field="omschrijving" /></span>
                      </th>
                      <th 
                        className="px-0.5 py-1 text-center font-bold cursor-pointer select-none hover:bg-muted w-8 sm:w-11 border-l"
                        onClick={() => toggleSort('ma')}
                      >
                        <span className="flex items-center justify-center gap-0.5">Ma <SortIcon field="ma" /></span>
                      </th>
                      <th 
                        className="px-0.5 py-1 text-center font-bold cursor-pointer select-none hover:bg-muted w-8 sm:w-11 border-l"
                        onClick={() => toggleSort('di')}
                      >
                        <span className="flex items-center justify-center gap-0.5">Di <SortIcon field="di" /></span>
                      </th>
                      <th 
                        className="px-0.5 py-1 text-center font-bold cursor-pointer select-none hover:bg-muted w-8 sm:w-11 border-l"
                        onClick={() => toggleSort('wo')}
                      >
                        <span className="flex items-center justify-center gap-0.5">Wo <SortIcon field="wo" /></span>
                      </th>
                      <th 
                        className="px-0.5 py-1 text-center font-bold cursor-pointer select-none hover:bg-muted w-8 sm:w-11 border-l"
                        onClick={() => toggleSort('do')}
                      >
                        <span className="flex items-center justify-center gap-0.5">Do <SortIcon field="do" /></span>
                      </th>
                      <th 
                        className="px-0.5 py-1 text-center font-bold cursor-pointer select-none hover:bg-muted w-8 sm:w-11 border-l"
                        onClick={() => toggleSort('vr')}
                      >
                        <span className="flex items-center justify-center gap-0.5">Vr <SortIcon field="vr" /></span>
                      </th>
                      <th 
                        className="px-0.5 py-1 text-center font-bold cursor-pointer select-none hover:bg-muted w-8 sm:w-11 border-l"
                        onClick={() => toggleSort('za')}
                      >
                        <span className="flex items-center justify-center gap-0.5">Za <SortIcon field="za" /></span>
                      </th>
                      <th 
                        className="px-1 py-1 text-center font-black cursor-pointer select-none hover:bg-muted w-10 sm:w-14 border-l bg-muted/20"
                        onClick={() => toggleSort('totaal')}
                      >
                        <span className="flex items-center justify-center gap-0.5">Totaal <SortIcon field="totaal" /></span>
                      </th>
                      <th 
                        className="px-1 py-1 text-right font-bold cursor-pointer select-none hover:bg-muted w-10 sm:w-14 border-l"
                        onClick={() => toggleSort('lift')}
                      >
                        <span className="flex items-center justify-end gap-0.5">Lift <SortIcon field="lift" /></span>
                      </th>
                      <th 
                        className="px-1 py-1 text-right font-bold cursor-pointer select-none hover:bg-muted w-10 sm:w-14 border-l"
                        onClick={() => toggleSort('index')}
                      >
                        <span className="flex items-center justify-end gap-0.5">Idx <SortIcon field="index" /></span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedDetails.map((row) => {
                      const finalName = metaFile.meta[row.artikelNr]?.naamOverride || row.omschrijving;
                      const liftVal = row.lift;
                      const idxVal = row.indexVal;
                      const isUp = liftVal > 0;
                      const isDown = liftVal < 0;

                      return (
                        <tr key={row.artikelNr} className="border-b hover:bg-muted/30 transition-colors text-[8px] sm:text-[11px]">
                          {/* Art.nr */}
                          <td className="px-1 py-1 font-mono text-muted-foreground whitespace-nowrap align-middle">
                            {row.artikelNr}
                          </td>

                          {/* Product omschrijving */}
                          <td className="px-1 py-1 font-medium align-middle">
                            <div className="flex flex-col leading-none">
                              <span className="truncate max-w-[90px] sm:max-w-xs text-[8px] sm:text-[10px] font-bold text-foreground">
                                {finalName}
                              </span>
                              {row.inhoud && <span className="text-[6.5px] sm:text-[8px] text-muted-foreground font-normal mt-0.5">{row.inhoud}</span>}
                            </div>
                          </td>

                          {/* Daily columns */}
                          <td className="px-0.5 py-1 text-center border-l align-middle">
                            {renderDailyValueCell(row.ma, row.maLift, row.isWeighed)}
                          </td>
                          <td className="px-0.5 py-1 text-center border-l align-middle">
                            {renderDailyValueCell(row.di, row.diLift, row.isWeighed)}
                          </td>
                          <td className="px-0.5 py-1 text-center border-l align-middle">
                            {renderDailyValueCell(row.wo, row.woLift, row.isWeighed)}
                          </td>
                          <td className="px-0.5 py-1 text-center border-l align-middle">
                            {renderDailyValueCell(row.do, row.doLift, row.isWeighed)}
                          </td>
                          <td className="px-0.5 py-1 text-center border-l align-middle">
                            {renderDailyValueCell(row.vr, row.vrLift, row.isWeighed)}
                          </td>
                          <td className="px-0.5 py-1 text-center border-l align-middle">
                            {renderDailyValueCell(row.za, row.zaLift, row.isWeighed)}
                          </td>

                          {/* Weekly Easter Total & total weekly lift */}
                          <td className="px-1 py-1 text-center border-l bg-muted/10 align-middle">
                            {renderDailyValueCell(row.totaal, liftVal, row.isWeighed)}
                          </td>

                          {/* Lift (vs preceding full week total) */}
                          <td className={cn(
                            "px-1 py-1 text-right font-bold font-mono tabular-nums border-l align-middle",
                            isUp && "text-green-600",
                            isDown && "text-red-600"
                          )}>
                            {liftVal > 0 ? `+${row.isWeighed ? liftVal.toFixed(1) : Math.round(liftVal)}` : (liftVal < 0 ? (row.isWeighed ? liftVal.toFixed(1) : Math.round(liftVal)) : '-')}
                          </td>

                          {/* Index (vs preceding full week total) */}
                          <td className={cn(
                            "px-1 py-1 text-right font-bold font-mono tabular-nums border-l align-middle",
                            idxVal > 100 && "text-green-600",
                            idxVal < 100 && idxVal > 0 && "text-red-600"
                          )}>
                            {idxVal > 0 ? `${idxVal.toFixed(1)}%` : '-'}
                          </td>
                        </tr>
                      );
                    })}

                    {sortedDetails.length === 0 && (
                      <tr>
                        <td colSpan={11} className="text-center py-8 text-muted-foreground">
                          Geen verkoopgegevens beschikbaar of gevonden voor dit filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        )}
      </main>
    </div>
  );
};

export default Pasen;