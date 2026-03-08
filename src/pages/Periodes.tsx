import { useState, useMemo } from 'react';
import { AppMenu } from '@/components/AppMenu';
import { getWeekData } from '@/lib/kpi-storage';
import { weekTotals, getWeeksInYear } from '@/lib/kpi-types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { CalendarDays } from 'lucide-react';


const PERIODS = 13;

function getPeriodWeeks(period: number): number[] {
  const start = (period - 1) * 4 + 1;
  return [start, start + 1, start + 2, start + 3];
}

function calcPeriodTotals(year: number, period: number) {
  const weeks = getPeriodWeeks(period);
  let omzet = 0;
  let klanten = 0;
  for (const w of weeks) {
    const data = getWeekData(year, w);
    const t = weekTotals(data);
    omzet += t.omzet;
    klanten += t.klanten;
  }
  return { omzet, klanten, besteding: klanten > 0 ? omzet / klanten : 0 };
}

const Periodes = () => {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());

  const formatCurrency = (n: number) =>
    new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR', minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(n);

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

  const formatDiffCurrency = (n: number) => {
    const prefix = n > 0 ? '+' : '';
    return prefix + new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR', minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(n);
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

  const DiffCell = ({ value, isCurrency }: { value: number; isCurrency?: boolean }) => (
    <span className={`font-mono text-[10px] md:text-sm ${value > 0 ? 'text-accent' : value < 0 ? 'text-destructive' : 'text-muted-foreground'}`}>
      {isCurrency ? formatDiffCurrency(value) : formatDiff(value)}
    </span>
  );

  const shortYear = (y: number) => `'${String(y).slice(2)}`;

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="container mx-auto flex items-center justify-between px-4 py-2">
          <div className="flex items-center gap-3">
            <CalendarDays className="h-4 w-4 md:h-5 md:w-5 text-primary shrink-0" />
            <div>
              <h1 className="text-base md:text-xl font-bold tracking-tight">Periodeoverzicht</h1>
            <p className="text-xs text-muted-foreground">13 periodes van 4 weken — {year} vs {year - 1}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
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
            <AppMenu />
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8">
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table className="text-[10px] md:text-sm">
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-14 md:w-20 px-1 md:px-4">Periode</TableHead>
                    <TableHead className="text-right px-1 md:px-4">Omzet {shortYear(year)}</TableHead>
                    <TableHead className="text-right px-1 md:px-4 hidden lg:table-cell">Omzet {shortYear(year - 1)}</TableHead>
                    <TableHead className="text-right px-1 md:px-4 hidden md:table-cell">Versch.</TableHead>
                    <TableHead className="text-center px-1 md:px-4">Idx</TableHead>
                    <TableHead className="text-right px-1 md:px-4">Kl. {shortYear(year)}</TableHead>
                    <TableHead className="text-right px-1 md:px-4 hidden lg:table-cell">Kl. {shortYear(year - 1)}</TableHead>
                    <TableHead className="text-right px-1 md:px-4 hidden md:table-cell">Versch.</TableHead>
                    <TableHead className="text-center px-1 md:px-4">Idx</TableHead>
                    <TableHead className="text-right px-1 md:px-4">Best.</TableHead>
                    <TableHead className="text-right px-1 md:px-4 hidden lg:table-cell">Best. {shortYear(year - 1)}</TableHead>
                    <TableHead className="text-center px-1 md:px-4">Idx</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.map(d => (
                    <TableRow key={d.period}>
                      <TableCell className="font-semibold px-1 md:px-4">
                        <div>P{d.period}</div>
                        <div className="text-[9px] md:text-xs text-muted-foreground font-normal">wk {d.weeks[0]}–{d.weeks[3]}</div>
                      </TableCell>
                      <TableCell className="text-right font-mono px-1 md:px-4">{formatCurrency(d.curr.omzet)}</TableCell>
                      <TableCell className="text-right font-mono text-muted-foreground px-1 md:px-4 hidden lg:table-cell">{formatCurrency(d.prev.omzet)}</TableCell>
                      <TableCell className="text-right px-1 md:px-4 hidden md:table-cell"><DiffCell value={d.curr.omzet - d.prev.omzet} isCurrency /></TableCell>
                      <TableCell className="text-center px-1 md:px-4"><IndexBadge value={d.indexOmzet} /></TableCell>
                      <TableCell className="text-right font-mono px-1 md:px-4">{d.curr.klanten.toLocaleString('nl-NL')}</TableCell>
                      <TableCell className="text-right font-mono text-muted-foreground px-1 md:px-4 hidden lg:table-cell">{d.prev.klanten.toLocaleString('nl-NL')}</TableCell>
                      <TableCell className="text-right px-1 md:px-4 hidden md:table-cell"><DiffCell value={d.curr.klanten - d.prev.klanten} /></TableCell>
                      <TableCell className="text-center px-1 md:px-4"><IndexBadge value={d.indexKlanten} /></TableCell>
                      <TableCell className="text-right font-mono px-1 md:px-4">{formatBesteding(d.curr.besteding)}</TableCell>
                      <TableCell className="text-right font-mono text-muted-foreground px-1 md:px-4 hidden lg:table-cell">{formatBesteding(d.prev.besteding)}</TableCell>
                      <TableCell className="text-center px-1 md:px-4"><IndexBadge value={d.indexBesteding} /></TableCell>
                    </TableRow>
                  ))}
                  <TableRow className="border-t-2 font-bold bg-muted/50">
                    <TableCell className="px-1 md:px-4">Totaal</TableCell>
                    <TableCell className="text-right font-mono px-1 md:px-4">{formatCurrency(totals.curr.omzet)}</TableCell>
                    <TableCell className="text-right font-mono text-muted-foreground px-1 md:px-4 hidden lg:table-cell">{formatCurrency(totals.prev.omzet)}</TableCell>
                    <TableCell className="text-right px-1 md:px-4 hidden md:table-cell"><DiffCell value={totals.curr.omzet - totals.prev.omzet} isCurrency /></TableCell>
                    <TableCell className="text-center px-1 md:px-4"><IndexBadge value={totals.indexOmzet} /></TableCell>
                    <TableCell className="text-right font-mono px-1 md:px-4">{totals.curr.klanten.toLocaleString('nl-NL')}</TableCell>
                    <TableCell className="text-right font-mono text-muted-foreground px-1 md:px-4 hidden lg:table-cell">{totals.prev.klanten.toLocaleString('nl-NL')}</TableCell>
                    <TableCell className="text-right px-1 md:px-4 hidden md:table-cell"><DiffCell value={totals.curr.klanten - totals.prev.klanten} /></TableCell>
                    <TableCell className="text-center px-1 md:px-4"><IndexBadge value={totals.indexKlanten} /></TableCell>
                    <TableCell className="text-right font-mono px-1 md:px-4">{formatBesteding(totals.curr.besteding)}</TableCell>
                    <TableCell className="text-right font-mono text-muted-foreground px-1 md:px-4 hidden lg:table-cell">{formatBesteding(totals.prev.besteding)}</TableCell>
                    <TableCell className="text-center px-1 md:px-4"><IndexBadge value={totals.indexBesteding} /></TableCell>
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
