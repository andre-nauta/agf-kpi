import { useState, useMemo } from 'react';
import { AppMenu } from '@/components/AppMenu';
import { NavBar } from '@/components/NavBar';
import { LogoBanner } from '@/components/LogoBanner';
import { getWeekData } from '@/lib/kpi-storage';
import { weekTotals, getWeeksInYear } from '@/lib/kpi-types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { CalendarDays, TrendingUp, Users, ShoppingCart } from 'lucide-react';


const PERIODS = 13;

function getPeriodWeeks(period: number): number[] {
  const start = (period - 1) * 4 + 1;
  return [start, start + 1, start + 2, start + 3];
}

function calcPeriodTotals(year: number, period: number) {
  const weeks = getPeriodWeeks(period);
  let omzet = 0;
  let klanten = 0;
  let dervingEuro = 0;
  let dervingPctSum = 0;
  let dervingPctCount = 0;
  for (const w of weeks) {
    const data = getWeekData(year, w);
    const t = weekTotals(data);
    omzet += t.omzet;
    klanten += t.klanten;
    dervingEuro += t.dervingEuro;
    if (t.dervingPercentage > 0) { dervingPctSum += t.dervingPercentage; dervingPctCount++; }
  }
  return {
    omzet, klanten, besteding: klanten > 0 ? omzet / klanten : 0,
    dervingEuro,
    dervingPct: dervingPctCount > 0 ? dervingPctSum / dervingPctCount : 0,
  };
}

