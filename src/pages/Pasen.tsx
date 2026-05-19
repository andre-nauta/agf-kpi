import { AppMenu } from '@/components/AppMenu';
import { NavBar } from '@/components/NavBar';
import { LogoBanner } from '@/components/LogoBanner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DAYS, calcBesteding } from '@/lib/kpi-types';
import { getWeekData } from '@/lib/kpi-storage';
import { Egg, TrendingUp, TrendingDown, Users, ShoppingCart, CreditCard } from 'lucide-react';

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

function fmtEuro(v: number) {
  return v === 0 ? '-' : '€' + v.toLocaleString('nl-NL', { maximumFractionDigits: 0 });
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

function pctChange(cur: number, prev: number) {
  if (prev === 0) return 0;
  return ((cur - prev) / prev) * 100;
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
                    <th className={`px-1 py-0.5 text-center ${gi === 0 ? 'border-l' : 'border-l'}`}>{col1Label}</th>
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

import React from 'react';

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
  // Paasweek vergelijking: 2025 vs 2026
  const easterRows = buildRows(2025, 16, 2026, 14);

  // Week vóór pasen vs paasweek — 2026
  const pre2026Rows = buildRows(2026, 13, 2026, 14);
  // Week vóór pasen vs paasweek — 2025
  const pre2025Rows = buildRows(2025, 15, 2025, 16);

  // Only use days where current year (col2) has data for KPI summary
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

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="container mx-auto px-4 py-2 flex items-center justify-between">
          <NavBar />
          <AppMenu />
        </div>
        <LogoBanner />
      </header>

      <main className="container mx-auto px-4 py-6 space-y-6">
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
      </main>
    </div>
  );
};

export default Pasen;
