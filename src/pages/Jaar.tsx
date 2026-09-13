import { useState, useMemo } from 'react';
import { getWeeksInYear, weekTotals, calcBesteding, DAYS } from '@/lib/kpi-types';
import { getWeekData } from '@/lib/kpi-storage';
import { Header } from '@/components/Header';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { ChevronLeft, ChevronRight, Euro, Users, ShoppingCart, AlertTriangle, Percent } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getDateFromWeekAndDay } from '@/lib/weather-service';
import { getWeatherForDate } from '@/lib/weather-storage';
import { getTemperatureColor } from '@/lib/weather-colors-storage';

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

  const getWeatherBar = (yr: number, wk: number) => {
    const temps: (number | null)[] = [];
    for (const day of DAYS) {
      const date = getDateFromWeekAndDay(yr, wk, day);
      const w = getWeatherForDate(date);
      const temp = w && !isNaN(w.maxTemp) ? w.maxTemp : null;
      temps.push(temp);
    }
    return temps;
  };

  const renderTable = (type: KpiType) => {
      const t = getTotals(type);
      const totalDiff = t.curr - t.prev;
      const totalIndex = t.prev !== 0 ? (t.curr / t.prev) * 100 : 0;
      const isWaste = type === 'dervingEuro' || type === 'dervingPct';

      return (
        <div className="overflow-visible">
          <Table className="table-fixed w-full text-[10px]">
            <TableHeader className="sticky top-0 bg-background z-10">
              <TableRow className="h-[20px]">
                <TableHead className="w-10 text-center py-0 px-0.5 font-bold border-r">Wk</TableHead>
                <TableHead className="text-right py-0 px-0.5 font-bold w-16">{year - 1}</TableHead>
                <TableHead className="text-right py-0 px-0.5 font-bold w-16">{year}</TableHead>
                <TableHead className="text-right py-0 px-0.5 font-bold w-16">Verschil</TableHead>
                <TableHead className="text-right py-0 px-0.5 font-bold w-14">Index</TableHead>
                <TableHead className="text-center py-0 px-0.5 font-bold w-[32px]">Weer {year - 1}</TableHead>
                <TableHead className="text-center py-0 px-0.5 font-bold w-[32px]">Weer</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => {
                const { prev, curr } = getValues(row, type);
                const diff = curr - prev;
                const index = prev !== 0 ? (curr / prev) * 100 : 0;
                const hasData = prev !== 0 || curr !== 0;
                const dayWeathers = getWeatherBar(year, row.week);
                const prevDayWeathers = getWeatherBar(year - 1, row.week);

                return (
                  <TableRow key={row.week} className="h-[12px]">
                    <TableCell className="text-center font-medium py-0 px-0.5 border-r tabular-nums leading-[12px]">{row.week}</TableCell>
                    <TableCell className="text-right py-0 px-0.5 leading-[12px] bg-muted/20">{hasData ? fmt(prev, type) : '-'}</TableCell>
                    <TableCell className="text-right py-0 px-0.5 leading-[12px] bg-muted/20">{hasData ? fmt(curr, type) : '-'}</TableCell>
                    <TableCell className={cn(
                      "text-right py-0 px-0.5 leading-[12px]",
                      isWaste
                        ? (diff > 0 ? 'text-red-600' : diff < 0 ? 'text-green-600' : '')
                        : (diff > 0 ? 'text-green-600' : diff < 0 ? 'text-red-600' : '')
                    )}>
                      {hasData ? (diff > 0 ? '+' : '') + fmt(diff, type) : '-'}
                    </TableCell>
                    <TableCell className={cn(
                      "text-right py-0 px-0.5 leading-[12px]",
                      isWaste
                        ? (index > 100 ? 'text-red-600' : index > 0 && index < 100 ? 'text-green-600' : '')
                        : (index > 100 ? 'text-green-600' : index > 0 && index < 100 ? 'text-red-600' : '')
                    )}>
                      {hasData && prev !== 0 ? index.toFixed(1) : '-'}
                    </TableCell>
                    <TableCell className="py-0 px-0.5">
                                          <div className="flex items-stretch h-[12px] gap-0 overflow-hidden">
                                            {prevDayWeathers.map((temp, idx) => {
                                              const color = temp !== null ? getTemperatureColor(temp) : 'rgba(0,0,0,0.06)';
                                              return (
                                                <div key={idx} className="w-[5px] h-full" style={{ backgroundColor: color }} />
                                              );
                                            })}
                                          </div>
                                        </TableCell>
                    <TableCell className="py-0 px-0.5">
                                          <div className="flex items-stretch h-[12px] gap-0 overflow-hidden">
                                            {dayWeathers.map((temp, idx) => {
                                              const color = temp !== null ? getTemperatureColor(temp) : 'rgba(0,0,0,0.06)';
                                              return (
                                                <div key={idx} className="w-[5px] h-full" style={{ backgroundColor: color }} />
                                              );
                                            })}
                                          </div>
                                        </TableCell>
                  </TableRow>
                );
              })}
              <TableRow className="font-bold border-t h-[12px]">
                <TableCell className="text-center py-0 px-0.5 border-r leading-[12px]">Totaal</TableCell>
                <TableCell className="text-right py-0 px-0.5 leading-[12px] bg-muted/20">{fmt(t.prev, type)}</TableCell>
                <TableCell className="text-right py-0 px-0.5 leading-[12px] bg-muted/20">{fmt(t.curr, type)}</TableCell>
                <TableCell className={cn(
                  "text-right py-0 px-0.5 leading-[12px]",
                  isWaste
                    ? (totalDiff > 0 ? 'text-red-600' : totalDiff < 0 ? 'text-green-600' : '')
                    : (totalDiff > 0 ? 'text-green-600' : totalDiff < 0 ? 'text-red-600' : '')
                )}>
                  {(totalDiff > 0 ? '+' : '') + fmt(totalDiff, type)}
                </TableCell>
                <TableCell className={cn(
                  "text-right py-0 px-0.5 leading-[12px]",
                  isWaste
                    ? (totalIndex > 100 ? 'text-red-600' : totalIndex > 0 && totalIndex < 100 ? 'text-green-600' : '')
                    : (totalIndex > 100 ? 'text-green-600' : totalIndex > 0 && totalIndex < 100 ? 'text-red-600' : '')
                )}>
                  {t.prev !== 0 ? totalIndex.toFixed(1) : '-'}
                </TableCell>
                <TableCell className="py-0 px-0.5"></TableCell>
                <TableCell className="py-0 px-0.5"></TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>
      );
    };

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main className="container mx-auto px-4 py-4">
        <Tabs defaultValue="omzet">
          <TabsList className="flex-1 h-8">
            <TabsTrigger value="omzet" className="flex-1 text-xs px-2"><Euro className="h-3 w-3 mr-1" />Omzet</TabsTrigger>
            <TabsTrigger value="klanten" className="flex-1 text-xs px-2"><Users className="h-3 w-3 mr-1" />Klanten</TabsTrigger>
            <TabsTrigger value="besteding" className="flex-1 text-xs px-2"><ShoppingCart className="h-3 w-3 mr-1" />Best.</TabsTrigger>
            <TabsTrigger value="dervingEuro" className="flex-1 text-xs px-2"><AlertTriangle className="h-3 w-3 mr-1" />Derv.€</TabsTrigger>
            <TabsTrigger value="dervingPct" className="flex-1 text-xs px-2"><Percent className="h-3 w-3 mr-1" />Derv.%</TabsTrigger>
          </TabsList>
          <div className="flex items-center gap-2 mt-1">
            <div className="flex items-center gap-0.5">
              <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => setYear(y => y - 1)}>
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <span className="text-xs font-medium min-w-[2.5rem] text-center">{year}</span>
              <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => setYear(y => y + 1)}>
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
            <div className="flex-1" />
            {/* Filter placeholder for future use */}
            <div className="w-32 h-6" />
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