const Periodes = () => {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());

  const formatOmzet = (n: number) =>
    (n / 1000).toLocaleString('nl-NL', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  const formatBesteding = (n: number) =>
    new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);

  const calcIndex = (current: number, prev: number) => {
    if (prev === 0) return current > 0 ? 999.0 : 100.0;
    return (current / prev) * 100;
  };

  const formatDiff = (n: number) => {
    const prefix = n > 0 ? '+' : '';
    return prefix + new Intl.NumberFormat('nl-NL').format(n);
  };

  const formatDiffOmzet = (n: number) => {
    const prefix = n > 0 ? '+' : '';
    return prefix + (n / 1000).toLocaleString('nl-NL', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  };

  const formatDiffBesteding = (n: number) => {
    const prefix = n > 0 ? '+' : '';
    return prefix + new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
  };

  const data = useMemo(() => {
    return Array.from({ length: PERIODS }, (_, i) => {
      const period = i + 1;
      const curr = calcPeriodTotals(year, period);
      const prev = calcPeriodTotals(year - 1, period);
      return {
        period,
        weeks: getPeriodWeeks(period),
        curr,
        prev,
        indexOmzet: calcIndex(curr.omzet, prev.omzet),
        indexKlanten: calcIndex(curr.klanten, prev.klanten),
        indexBesteding: calcIndex(curr.besteding, prev.besteding),
      };
    });
  }, [year]);

  const totals = useMemo(() => {
    const curr = data.reduce((acc, d) => ({ omzet: acc.omzet + d.curr.omzet, klanten: acc.klanten + d.curr.klanten }), { omzet: 0, klanten: 0 });
    const prev = data.reduce((acc, d) => ({ omzet: acc.omzet + d.prev.omzet, klanten: acc.klanten + d.prev.klanten }), { omzet: 0, klanten: 0 });
    return {
      curr: { ...curr, besteding: curr.klanten > 0 ? curr.omzet / curr.klanten : 0 },
      prev: { ...prev, besteding: prev.klanten > 0 ? prev.omzet / prev.klanten : 0 },
      indexOmzet: calcIndex(curr.omzet, prev.omzet),
      indexKlanten: calcIndex(curr.klanten, prev.klanten),
      indexBesteding: calcIndex(
        curr.klanten > 0 ? curr.omzet / curr.klanten : 0,
        prev.klanten > 0 ? prev.omzet / prev.klanten : 0
      ),
    };
  }, [data]);

  const IndexBadge = ({ value }: { value: number }) => (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${
      value >= 100 ? 'bg-accent/10 text-accent' : 'bg-destructive/10 text-destructive'
    }`}>
      {value.toFixed(1)}
    </span>
  );

  const DiffCell = ({ value, type }: { value: number; type?: 'omzet' | 'besteding' }) => (
    <span className={`font-mono text-[10px] md:text-sm ${value > 0 ? 'text-accent' : value < 0 ? 'text-destructive' : 'text-muted-foreground'}`}>
      {type === 'omzet' ? formatDiffOmzet(value) : type === 'besteding' ? formatDiffBesteding(value) : formatDiff(value)}
    </span>
  );

  const shortYear = (y: number) => `'${String(y).slice(2)}`;

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="container mx-auto px-4 py-2 flex items-center justify-between">
          <NavBar />
          <AppMenu />
        </div>
        <LogoBanner />
      </header>

      <main className="container mx-auto px-4 py-8">
        <Card>
          <CardHeader className="py-2 flex flex-row items-center justify-between">
            <CardTitle className="text-sm font-semibold flex items-center gap-1.5"><CalendarDays className="h-4 w-4 text-primary" />Periodes {year}</CardTitle>
            <Select value={String(year)} onValueChange={v => setYear(Number(v))}>
              <SelectTrigger className="w-[70px] h-7 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[year - 2, year - 1, year, year + 1].map(y => (
                  <SelectItem key={y} value={String(y)}>{y}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table className="text-[10px] md:text-sm">
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-14 md:w-20 px-1 md:px-4 border-r border-border">Periode</TableHead>
                    <TableHead className="text-right px-1 md:px-4"><span className="inline-flex items-center gap-1 justify-end"><TrendingUp className="h-3 w-3 text-primary hidden md:inline" />Omzet</span></TableHead>
                    <TableHead className="text-right px-1 md:px-4 border-r border-border">Verschil</TableHead>
                    <TableHead className="text-right px-1 md:px-4"><span className="inline-flex items-center gap-1 justify-end"><Users className="h-3 w-3 text-primary hidden md:inline" />Klanten</span></TableHead>
                    <TableHead className="text-right px-1 md:px-4 border-r border-border">Verschil</TableHead>
                    <TableHead className="text-right px-1 md:px-4"><span className="inline-flex items-center gap-1 justify-end"><ShoppingCart className="h-3 w-3 text-primary hidden md:inline" />Besteding</span></TableHead>
                    <TableHead className="text-right px-1 md:px-4">Verschil</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.map(d => (
                    <TableRow key={d.period}>
                      <TableCell className="font-semibold px-1 md:px-4 border-r border-border">
                        <div>P{d.period}</div>
                        <div className="text-[9px] md:text-xs text-muted-foreground font-normal">wk {d.weeks[0]}–{d.weeks[3]}</div>
                      </TableCell>
                      <TableCell className="text-right font-mono px-1 md:px-4">
                        <div>{formatOmzet(d.curr.omzet)}</div>
                        <div className="text-muted-foreground">{formatOmzet(d.prev.omzet)}</div>
                      </TableCell>
                      <TableCell className="text-right px-1 md:px-4 border-r border-border">
                        <div><DiffCell value={d.curr.omzet - d.prev.omzet} type="omzet" /></div>
                        <div><IndexBadge value={d.indexOmzet} /></div>
                      </TableCell>
                      <TableCell className="text-right font-mono px-1 md:px-4">
                        <div>{d.curr.klanten.toLocaleString('nl-NL')}</div>
                        <div className="text-muted-foreground">{d.prev.klanten.toLocaleString('nl-NL')}</div>
                      </TableCell>
                      <TableCell className="text-right px-1 md:px-4 border-r border-border">
                        <div><DiffCell value={d.curr.klanten - d.prev.klanten} /></div>
                        <div><IndexBadge value={d.indexKlanten} /></div>
                      </TableCell>
                      <TableCell className="text-right font-mono px-1 md:px-4">
                        <div>{formatBesteding(d.curr.besteding)}</div>
                        <div className="text-muted-foreground">{formatBesteding(d.prev.besteding)}</div>
                      </TableCell>
                      <TableCell className="text-right px-1 md:px-4">
                        <div><DiffCell value={d.curr.besteding - d.prev.besteding} type="besteding" /></div>
                        <div><IndexBadge value={d.indexBesteding} /></div>
                      </TableCell>
                    </TableRow>
                  ))}
                  <TableRow className="border-t-2 font-bold bg-muted/50">
                    <TableCell className="px-1 md:px-4 border-r border-border">Totaal</TableCell>
                    <TableCell className="text-right font-mono px-1 md:px-4">
                      <div>{formatOmzet(totals.curr.omzet)}</div>
                      <div className="text-muted-foreground">{formatOmzet(totals.prev.omzet)}</div>
                    </TableCell>
                    <TableCell className="text-right px-1 md:px-4 border-r border-border">
                      <div><DiffCell value={totals.curr.omzet - totals.prev.omzet} type="omzet" /></div>
                      <div><IndexBadge value={totals.indexOmzet} /></div>
                    </TableCell>
                    <TableCell className="text-right font-mono px-1 md:px-4">
                      <div>{totals.curr.klanten.toLocaleString('nl-NL')}</div>
                      <div className="text-muted-foreground">{totals.prev.klanten.toLocaleString('nl-NL')}</div>
                    </TableCell>
                    <TableCell className="text-right px-1 md:px-4 border-r border-border">
                      <div><DiffCell value={totals.curr.klanten - totals.prev.klanten} /></div>
                      <div><IndexBadge value={totals.indexKlanten} /></div>
                    </TableCell>
                    <TableCell className="text-right font-mono px-1 md:px-4">
                      <div>{formatBesteding(totals.curr.besteding)}</div>
                      <div className="text-muted-foreground">{formatBesteding(totals.prev.besteding)}</div>
                    </TableCell>
                    <TableCell className="text-right px-1 md:px-4">
                      <div><DiffCell value={totals.curr.besteding - totals.prev.besteding} type="besteding" /></div>
                      <div><IndexBadge value={totals.indexBesteding} /></div>
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
};

export default Periodes;
