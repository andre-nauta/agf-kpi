import { AppMenu } from '@/components/AppMenu';
import { NavBar } from '@/components/NavBar';
import { LogoBanner } from '@/components/LogoBanner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DAYS, DAY_LABELS, calcBesteding } from '@/lib/kpi-types';
import { getWeekData } from '@/lib/kpi-storage';
import { Egg } from 'lucide-react';

const DAY_FULL: Record<string, string> = {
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

function indexColor(cur: number, prev: number) {
  if (prev === 0) return '';
  const idx = (cur / prev) * 100;
  if (idx >= 105) return 'text-green-700 font-bold';
  if (idx >= 100) return 'text-green-600';
  if (idx >= 95) return 'text-orange-600';
  return 'text-red-600 font-bold';
}

function ComparisonTable({ title, subtitle, rows }: { title: string; subtitle: string; rows: WeekCompRow[] }) {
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
                {['Omzet', 'Klanten', 'Besteding'].map((_, gi) => (
                  <>{[gi > 0 && null,
                    <th key={`${gi}a`} className={`px-1 py-0.5 text-center ${gi === 0 ? 'border-l' : ''}`}>VJ</th>,
                    <th key={`${gi}b`} className="px-1 py-0.5 text-center">HJ</th>,
                    <th key={`${gi}c`} className="px-1 py-0.5 text-center">+/-</th>,
                    <th key={`${gi}d`} className="px-1 py-0.5 text-center">Idx</th>,
                  ].filter(Boolean)}</>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.day} className="border-b">
                  <td className="px-1 py-0.5 font-medium">{DAY_FULL[r.day]}</td>
                  {/* Omzet */}
                  <td className="px-1 py-0.5 text-center font-mono border-l">{fmt(r.omzet1)}</td>
                  <td className="px-1 py-0.5 text-center font-mono">{fmt(r.omzet2)}</td>
                  <td className="px-1 py-0.5 text-center font-mono">{diff(r.omzet2, r.omzet1)}</td>
                  <td className={`px-1 py-0.5 text-center font-mono ${indexColor(r.omzet2, r.omzet1)}`}>{index(r.omzet2, r.omzet1)}</td>
                  {/* Klanten */}
                  <td className="px-1 py-0.5 text-center font-mono border-l">{fmt(r.klanten1)}</td>
                  <td className="px-1 py-0.5 text-center font-mono">{fmt(r.klanten2)}</td>
                  <td className="px-1 py-0.5 text-center font-mono">{diff(r.klanten2, r.klanten1)}</td>
                  <td className={`px-1 py-0.5 text-center font-mono ${indexColor(r.klanten2, r.klanten1)}`}>{index(r.klanten2, r.klanten1)}</td>
                  {/* Besteding */}
                  <td className="px-1 py-0.5 text-center font-mono border-l">{fmtDec(r.besteding1)}</td>
                  <td className="px-1 py-0.5 text-center font-mono">{fmtDec(r.besteding2)}</td>
                  <td className="px-1 py-0.5 text-center font-mono">{diff(Math.round(r.besteding2), Math.round(r.besteding1))}</td>
                  <td className={`px-1 py-0.5 text-center font-mono ${indexColor(r.besteding2, r.besteding1)}`}>{index(r.besteding2, r.besteding1)}</td>
                </tr>
              ))}
              {/* Totaal */}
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
                <td className="px-1 py-1 text-center font-mono">{diff(Math.round(totBest2), Math.round(totBest1))}</td>
                <td className={`px-1 py-1 text-center font-mono ${indexColor(totBest2, totBest1)}`}>{index(totBest2, totBest1)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

const Pasen = () => {
  // Easter weeks
  const easterRows = buildRows(2025, 16, 2026, 14);
  // Pre-Easter weeks
  const preEasterRows = buildRows(2025, 15, 2026, 13);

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
        <ComparisonTable
          title="Paasweek vergelijking"
          subtitle="2025 week 16 (VJ) vs 2026 week 14 (HJ)"
          rows={easterRows}
        />
        <ComparisonTable
          title="Week vóór Pasen"
          subtitle="2025 week 15 (VJ) vs 2026 week 13 (HJ)"
          rows={preEasterRows}
        />
      </main>
    </div>
  );
};

export default Pasen;
