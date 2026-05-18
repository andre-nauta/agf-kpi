import { useState, useMemo, useEffect } from 'react';
import { getWeeksInYear, getISOWeek, weekTotals, calcBesteding } from '@/lib/kpi-types';
import { getYearData, getWeekData } from '@/lib/kpi-storage';
import { NavBar } from '@/components/NavBar';
import { AppMenu } from '@/components/AppMenu';
import { LogoBanner } from '@/components/LogoBanner';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { ChevronLeft, ChevronRight, Euro, Users, ShoppingCart, AlertTriangle, Percent } from 'lucide-react';
import { LoadingScreen } from '@/components/LoadingScreen';

type KpiType = 'omzet' | 'klanten' | 'besteding' | 'dervingEuro' | 'dervingPct';

const Jaar = () => {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<{ rows: any[], totals: any } | null>(null);

  useEffect(() => {
    const loadYearData = async () => {
      setLoading(true);
      const weeksInYear = getWeeksInYear(year);
      const weeksInPrevYear = getWeeksInYear(year - 1);
      const maxWeeks = Math.max(weeksInYear, weeksInPrevYear, 52);

      const rows = [];
      const t = { 
        prevOmzet: 0, currOmzet: 0, prevKlanten: 0, currKlanten: 0, 
        prevDervingEuro: 0, currDervingEuro: 0, 
        prevDervingPctSum: 0, currDervingPctSum: 0, 
        prevDervingPctCount: 0, currDervingPctCount: 0 
      };

      for (let w = 1; w <= maxWeeks; w++) {
        const curr = await getWeekData(year, w);
        const prev = await getWeekData(year - 1, w);
        const ct = weekTotals(curr);
        const pt = weekTotals(prev);
        
        const row = {
          week: w,
          prevOmzet: pt.omzet, currOmzet: ct.omzet,
          prevKlanten: pt.klanten, currKlanten: ct.klanten,
          prevBesteding: pt.besteding, currBesteding: ct.besteding,
          prevDervingEuro: pt.dervingEuro, currDervingEuro: ct.dervingEuro,
          prevDervingPct: pt.dervingPercentage, currDervingPct: ct.dervingPercentage,
        };
        rows.push(row);

        t.prevOmzet += row.prevOmzet;
        t.currOmzet += row.currOmzet;
        t.prevKlanten += row.prevKlanten;
        t.currKlanten += row.currKlanten;
        t.prevDervingEuro += row.prevDervingEuro;
        t.currDervingEuro += row.currDervingEuro;
        if (row.prevDervingPct > 0) { t.prevDervingPctSum += row.prevDervingPct; t.prevDervingPctCount++; }
        if (row.currDervingPct > 0) { t.currDervingPctSum += row.currDervingPct; t.currDervingPctCount++; }
      }

      const totals = {
        ...t,
        prevBesteding: calcBesteding(t.prevOmzet, t.prevKlanten),
        currBesteding: calcBesteding(t.currOmzet, t.currKlanten),
        prevDervingPct: t.prevDervingPctCount > 0 ? t.prevDervingPctSum / t.prevDervingPctCount : 0,
        currDervingPct: t.currDervingPctCount > 0 ? t.currDervingPctSum / t.currDervingPctCount : 0,
      };

      setData({ rows, totals });
      setLoading(false);
    };

    loadYearData();
  }, [year]);

  const fmt = (v: number, type: KpiType) => {
    if (type === 'besteding') return `€${v.toFixed(2)}`;
    if (type === 'omzet') return `€${v.toLocaleString('nl-NL', { minimumFractionDigits: 0 })}`;
    if (type === 'dervingEuro') return `€${Math.round(v).toLocaleString('nl-NL')}`;
    if (type === 'dervingPct') return `${v.toFixed(2)}%`;
    return v.toLocaleString('nl-NL');
  };

  const getValues = (row: any, type: KpiType) => {
    if (type === 'omzet') return { prev: row.prevOmzet, curr: row.currOmzet };
    if (type === 'klanten') return { prev: row.prevKlanten, curr: row.currKlanten };
    if (type === 'dervingEuro') return { prev: row.prevDervingEuro, curr: row.currDervingEuro };
    if (type === 'dervingPct') return { prev: row.prevDervingPct, curr: row.currDervingPct };
    return { prev: row.prevBesteding, curr: row.currBesteding };
  };

  const getTotals = (type: KpiType) => {
    const t = data!.totals;
    if (type === 'omzet') return { prev: t.prevOmzet, curr: t.currOmzet };
    if (type === 'klanten') return { prev: t.prevKlanten, curr: t.currKlanten };
    if (type === 'dervingEuro') return { prev: t.prevDervingEuro, curr: t.currDervingEuro };
    if (type === 'dervingPct') return { prev: t.prevDervingPct, curr: t.currDervingPct };
    return { prev: t.prevBesteding, curr: t.currBesteding };
  };

  const renderTable = (type: KpiType) => {
    if (!data) return null;
    const t = getTotals(type);
    const totalDiff = t.curr - t.prev;
    const totalIndex = t.prev !== 0 ? (t.curr / t.prev) * 100 : 0;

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
            {data.rows.map((row) => {
              const { prev, curr } = getValues(row, type);
              const diff = curr - prev;
              const index = prev !== 0 ? (curr / prev) * 100 : 0;
              const hasData = prev !== 0 || curr !== 0;

              return (
                <TableRow key={row.week} className="text-xs">
                  <TableCell className="text-center font-medium py-1 px-1">{row.week}</TableCell>
                  <TableCell className="text-right py-1 px-2">{hasData ? fmt(prev, type) : '-'}</TableCell>
                  <TableCell className="text-right py-1 px-2">{hasData ? fmt(curr, type) : '-'}</TableCell>
                  <TableCell className={`text-right py-1 px-2 ${diff > 0 ? 'text-green-600' : diff < 0 ? 'text-red-600' : ''}`}>
                    {hasData ? (diff > 0 ? '+' : '') + fmt(diff, type) : '-'}
                  </TableCell>
                  <TableCell className={`text-right py-1 px-2 ${index > 100 ? 'text-green-600' : index > 0 && index < 100 ? 'text-red-600' : ''}`}>
                    {hasData && prev !== 0 ? index.toFixed(1) : '-'}
                  </TableCell>
                </TableRow>
              );
            })}
            <TableRow className="font-bold border-t-2 text-xs">
              <TableCell className="text-center py-1 px-1">Totaal</TableCell>
              <TableCell className="text-right py-1 px-2">{fmt(t.prev, type)}</TableCell>
              <TableCell className="text-right py-1 px-2">{fmt(t.curr, type)}</TableCell>
              <TableCell className={`text-right py-1 px-2 ${totalDiff > 0 ? 'text-green-600' : totalDiff < 0 ? 'text-red-600' : ''}`}>
                {(totalDiff > 0 ? '+' : '') + fmt(totalDiff, type)}
              </TableCell>
              <TableCell className={`text-right py-1 px-2 ${totalIndex > 100 ? 'text-green-600' : totalIndex > 0 && totalIndex < 100 ? 'text-red-600' : ''}`}>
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
        <div className="container mx-auto px-4 py-2 flex items-center justify-between">
          <NavBar />
          <AppMenu />
        </div>
        <LogoBanner />
      </header>

      <main className="container mx-auto px-4 py-4">
        {loading ? <div className="py-20"><LoadingScreen message="Jaarcijfers berekenen..." /></div> : (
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
        )}
      </main>
    </div>
  );
};

export default Jaar;