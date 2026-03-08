import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { getWeekData } from '@/lib/kpi-storage';
import { weekTotals, getWeeksInYear } from '@/lib/kpi-types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ArrowLeft } from 'lucide-react';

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
        <div className="container mx-auto flex items-center justify-between px-4 py-4">
          <div className="flex items-center gap-3">
            <Link to="/">
              <Button variant="ghost" size="icon">
                <ArrowLeft className="h-4 w-4" />
              </Button>
            </Link>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">Periodeoverzicht</h1>
              <p className="text-sm text-muted-foreground">13 periodes van 4 weken — {year} vs {year - 1}</p>
            </div>
          </div>
          <Select value={String(year)} onValueChange={v => setYear(Number(v))}>
            <SelectTrigger className="w-28">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[year - 2, year - 1, year, year + 1].map(y => (
                <SelectItem key={y} value={String(y)}>{y}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8">
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-20">Periode</TableHead>
                    <TableHead className="text-center text-muted-foreground text-xs">Weken</TableHead>
                    <TableHead className="text-right">Omzet {year}</TableHead>
                    <TableHead className="text-right">Omzet {year - 1}</TableHead>
                    <TableHead className="text-right">Verschil</TableHead>
                    <TableHead className="text-center">Index</TableHead>
                    <TableHead className="text-right">Klanten {year}</TableHead>
                    <TableHead className="text-right">Klanten {year - 1}</TableHead>
                    <TableHead className="text-right">Verschil</TableHead>
                    <TableHead className="text-center">Index</TableHead>
                    <TableHead className="text-right">Best. {year}</TableHead>
                    <TableHead className="text-right">Best. {year - 1}</TableHead>
                    <TableHead className="text-center">Index</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.map(d => (
                    <TableRow key={d.period}>
                      <TableCell className="font-semibold">P{d.period}</TableCell>
                      <TableCell className="text-center text-xs text-muted-foreground">
                        {d.weeks[0]}–{d.weeks[3]}
                      </TableCell>
                      <TableCell className="text-right font-mono text-sm">{formatCurrency(d.curr.omzet)}</TableCell>
                      <TableCell className="text-right font-mono text-sm text-muted-foreground">{formatCurrency(d.prev.omzet)}</TableCell>
                      <TableCell className="text-right"><DiffCell value={d.curr.omzet - d.prev.omzet} isCurrency /></TableCell>
                      <TableCell className="text-center"><IndexBadge value={d.indexOmzet} /></TableCell>
                      <TableCell className="text-right font-mono text-sm">{d.curr.klanten.toLocaleString('nl-NL')}</TableCell>
                      <TableCell className="text-right font-mono text-sm text-muted-foreground">{d.prev.klanten.toLocaleString('nl-NL')}</TableCell>
                      <TableCell className="text-right"><DiffCell value={d.curr.klanten - d.prev.klanten} /></TableCell>
                      <TableCell className="text-center"><IndexBadge value={d.indexKlanten} /></TableCell>
                      <TableCell className="text-right font-mono text-sm">{formatBesteding(d.curr.besteding)}</TableCell>
                      <TableCell className="text-right font-mono text-sm text-muted-foreground">{formatBesteding(d.prev.besteding)}</TableCell>
                      <TableCell className="text-center"><IndexBadge value={d.indexBesteding} /></TableCell>
                    </TableRow>
                  ))}
                  {/* Totaal rij */}
                  <TableRow className="border-t-2 font-bold bg-muted/50">
                    <TableCell>Totaal</TableCell>
                    <TableCell></TableCell>
                    <TableCell className="text-right font-mono text-sm">{formatCurrency(totals.curr.omzet)}</TableCell>
                    <TableCell className="text-right font-mono text-sm text-muted-foreground">{formatCurrency(totals.prev.omzet)}</TableCell>
                    <TableCell className="text-right"><DiffCell value={totals.curr.omzet - totals.prev.omzet} isCurrency /></TableCell>
                    <TableCell className="text-center"><IndexBadge value={totals.indexOmzet} /></TableCell>
                    <TableCell className="text-right font-mono text-sm">{totals.curr.klanten.toLocaleString('nl-NL')}</TableCell>
                    <TableCell className="text-right font-mono text-sm text-muted-foreground">{totals.prev.klanten.toLocaleString('nl-NL')}</TableCell>
                    <TableCell className="text-right"><DiffCell value={totals.curr.klanten - totals.prev.klanten} /></TableCell>
                    <TableCell className="text-center"><IndexBadge value={totals.indexKlanten} /></TableCell>
                    <TableCell className="text-right font-mono text-sm">{formatBesteding(totals.curr.besteding)}</TableCell>
                    <TableCell className="text-right font-mono text-sm text-muted-foreground">{formatBesteding(totals.prev.besteding)}</TableCell>
                    <TableCell className="text-center"><IndexBadge value={totals.indexBesteding} /></TableCell>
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
