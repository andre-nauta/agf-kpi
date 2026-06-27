import { useState, useMemo } from 'react';
import { getWeeksInYear, getISOWeek, weekTotals, calcBesteding } from '@/lib/kpi-types';
import { getYearData, getWeekData } from '@/lib/kpi-storage';
import { NavBar } from '@/components/NavBar';
import { AppMenu } from '@/components/AppMenu';
import { LogoBanner } from '@/components/LogoBanner';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { ChevronLeft, ChevronRight, Euro, Users, ShoppingCart, AlertTriangle, Percent } from 'lucide-react';
import { cn } from '@/lib/utils';

type KpiType = 'omzet' | 'klanten' | 'besteding' | 'dervingEuro' | 'dervingPct';

const Jaar = () => {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());

  const weeksInYear = useMemo(() => getWeeksInYear(year), [year]);
  const weeksInPrevYear = useMemo(() => getWeeksInYear(year - 1), [year]);
  const maxWeeks = Math.max(weeksInYear, weeksInPrevYear, 52);

  const rows = useMemo(() => {
    const result: Array<{
      week: number;
      prevOmzet: number; currOmzet: number;
      prevKlanten: number; currKlanten: number;
      prevBesteding: number; currBesteding: number;
      prevDervingEuro: number; currDervingEuro: number;
      prevDervingPct: number; currDervingPct: number;
    }> = [];

    for (let w = 1; w <= maxWeeks; w++) {
      const curr = getWeekData(year, w);
      const prev = getWeekData(year - 1, w);
      const ct = weekTotals(curr);
      const pt = weekTotals(prev);
      result.push({
        week: w,
        prevOmzet: pt.omzet, currOmzet: ct.omzet,
        prevKlanten: pt.klanten, currKlanten: ct.klanten,
        prevBesteding: pt.besteding, currBesteding: ct.besteding,
        prevDervingEuro: pt.dervingEuro, currDervingEuro: ct.dervingEuro,
        prevDervingPct: pt.dervingPercentage, currDervingPct: ct.dervingPercentage,
      });
    }
    return result;
  }, [year, maxWeeks]);

  const totals = useMemo(() => {
    const t = { prevOmzet: 0, currOmzet: 0, prevKlanten: 0, currKlanten: 0, prevDervingEuro: 0, currDervingEuro: 0, prevDervingPctSum: 0, currDervingPctSum: 0, prevDervingPctCount: 0, currDervingPctCount: 0 };
    for (const r of rows) {
      t.prevOmzet += r.prevOmzet;
      t.currOmzet += r.currOmzet;
      t.prevKlanten += r.prevKlanten;
      t.currKlanten += r.currKlanten;
      t.prevDervingEuro += r.prevDervingEuro;
      t.currDervingEuro += r.currDervingEuro;
      if (r.prevDervingPct > 0) { t.prevDervingPctSum += r.prevDervingPct; t.prevDervingPctCount++; }
      if (r.currDervingPct > 0) { t.currDervingPctSum += r.currDervingPct; t.currDervingPctCount++; }
    }
    return {
      ...t,
      prevBesteding: calcBesteding(t.prevOmzet, t.prevKlanten),
      currBesteding: calcBesteding(t.currOmzet, t.currKlanten),
      prevDervingEuro: t.prevDervingEuro,
      currDervingEuro: t.currDervingEuro,
      prevDervingPct: t.prevDervingPctCount > 0 ? t.prevDervingPctSum / t.prevDervingPctCount : 0,
      currDervingPct: t.currDervingPctCount > 0 ? t.currDervingPctSum / t.currDervingPctCount : 0,
    };
  }, [rows]);

  const fmt = (v: number, type: KpiType) => {
    if (type === 'besteding') return `€${v.toFixed(2)}`;
    if (type === 'omzet') return `€${v.toLocaleString('nl-NL', { minimumFractionDigits: 0 })}`;
    if (type === 'dervingEuro') return `€${Math.round(v).toLocaleString('nl-NL')}`;
    if (type === 'dervingPct') return `${v.toFixed(2)}%`;
    return v.toLocaleString('nl-NL');
  };

  const getValues = (row: typeof rows[0], type: KpiType) => {
    if (type === 'omzet') return { prev: row.prevOmzet, curr: row.currOmzet };
    if (type === 'klanten') return { prev: row.prevKlanten, curr: row.currKlanten };
    if (type === 'dervingEuro') return { prev: row.prevDervingEuro, curr: row.currDervingEuro };
    if (type === 'dervingPct') return { prev: row.prevDervingPct, curr: row.currDervingPct };
    return { prev: row.prevBesteding, curr: row.currBesteding };
  };

  const getTotals = (type: KpiType) => {
    if (type === 'omzet') return { prev: totals.prevOmzet, curr: totals.currOmzet };
    if (type === 'klanten') return { prev: totals.prevKlanten, curr: totals.currKlanten };
    if (type === 'dervingEuro') return { prev: totals.prevDervingEuro, curr: totals.currDervingEuro };
    if (type === 'dervingPct') return { prev: totals.prevDervingPct, curr: totals.currDervingPct };
    return { prev: totals.prevBesteding, curr: totals.currBesteding };
  };

  const renderTable = (type: KpiType) => {
    const t = getTotals(type);
    const totalDiff = t.curr - t.prev;
    const totalIndex = t.prev !== 0 ? (t.curr / t.prev) * 100 : 0;
    const isWaste = type === 'dervingEuro' || type === 'dervingPct';

    return (
      <div className="overflow-auto max-h-[calc(100vh-220px)]">
        <Table className="table-fixed w-full">
          <TableHeader className="sticky top-0 bg-background z-10">
            <TableRow>
              <TableHead className="w-10 text-center px-1">Wk</TableHead>
              <TableHead className="text-right px-2">{year - 1}</TableHead>
              <TableHead className="text-right px-2">{year}</TableHead>
              <TableHead className="text-right px-2">Verschil</TableHead>
              <TableHead className="text-right w-14 px-2">Index</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => {
              const { prev, curr } = getValues(row, type);
              const diff = curr - prev;
              const index = prev !== 0 ? (curr / prev) * 100 : 0;
              const hasData = prev !== 0 || curr !== 0;

              return (
                <TableRow key={row.week} className="text-xs">
                  <TableCell className="text-center font-medium py-1 px-1">{row.week}</TableCell>
                  <TableCell className="text-right py-1 px-2">{hasData ? fmt(prev, type) : '-'}</TableCell>
                  <TableCell className="text-right py-1 px-2">{hasData ? fmt(curr, type) : '-'}</TableCell>
                  <TableCell className={cn(
                    "text-right py-1 px-2",
                    isWaste
                      ? (diff > 0 ? 'text-red-600' : diff < 0 ? 'text-green-600' : '')
                      : (diff > 0 ? 'text-green-600' : diff < 0 ? 'text-red-600' : '')
                  )}>
                    {hasData ? (diff > 0 ? '+' : '') + fmt(diff, type) : '-'}
                  </TableCell>
                  <TableCell className={cn(
                    "text-right py-1 px-2",
                    isWaste
                      ? (index > 100 ? 'text-red-600' : index > 0 && index < 100 ? 'text-green-600' : '')
                      : (index > 100 ? 'text-green-600' : index > 0 && index < 100 ? 'text-red-600' : '')
                  )}>
                    {hasData && prev !== 0 ? index.toFixed(1) : '-'}
                  </TableCell>
                </TableRow>
              );
            })}
            <TableRow className="font-bold border-t-2 text-xs">
              <TableCell className="text-center py-1 px-1">Totaal</TableCell>
              <TableCell className="text-right py-1 px-2">{fmt(t.prev, type)}</TableCell>
              <TableCell className="text-right py-1 px-2">{fmt(t.curr, type)}</TableCell>
              <TableCell className={cn(
                "text-right py-1 px-2",
                isWaste
                  ? (totalDiff > 0 ? 'text-red-600' : totalDiff < 0 ? 'text-green-600' : '')
                  : (totalDiff > 0 ? 'text-green-600' : totalDiff < 0 ? 'text-red-600' : '')
              )}>
                {(totalDiff > 0 ? '+' : '') + fmt(totalDiff, type)}
              </TableCell>
              <TableCell className={cn(
                "text-right py-1 px-2",
                isWaste
                  ? (totalIndex > 100 ? 'text-red-600' : totalIndex > 0 && totalIndex < 100 ? 'text-green-600' : '')
                  : (totalIndex > 100 ? 'text-green-600' : totalIndex > 0 && totalIndex < 100 ? 'text-red-600' : '')
              )}>
                {t.prev !== 0 ? totalIndex.toFixed(1) : '-'}
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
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

      <main className="container mx-auto px-4 py-4">
        <Tabs defaultValue="omzet">
          <div className="flex items-center gap-2">
            <TabsList className="flex-1">
              <TabsTrigger value="omzet" className="flex-1"><Euro className="h-3.5 w-3.5 mr-1" />Omzet</TabsTrigger>
              <TabsTrigger value="klanten" className="flex-1"><Users className="h-3.5 w-3.5 mr-1" />Klanten</TabsTrigger>
              <TabsTrigger value="besteding" className="flex-1"><ShoppingCart className="h-3.5 w-3.5 mr-1" />Best.</TabsTrigger>
              <TabsTrigger value="dervingEuro" className="flex-1"><AlertTriangle className="h-3.5 w-3.5 mr-1" />Derv.€</TabsTrigger>
              <TabsTrigger value="dervingPct" className="flex-1"><Percent className="h-3.5 w-3.5 mr-1" />Derv.%</TabsTrigger>
            </TabsList>
            <div className="flex items-center gap-0.5">
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setYear(y => y - 1)}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="text-sm font-medium min-w-[3rem] text-center">{year}</span>
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setYear(y => y + 1)}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
          <TabsContent value="omzet">{renderTable('omzet')}</TabsContent>
          <TabsContent value="klanten">{renderTable('klanten')}</TabsContent>
          <TabsContent value="besteding">{renderTable('besteding')}</TabsContent>
          <TabsContent value="dervingEuro">{renderTable('dervingEuro')}</TabsContent>
          <TabsContent value="dervingPct">{renderTable('dervingPct')}</TabsContent>
        </Tabs>
      </main>
    </div>
  );
};

export default Jaar;