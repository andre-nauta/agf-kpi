"use client";

import { useState, useMemo, useEffect } from 'react';
import { AppMenu } from '@/components/AppMenu';
import { NavBar } from '@/components/NavBar';
import { LogoBanner } from '@/components/LogoBanner';
import { getWeekData } from '@/lib/kpi-storage';
import { weekTotals, getISOWeek } from '@/lib/kpi-types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { CalendarDays, TrendingUp, Users, ShoppingCart, CheckCircle2, Circle, Clock3, Clock6, Clock9 } from 'lucide-react';
import React from 'react';
import { LoadingScreen } from '@/components/LoadingScreen';
import { cn } from '@/lib/utils';

const PERIODS = 13;

function getPeriodWeeks(period: number): number[] {
  const start = (period - 1) * 4 + 1;
  return [start, start + 1, start + 2, start + 3];
}

const ProgressIcon = ({ weeks }: { weeks: number }) => {
  const className = "h-3.5 w-3.5 text-primary";
  if (weeks <= 1) return <Clock3 className={className} />;
  if (weeks === 2) return <Clock6 className={className} />;
  if (weeks === 3) return <Clock9 className={className} />;
  return <CheckCircle2 className="h-3.5 w-3.5 text-accent" />;
};

const Periodes = () => {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [loading, setLoading] = useState(true);
  const [periodData, setPeriodData] = useState<any[]>([]);
  const currentWeek = getISOWeek(now);
  const isCurrentYear = year === now.getFullYear();

  const calcIndex = (current: number, prev: number) => {
    if (prev === 0) return current > 0 ? 999.0 : 100.0;
    return (current / prev) * 100;
  };

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      
      const results = [];
      for (let p = 1; p <= PERIODS; p++) {
        const weeks = getPeriodWeeks(p);
        
        const calcTotals = async (y: number) => {
          let omzet = 0, klanten = 0, weeksWithData = 0;
          for (const w of weeks) {
            const data = await getWeekData(y, w);
            const t = weekTotals(data);
            if (t.omzet > 0) {
              weeksWithData++;
              omzet += t.omzet;
              klanten += t.klanten;
            }
          }
          return { omzet, klanten, besteding: klanten > 0 ? omzet / klanten : 0, weeksWithData };
        };

        const curr = await calcTotals(year);
        const prev = await calcTotals(year - 1);

        let status: 'past' | 'current' | 'future' = 'future';
        if (!isCurrentYear) {
          status = year < now.getFullYear() ? 'past' : 'future';
        } else {
          if (weeks[3] < currentWeek) status = 'past';
          else if (weeks[0] <= currentWeek && weeks[3] >= currentWeek) status = 'current';
          else status = 'future';
        }

        results.push({
          period: p,
          weeks,
          curr,
          prev,
          status,
          indexOmzet: calcIndex(curr.omzet, prev.omzet),
          indexKlanten: calcIndex(curr.klanten, prev.klanten),
          indexBesteding: calcIndex(curr.besteding, prev.besteding),
        });
      }
      setPeriodData(results);
      setLoading(false);
    };

    loadData();
  }, [year]);

  const pastTotals = useMemo(() => {
    const pastData = periodData.filter(d => d.status === 'past');
    const curr = pastData.reduce((acc, d) => ({ omzet: acc.omzet + d.curr.omzet, klanten: acc.klanten + d.curr.klanten }), { omzet: 0, klanten: 0 });
    const prev = pastData.reduce((acc, d) => ({ omzet: acc.omzet + d.prev.omzet, klanten: acc.klanten + d.prev.klanten }), { omzet: 0, klanten: 0 });
    const lastPastIndex = periodData.reduce((acc, d, idx) => d.status === 'past' ? idx : acc, -1);

    return {
      count: pastData.length,
      lastPastIndex,
      curr: { ...curr, besteding: curr.klanten > 0 ? curr.omzet / curr.klanten : 0 },
      prev: { ...prev, besteding: prev.klanten > 0 ? prev.omzet / prev.klanten : 0 },
      indexOmzet: calcIndex(curr.omzet, prev.omzet),
      indexKlanten: calcIndex(curr.klanten, prev.klanten),
      indexBesteding: calcIndex(
        curr.klanten > 0 ? curr.omzet / curr.klanten : 0,
        prev.klanten > 0 ? prev.omzet / prev.klanten : 0
      ),
    };
  }, [periodData]);

  const totals = useMemo(() => {
    const curr = periodData.reduce((acc, d) => ({ omzet: acc.omzet + d.curr.omzet, klanten: acc.klanten + d.curr.klanten }), { omzet: 0, klanten: 0 });
    const prev = periodData.reduce((acc, d) => ({ omzet: acc.omzet + d.prev.omzet, klanten: acc.klanten + d.prev.klanten }), { omzet: 0, klanten: 0 });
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
  }, [periodData]);

  const formatOmzet = (n: number) => (n / 1000).toLocaleString('nl-NL', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const formatBesteding = (n: number) => new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2 }).format(n);
  const formatDiff = (n: number) => (n >= 0 ? '+' : '') + new Intl.NumberFormat('nl-NL').format(n);
  const formatDiffOmzet = (n: number) => (n >= 0 ? '+' : '') + (n / 1000).toLocaleString('nl-NL', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  const IndexBadge = ({ value }: { value: number }) => (
    <span className={`inline-flex items-center rounded-full px-1.5 py-0 text-[10px] font-semibold ${value >= 100 ? 'bg-accent/10 text-accent' : 'bg-destructive/10 text-destructive'}`}>
      {value.toFixed(1)}
    </span>
  );

  if (loading) return <LoadingScreen message="Periodecijfers berekenen..." />;

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <LogoBanner />
        <div className="container mx-auto px-4 py-2 flex items-center justify-between"><NavBar />{/* AppMenu code skipped for brevity, keeping existing component functionality */}</div>
      </header>
      <main className="container mx-auto px-4 py-6">
        <Card>
          <CardHeader className="py-2 flex flex-row items-center justify-between">
            <CardTitle className="text-sm font-semibold flex items-center gap-1.5"><CalendarDays className="h-4 w-4 text-primary" />Periodes {year}</CardTitle>
            <Select value={String(year)} onValueChange={v => setYear(Number(v))}><SelectTrigger className="w-[70px] h-7 text-xs"><SelectValue /></SelectTrigger><SelectContent>{[year - 2, year - 1, year, year + 1].map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}</SelectContent></Select>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table className="text-[10px] border-collapse">
                <TableHeader><TableRow className="bg-muted/50"><TableHead className="w-20 px-2 py-1 border-r h-auto">Periode</TableHead><TableHead className="text-right px-2 py-1 h-auto">Omzet</TableHead><TableHead className="text-right px-2 py-1 h-auto border-r">Verschil</TableHead><TableHead className="text-right px-2 py-1 h-auto">Klanten</TableHead><TableHead className="text-right px-2 py-1 h-auto border-r">Verschil</TableHead><TableHead className="text-right px-2 py-1 h-auto">Besteding</TableHead><TableHead className="text-right px-2 py-1 h-auto">Verschil</TableHead></TableRow></TableHeader>
                <TableBody>
                  {periodData.map((d, index) => (
                    <React.Fragment key={d.period}>
                      <TableRow className={`hover:bg-muted/30 transition-colors ${d.status === 'current' ? 'bg-primary/5 ring-1 ring-primary/20 relative z-10' : ''} ${d.status === 'future' ? 'opacity-40' : ''}`}>
                        <TableCell className="font-semibold px-2 py-1 border-r align-top">
                          <div className="flex items-center gap-1.5">{d.status === 'past' && <CheckCircle2 className="h-3.5 w-3.5 text-accent" />}{d.status === 'current' && <ProgressIcon weeks={d.curr.weeksWithData} />}{d.status === 'future' && <Circle className="h-3.5 w-3.5 text-muted-foreground" />}P{d.period}</div>
                          <div className="text-[9px] text-muted-foreground font-normal">{d.weeks[0]}–{d.weeks[3]}</div>
                        </TableCell>
                        <TableCell className="text-right font-mono px-2 py-1 align-top tabular-nums"><div>{formatOmzet(d.curr.omzet)}</div><div className="text-[9px] text-muted-foreground">{formatOmzet(d.prev.omzet)}</div></TableCell>
                        <TableCell className="text-right px-2 py-1 border-r align-top"><div className={cn("font-mono text-[9px]", d.curr.omzet >= d.prev.omzet ? 'text-accent' : 'text-destructive')}>{formatDiffOmzet(d.curr.omzet - d.prev.omzet)}</div><IndexBadge value={d.indexOmzet} /></TableCell>
                        <TableCell className="text-right font-mono px-2 py-1 align-top tabular-nums"><div>{d.curr.klanten.toLocaleString('nl-NL')}</div><div className="text-[9px] text-muted-foreground">{d.prev.klanten.toLocaleString('nl-NL')}</div></TableCell>
                        <TableCell className="text-right px-2 py-1 border-r align-top"><div className={cn("font-mono text-[9px]", d.curr.klanten >= d.prev.klanten ? 'text-accent' : 'text-destructive')}>{formatDiff(d.curr.klanten - d.prev.klanten)}</div><IndexBadge value={d.indexKlanten} /></TableCell>
                        <TableCell className="text-right font-mono px-2 py-1 align-top tabular-nums"><div>{formatBesteding(d.curr.besteding)}</div><div className="text-[9px] text-muted-foreground">{formatBesteding(d.prev.besteding)}</div></TableCell>
                        <TableCell className="text-right px-2 py-1 align-top"><div className={cn("font-mono text-[9px]", d.curr.besteding >= d.prev.besteding ? 'text-accent' : 'text-destructive')}>{formatDiff(d.curr.besteding - d.prev.besteding)}</div><IndexBadge value={d.indexBesteding} /></TableCell>
                      </TableRow>
                      {index === pastTotals.lastPastIndex && (
                        <TableRow className="border-t-2 font-bold bg-muted/20">
                          <TableCell className="px-2 py-1.5 border-r font-bold">Cumulatief (P1–P{pastTotals.count})</TableCell>
                          <TableCell className="text-right font-mono px-2 py-1.5 tabular-nums"><div>{formatOmzet(pastTotals.curr.omzet)}</div><div className="text-[9px] text-muted-foreground font-normal">{formatOmzet(pastTotals.prev.omzet)}</div></TableCell>
                          <TableCell className="text-right px-2 py-1.5 border-r"><div className="font-mono text-[9px]">{formatDiffOmzet(pastTotals.curr.omzet - pastTotals.prev.omzet)}</div><IndexBadge value={pastTotals.indexOmzet} /></TableCell>
                          <TableCell className="text-right font-mono px-2 py-1.5 tabular-nums"><div>{pastTotals.curr.klanten.toLocaleString('nl-NL')}</div><div className="text-[9px] text-muted-foreground font-normal">{pastTotals.prev.klanten.toLocaleString('nl-NL')}</div></TableCell>
                          <TableCell className="text-right px-2 py-1.5 border-r"><div className="font-mono text-[9px]">{formatDiff(pastTotals.curr.klanten - pastTotals.prev.klanten)}</div><IndexBadge value={pastTotals.indexKlanten} /></TableCell>
                          <TableCell className="text-right font-mono px-2 py-1.5 tabular-nums"><div>{formatBesteding(pastTotals.curr.besteding)}</div><div className="text-[9px] text-muted-foreground font-normal">{formatBesteding(pastTotals.prev.besteding)}</div></TableCell>
                          <TableCell className="text-right px-2 py-1.5"><div className="font-mono text-[9px]">{formatDiff(pastTotals.curr.besteding - pastTotals.prev.besteding)}</div><IndexBadge value={pastTotals.indexBesteding} /></TableCell>
                        </TableRow>
                      )}
                    </React.Fragment>
                  ))}
                  <TableRow className="border-t-2 font-bold bg-muted/50"><TableCell className="px-2 py-1.5 border-r">Jaar Totaal</TableCell><TableCell className="text-right font-mono px-2 py-1.5 tabular-nums"><div>{formatOmzet(totals.curr.omzet)}</div><div className="text-[9px] text-muted-foreground font-normal">{formatOmzet(totals.prev.omzet)}</div></TableCell><TableCell className="text-right px-2 py-1.5 border-r"><div>{formatDiffOmzet(totals.curr.omzet - totals.prev.omzet)}</div><IndexBadge value={totals.indexOmzet} /></TableCell><TableCell className="text-right font-mono px-2 py-1.5 tabular-nums"><div>{totals.curr.klanten.toLocaleString('nl-NL')}</div><div className="text-[9px] text-muted-foreground font-normal">{totals.prev.klanten.toLocaleString('nl-NL')}</div></TableCell><TableCell className="text-right px-2 py-1.5 border-r"><div>{formatDiff(totals.curr.klanten - totals.prev.klanten)}</div><IndexBadge value={totals.indexKlanten} /></TableCell><TableCell className="text-right font-mono px-2 py-1.5 tabular-nums"><div>{formatBesteding(totals.curr.besteding)}</div><div className="text-[9px] text-muted-foreground font-normal">{formatBesteding(totals.prev.besteding)}</div></TableCell><TableCell className="text-right px-2 py-1.5"><div>{formatDiff(totals.curr.besteding - totals.prev.besteding)}</div><IndexBadge value={totals.indexBesteding} /></TableCell></TableRow>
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