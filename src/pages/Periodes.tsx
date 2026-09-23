import React, { useState, useMemo } from 'react';
import { Header } from '@/components/Header';
import { getWeekData } from '@/lib/kpi-storage';
import { weekTotals, getISOWeek } from '@/lib/kpi-types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { CalendarDays, TrendingUp, Users, ShoppingCart, CheckCircle2, Circle, Clock3, Clock6, Clock9, AlertTriangle, Percent, CheckSquare, Square } from 'lucide-react';
import { cn } from '@/lib/utils';

const PERIODS = 13;

// Returns weeks array for a given period
function getPeriodWeeks(period: number): number[] {
  const start = (period - 1) * 4 + 1;
  return [start, start + 1, start + 2, start + 3];
}

// Calculate totals per 4-week period
function calcPeriodTotals(year: number, period: number) {
  const weeks = getPeriodWeeks(period);
  let omzet = 0;
  let klanten = 0;
  let dervingEuro = 0;
  let weeksWithData = 0;
  
  for (const w of weeks) {
    const data = getWeekData(year, w);
    const t = weekTotals(data);
    if (t.omzet > 0) {
      weeksWithData++;
      omzet += t.omzet;
      klanten += t.klanten;
      dervingEuro += t.dervingEuro ?? 0;
    }
  }
  
  return {
    omzet, 
    klanten, 
    besteding: klanten > 0 ? omzet / klanten : 0,
    dervingEuro,
    dervingPercentage: omzet > 0 ? (dervingEuro / omzet) * 100 : 0,
    weeksWithData
  };
}

// Icon representing period data completeness
const ProgressIcon = ({ weeks }: { weeks: number }) => {
  const className = "h-3 w-3 text-primary";
  if (weeks <= 1) return <Clock3 className={className} />;
  if (weeks === 2) return <Clock6 className={className} />;
  if (weeks === 3) return <Clock9 className={className} />;
  return <CheckCircle2 className="h-3 w-3 text-accent" />;
};

const Periodes = () => {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [showOnlyDiff, setShowOnlyDiff] = useState(false);
  const [selectedPeriods, setSelectedPeriods] = useState<Set<number>>(new Set());
  const currentWeek = getISOWeek(now);
  const isCurrentYear = year === now.getFullYear();

  const togglePeriod = (period: number) => {
    setSelectedPeriods(prev => {
      const next = new Set(prev);
      if (next.has(period)) {
        next.delete(period);
      } else {
        next.add(period);
      }
      return next;
    });
  };

  const clearAllPeriods = () => {
    setSelectedPeriods(new Set());
  };

  const formatOmzet = (n: number) =>
    (n / 1000).toLocaleString('nl-NL', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  const formatBesteding = (n: number) =>
    new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);

  const formatDervingEuro = (n: number) =>
    new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR', minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(n);

  const formatDervingPercentage = (n: number) =>
    `${n.toFixed(2).replace('.', ',')}%`;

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

  const formatDiffDervingEuro = (n: number) => {
    const prefix = n > 0 ? '+' : '';
    return prefix + new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR', minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(n);
  };

  const formatDiffDervingPercentage = (n: number) => {
    const prefix = n > 0 ? '+' : '';
    return prefix + n.toFixed(2).replace('.', ',') + '%';
  };

  const data = useMemo(() => {
    return Array.from({ length: PERIODS }, (_, i) => {
      const period = i + 1;
      const weeks = getPeriodWeeks(period);
      const curr = calcPeriodTotals(year, period);
      const prev = calcPeriodTotals(year - 1, period);
      
      let status: 'past' | 'current' | 'future' = 'future';
      if (!isCurrentYear) {
        status = year < now.getFullYear() ? 'past' : 'future';
      } else {
        if (weeks[3] < currentWeek) status = 'past';
        else if (weeks[0] <= currentWeek && weeks[3] >= currentWeek) status = 'current';
        else status = 'future';
      }

      return {
        period,
        weeks,
        curr,
        prev,
        status,
        indexOmzet: calcIndex(curr.omzet, prev.omzet),
        indexKlanten: calcIndex(curr.klanten, prev.klanten),
        indexBesteding: calcIndex(curr.besteding, prev.besteding),
        indexDervingEuro: calcIndex(curr.dervingEuro, prev.dervingEuro),
        indexDervingPct: calcIndex(curr.dervingPercentage, prev.dervingPercentage),
      };
    });
  }, [year, currentWeek]);

  const selectAllPeriods = () => {
    setSelectedPeriods(new Set(data.map(d => d.period)));
  };

  // Calculate totals for selected periods only
  const selectedTotals = useMemo(() => {
    const selectedData = data.filter(d => selectedPeriods.has(d.period));
    const curr = selectedData.reduce((acc, d) => ({ 
      omzet: acc.omzet + d.curr.omzet, 
      klanten: acc.klanten + d.curr.klanten,
      dervingEuro: acc.dervingEuro + d.curr.dervingEuro
    }), { omzet: 0, klanten: 0, dervingEuro: 0 });
    
    const prev = selectedData.reduce((acc, d) => ({ 
      omzet: acc.omzet + d.prev.omzet, 
      klanten: acc.klanten + d.prev.klanten,
      dervingEuro: acc.dervingEuro + d.prev.dervingEuro
    }), { omzet: 0, klanten: 0, dervingEuro: 0 });

    const currBesteding = curr.klanten > 0 ? curr.omzet / curr.klanten : 0;
    const prevBesteding = prev.klanten > 0 ? prev.omzet / prev.klanten : 0;
    const currDervPct = curr.omzet > 0 ? (curr.dervingEuro / curr.omzet) * 100 : 0;
    const prevDervPct = prev.omzet > 0 ? (prev.dervingEuro / prev.omzet) * 100 : 0;

    return {
      count: selectedData.length,
      curr: { ...curr, besteding: currBesteding, dervingPercentage: currDervPct },
      prev: { ...prev, besteding: prevBesteding, dervingPercentage: prevDervPct },
      indexOmzet: calcIndex(curr.omzet, prev.omzet),
      indexKlanten: calcIndex(curr.klanten, prev.klanten),
      indexBesteding: calcIndex(currBesteding, prevBesteding),
      indexDervingEuro: calcIndex(curr.dervingEuro, prev.dervingEuro),
      indexDervingPct: calcIndex(currDervPct, prevDervPct),
    };
  }, [data, selectedPeriods]);

  // Actual Year-To-Date (YTD) totals calculated only for weeks of the current year that contain data
  const ytdTotals = useMemo(() => {
    let activeWeeks: number[] = [];
    for (let w = 1; w <= 53; w++) {
      const wData = getWeekData(year, w);
      const t = weekTotals(wData);
      if (t.omzet > 0) {
        activeWeeks.push(w);
      }
    }

    let currOmzet = 0;
    let currKlanten = 0;
    let currDervingEuro = 0;
    
    let prevOmzet = 0;
    let prevKlanten = 0;
    let prevDervingEuro = 0;

    for (const w of activeWeeks) {
      const currData = getWeekData(year, w);
      const prevData = getWeekData(year - 1, w);
      const ct = weekTotals(currData);
      const pt = weekTotals(prevData);

      currOmzet += ct.omzet;
      currKlanten += ct.klanten;
      currDervingEuro += ct.dervingEuro ?? 0;

      prevOmzet += pt.omzet;
      prevKlanten += pt.klanten;
      prevDervingEuro += pt.dervingEuro ?? 0;
    }

    const currBesteding = currKlanten > 0 ? currOmzet / currKlanten : 0;
    const prevBesteding = prevKlanten > 0 ? prevOmzet / prevKlanten : 0;
    const currDervPct = currOmzet > 0 ? (currDervingEuro / currOmzet) * 100 : 0;
    const prevDervPct = prevOmzet > 0 ? (prevDervingEuro / prevOmzet) * 100 : 0;

    return {
      weeksCount: activeWeeks.length,
      maxWeek: activeWeeks.length > 0 ? Math.max(...activeWeeks) : 0,
      curr: { omzet: currOmzet, klanten: currKlanten, besteding: currBesteding, dervingEuro: currDervingEuro, dervingPercentage: currDervPct },
      prev: { omzet: prevOmzet, klanten: prevKlanten, besteding: prevBesteding, dervingEuro: prevDervingEuro, dervingPercentage: prevDervPct },
      indexOmzet: calcIndex(currOmzet, prevOmzet),
      indexKlanten: calcIndex(currKlanten, prevKlanten),
      indexBesteding: calcIndex(currBesteding, prevBesteding),
      indexDervingEuro: calcIndex(currDervingEuro, prevDervingEuro),
      indexDervingPct: calcIndex(currDervPct, prevDervPct),
    };
  }, [year]);

  const pastTotals = useMemo(() => {
    const pastData = data.filter(d => d.status === 'past');
    const curr = pastData.reduce((acc, d) => ({ 
      omzet: acc.omzet + d.curr.omzet, 
      klanten: acc.klanten + d.curr.klanten,
      dervingEuro: acc.dervingEuro + d.curr.dervingEuro
    }), { omzet: 0, klanten: 0, dervingEuro: 0 });
    
    const prev = pastData.reduce((acc, d) => ({ 
      omzet: acc.omzet + d.prev.omzet, 
      klanten: acc.klanten + d.prev.klanten,
      dervingEuro: acc.dervingEuro + d.prev.dervingEuro
    }), { omzet: 0, klanten: 0, dervingEuro: 0 });
    
    const lastPastIndex = data.reduce((acc, d, idx) => d.status === 'past' ? idx : acc, -1);

    const currBesteding = curr.klanten > 0 ? curr.omzet / curr.klanten : 0;
    const prevBesteding = prev.klanten > 0 ? prev.omzet / prev.klanten : 0;
    const currDervPct = curr.omzet > 0 ? (curr.dervingEuro / curr.omzet) * 100 : 0;
    const prevDervPct = prev.omzet > 0 ? (prev.dervingEuro / prev.omzet) * 100 : 0;

    return {
      count: pastData.length,
      lastPastIndex,
      curr: { ...curr, besteding: currBesteding, dervingPercentage: currDervPct },
      prev: { ...prev, besteding: prevBesteding, dervingPercentage: prevDervPct },
      indexOmzet: calcIndex(curr.omzet, prev.omzet),
      indexKlanten: calcIndex(curr.klanten, prev.klanten),
      indexBesteding: calcIndex(currBesteding, prevBesteding),
      indexDervingEuro: calcIndex(curr.dervingEuro, prev.dervingEuro),
      indexDervingPct: calcIndex(currDervPct, prevDervPct),
    };
  }, [data]);

  const totals = useMemo(() => {
    const curr = data.reduce((acc, d) => ({ 
      omzet: acc.omzet + d.curr.omzet, 
      klanten: acc.klanten + d.curr.klanten,
      dervingEuro: acc.dervingEuro + d.curr.dervingEuro
    }), { omzet: 0, klanten: 0, dervingEuro: 0 });
    
    const prev = data.reduce((acc, d) => ({ 
      omzet: acc.omzet + d.prev.omzet, 
      klanten: acc.klanten + d.prev.klanten,
      dervingEuro: acc.dervingEuro + d.prev.dervingEuro
    }), { omzet: 0, klanten: 0, dervingEuro: 0 });

    const currBesteding = curr.klanten > 0 ? curr.omzet / curr.klanten : 0;
    const prevBesteding = prev.klanten > 0 ? prev.omzet / prev.klanten : 0;
    const currDervPct = curr.omzet > 0 ? (curr.dervingEuro / curr.omzet) * 100 : 0;
    const prevDervPct = prev.omzet > 0 ? (prev.dervingEuro / prev.omzet) * 100 : 0;

    return {
      curr: { ...curr, besteding: currBesteding, dervingPercentage: currDervPct },
      prev: { ...prev, besteding: prevBesteding, dervingPercentage: prevDervPct },
      indexOmzet: calcIndex(curr.omzet, prev.omzet),
      indexKlanten: calcIndex(curr.klanten, prev.klanten),
      indexBesteding: calcIndex(currBesteding, prevBesteding),
      indexDervingEuro: calcIndex(curr.dervingEuro, prev.dervingEuro),
      indexDervingPct: calcIndex(currDervPct, prevDervPct),
    };
  }, [data]);

  const IndexBadge = ({ value, inverse = false }: { value: number; inverse?: boolean }) => {
    const isGood = inverse ? value <= 100 : value >= 100;
    return (
      <span className={cn(
        "inline-flex items-center rounded px-1 py-0 text-[8.5px] font-sans font-bold mt-0.5 whitespace-nowrap",
        isGood ? 'bg-accent/10 text-accent' : 'bg-destructive/10 text-destructive'
      )}>
        {value.toFixed(1)}
      </span>
    );
  };

  const DiffCell = ({ value, type }: { value: number; type?: 'omzet' | 'besteding' | 'dervingEuro' | 'dervingPct' }) => {
    let colorClass = 'text-muted-foreground';
    if (value > 0) {
      colorClass = (type === 'dervingEuro' || type === 'dervingPct') ? 'text-destructive font-semibold' : 'text-accent font-semibold';
    } else if (value < 0) {
      colorClass = (type === 'dervingEuro' || type === 'dervingPct') ? 'text-accent font-semibold' : 'text-destructive font-semibold';
    }

    let text = '';
    if (type === 'omzet') text = formatDiffOmzet(value);
    else if (type === 'besteding') text = formatDiffBesteding(value);
    else if (type === 'dervingEuro') text = formatDiffDervingEuro(value);
    else if (type === 'dervingPct') text = formatDiffDervingPercentage(value);
    else text = formatDiff(value);

    return (
      <span className={cn("font-sans text-[8.5px] whitespace-nowrap", colorClass)}>
              {text}
            </span>
    );
  };

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main className="max-w-4xl mx-auto p-2 space-y-3">
        <Card className="border shadow-none overflow-hidden w-fit mx-auto">
          <CardHeader className="py-1.5 px-3 flex flex-row items-center justify-between gap-6 border-b bg-muted/5">
            <CardTitle className="text-xs font-bold flex items-center gap-1.5">
              <CalendarDays className="h-3.5 w-3.5 text-primary" />Periodes {year}
            </CardTitle>
            
            <div className="flex items-center gap-4">
              {/* Checkbox to hide raw values */}
              <div className="flex items-center space-x-2 bg-background px-2 py-1 rounded border shadow-sm">
                <Checkbox
                  id="showOnlyDiff"
                  checked={showOnlyDiff}
                  onCheckedChange={(checked) => setShowOnlyDiff(!!checked)}
                />
                <Label htmlFor="showOnlyDiff" className="text-[10px] font-bold cursor-pointer select-none text-muted-foreground hover:text-foreground transition-colors">
                  Alleen verschil tonen
                </Label>
              </div>

              {/* Period selection buttons */}
              <div className="flex items-center space-x-1 bg-background px-2 py-1 rounded border shadow-sm">
                <Button variant="ghost" size="sm" className="h-5 px-1.5 text-[10px] font-bold" onClick={selectAllPeriods}>
                  Alles
                </Button>
                <Button variant="ghost" size="sm" className="h-5 px-1.5 text-[10px] font-bold" onClick={clearAllPeriods}>
                  Wissen
                </Button>
                <span className="text-[10px] text-muted-foreground">
                  {selectedPeriods.size} geselecteerd
                </span>
              </div>

              <Select value={String(year)} onValueChange={v => setYear(Number(v))}>
                <SelectTrigger className="w-[60px] h-6 text-[11px] px-1.5">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[year - 2, year - 1, year, year + 1].map(y => (
                    <SelectItem key={y} value={String(y)}>{y}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {/* Selected periods summary card */}
            {selectedPeriods.size > 0 && (
              <div className="bg-primary/5 border-primary/20 p-3 mb-2">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                  <div className="text-[10px] font-bold text-primary mb-1 md:mb-0">
                    {selectedPeriods.size} periodes geselecteerd
                  </div>
                  <div className="flex-1 space-x-4">
                    <div className="text-[9px] text-muted-foreground">
                      <strong>Omzet:</strong> {formatOmzet(selectedTotals.curr.omzet)} (vs {formatOmzet(selectedTotals.prev.omzet)})
                    </div>
                    <div className="text-[9px] text-muted-foreground">
                      <strong>Klanten:</strong> {selectedTotals.curr.klanten.toLocaleString('nl-NL')} (vs {selectedTotals.prev.klanten.toLocaleString('nl-NL')})
                    </div>
                    <div className="text-[9px] text-muted-foreground">
                      <strong>Besteding:</strong> {formatBesteding(selectedTotals.curr.besteding)} (vs {formatBesteding(selectedTotals.prev.besteding)})
                    </div>
                    <div className="text-[9px] text-muted-foreground">
                      <strong>Derving €:</strong> {formatDervingEuro(selectedTotals.curr.dervingEuro)} (vs {formatDervingEuro(selectedTotals.prev.dervingEuro)})
                    </div>
                    <div className="text-[9px] text-muted-foreground">
                      <strong>Derving %:</strong> {formatDervingPercentage(selectedTotals.curr.dervingPercentage)} (vs {formatDervingPercentage(selectedTotals.prev.dervingPercentage)})
                    </div>
                  </div>
                  <div className="text-[10px] font-bold text-primary flex gap-2">
                    <span className="bg-accent/10 text-accent px-1 rounded">{selectedTotals.indexOmzet.toFixed(1)} Omzet</span>
                    <span className="bg-accent/10 text-accent px-1 rounded">{selectedTotals.indexKlanten.toFixed(1)} Klanten</span>
                    <span className="bg-accent/10 text-accent px-1 rounded">{selectedTotals.indexBesteding.toFixed(1)} Besteding</span>
                    <span className="bg-destructive/10 text-destructive px-1 rounded">{selectedTotals.indexDervingEuro.toFixed(1)} Derving €</span>
                    <span className="bg-destructive/10 text-destructive px-1 rounded">{selectedTotals.indexDervingPct.toFixed(1)} Derving %</span>
                  </div>
                </div>
              </div>
            )}
            <div className="overflow-x-auto">
              <Table className="text-[9px] border-collapse w-auto">
                <TableHeader>
                  {/* Row 1: KPI categories with Icons */}
                  <TableRow className="bg-muted/30 border-b">
                    <TableHead className="px-1.5 py-1 border-r border-border font-bold text-foreground text-left" rowSpan={2}>
                      Periode
                    </TableHead>
                    <TableHead className="text-center px-1.5 py-1 border-r border-border" colSpan={showOnlyDiff ? 1 : 2}>
                      <div className="inline-flex items-center gap-1 text-[10px] font-bold text-foreground">
                        <TrendingUp className="h-3.5 w-3.5 text-blue-500" />
                        <span>Omzet</span>
                      </div>
                    </TableHead>
                    <TableHead className="text-center px-1.5 py-1 border-r border-border" colSpan={showOnlyDiff ? 1 : 2}>
                      <div className="inline-flex items-center gap-1 text-[10px] font-bold text-foreground">
                        <Users className="h-3.5 w-3.5 text-emerald-500" />
                        <span>Klanten</span>
                      </div>
                    </TableHead>
                    <TableHead className="text-center px-1.5 py-1 border-r border-border" colSpan={showOnlyDiff ? 1 : 2}>
                      <div className="inline-flex items-center gap-1 text-[10px] font-bold text-foreground">
                        <ShoppingCart className="h-3.5 w-3.5 text-amber-500" />
                        <span>Besteding</span>
                      </div>
                    </TableHead>
                    <TableHead className="text-center px-1.5 py-1 border-r border-border" colSpan={showOnlyDiff ? 1 : 2}>
                      <div className="inline-flex items-center gap-1 text-[10px] font-bold text-foreground">
                        <AlertTriangle className="h-3.5 w-3.5 text-destructive" />
                        <span>Derving €</span>
                      </div>
                    </TableHead>
                    <TableHead className="text-center px-1.5 py-1" colSpan={showOnlyDiff ? 1 : 2}>
                      <div className="inline-flex items-center gap-1 text-[10px] font-bold text-foreground">
                        <Percent className="h-3.5 w-3.5 text-orange-500" />
                        <span>Derving %</span>
                      </div>
                    </TableHead>
                  </TableRow>

                  {/* Row 2: Sub-headers */}
                  <TableRow className="bg-muted/10">
                    {!showOnlyDiff && <TableHead className="text-right px-1.5 py-0.5 h-auto font-bold text-muted-foreground whitespace-nowrap">Waarde</TableHead>}
                    <TableHead className="text-right px-1.5 py-0.5 h-auto border-r border-border font-bold text-muted-foreground whitespace-nowrap">Verschil</TableHead>
                    
                    {!showOnlyDiff && <TableHead className="text-right px-1.5 py-0.5 h-auto font-bold text-muted-foreground whitespace-nowrap">Waarde</TableHead>}
                    <TableHead className="text-right px-1.5 py-0.5 h-auto border-r border-border font-bold text-muted-foreground whitespace-nowrap">Verschil</TableHead>
                    
                    {!showOnlyDiff && <TableHead className="text-right px-1.5 py-0.5 h-auto font-bold text-muted-foreground whitespace-nowrap">Waarde</TableHead>}
                    <TableHead className="text-right px-1.5 py-0.5 h-auto border-r border-border font-bold text-muted-foreground whitespace-nowrap">Verschil</TableHead>
                    
                    {!showOnlyDiff && <TableHead className="text-right px-1.5 py-0.5 h-auto font-bold text-muted-foreground whitespace-nowrap">Waarde</TableHead>}
                    <TableHead className="text-right px-1.5 py-0.5 h-auto border-r border-border font-bold text-muted-foreground whitespace-nowrap">Verschil</TableHead>
                    
                    {!showOnlyDiff && <TableHead className="text-right px-1.5 py-0.5 h-auto font-bold text-muted-foreground whitespace-nowrap">Waarde</TableHead>}
                    <TableHead className="text-right px-1.5 py-0.5 h-auto font-bold text-muted-foreground whitespace-nowrap">Verschil</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.map((d, index) => (
                    <React.Fragment key={d.period}>
                      <TableRow
                        className={cn(
                          "hover:bg-muted/30 transition-colors border-b h-auto cursor-pointer",
                          selectedPeriods.has(d.period) && 'bg-primary/10 ring-1 ring-primary/20 relative z-10',
                          d.status === 'current' && !selectedPeriods.has(d.period) && 'bg-primary/5 ring-1 ring-primary/20 relative z-10',
                          d.status === 'future' && 'opacity-40 grayscale-[50%]'
                        )}
                        onClick={() => togglePeriod(d.period)}
                      >
                        <TableCell className="font-bold px-1.5 py-0.5 border-r border-border align-middle whitespace-nowrap cursor-pointer hover:bg-muted/20 transition-colors" onClick={() => togglePeriod(d.period)}>
                          <div className="flex items-center gap-0.5">
                            {selectedPeriods.has(d.period) ? (
                              <CheckSquare className="h-2.5 w-2.5 text-primary" />
                            ) : (
                              <Square className="h-2.5 w-2.5 text-muted-foreground" />
                            )}
                            {d.status === 'past' && <CheckCircle2 className="h-2.5 w-2.5 text-accent" />}
                            {d.status === 'current' && <ProgressIcon weeks={d.curr.weeksWithData} />}
                            {d.status === 'future' && <Circle className="h-2.5 w-2.5 text-muted-foreground" />}
                            <span className="leading-tight">P{d.period}</span>
                          </div>
                          <div className="text-[7.5px] text-muted-foreground font-normal leading-tight mt-0.5">
                            W{d.weeks[0]}–{d.weeks[3]}
                          </div>
                        </TableCell>
                        
                        {/* Omzet */}
                                                {!showOnlyDiff && (
                                                  <TableCell className="text-right font-sans px-1.5 py-0.5 align-middle tabular-nums whitespace-nowrap">
                                                    <div className="leading-tight font-medium">{formatOmzet(d.curr.omzet)}</div>
                                                    <div className="text-[7.5px] text-muted-foreground/65 leading-tight">{formatOmzet(d.prev.omzet)}</div>
                                                  </TableCell>
                                                )}
                        <TableCell className="text-right px-1.5 py-0.5 border-r border-border align-middle whitespace-nowrap">
                          <div className="leading-tight"><DiffCell value={d.curr.omzet - d.prev.omzet} type="omzet" /></div>
                          <div className="leading-tight mt-0.5"><IndexBadge value={d.indexOmzet} /></div>
                        </TableCell>

                        {/* Klanten */}
                                                {!showOnlyDiff && (
                                                  <TableCell className="text-right font-sans px-1.5 py-0.5 align-middle tabular-nums whitespace-nowrap">
                                                    <div className="leading-tight font-medium">{d.curr.klanten.toLocaleString('nl-NL')}</div>
                                                    <div className="text-[7.5px] text-muted-foreground/65 leading-tight">{d.prev.klanten.toLocaleString('nl-NL')}</div>
                                                  </TableCell>
                                                )}
                        <TableCell className="text-right px-1.5 py-0.5 border-r border-border align-middle whitespace-nowrap">
                          <div className="leading-tight"><DiffCell value={d.curr.klanten - d.prev.klanten} /></div>
                          <div className="leading-tight mt-0.5"><IndexBadge value={d.indexKlanten} /></div>
                        </TableCell>

                        {/* Besteding */}
                                                {!showOnlyDiff && (
                                                  <TableCell className="text-right font-sans px-1.5 py-0.5 align-middle tabular-nums whitespace-nowrap">
                                                    <div className="leading-tight font-medium">{formatBesteding(d.curr.besteding)}</div>
                                                    <div className="text-[7.5px] text-muted-foreground/65 leading-tight">{formatBesteding(d.prev.besteding)}</div>
                                                  </TableCell>
                                                )}
                        <TableCell className="text-right px-1.5 py-0.5 border-r border-border align-middle whitespace-nowrap">
                          <div className="leading-tight"><DiffCell value={d.curr.besteding - d.prev.besteding} type="besteding" /></div>
                          <div className="leading-tight mt-0.5"><IndexBadge value={d.indexBesteding} /></div>
                        </TableCell>

                        {/* Derving € */}
                                                {!showOnlyDiff && (
                                                  <TableCell className="text-right font-sans px-1.5 py-0.5 align-middle tabular-nums whitespace-nowrap">
                                                    <div className="leading-tight font-medium">{formatDervingEuro(d.curr.dervingEuro)}</div>
                                                    <div className="text-[7.5px] text-muted-foreground/65 leading-tight">{formatDervingEuro(d.prev.dervingEuro)}</div>
                                                  </TableCell>
                                                )}
                        <TableCell className="text-right px-1.5 py-0.5 border-r border-border align-middle whitespace-nowrap">
                          <div className="leading-tight"><DiffCell value={d.curr.dervingEuro - d.prev.dervingEuro} type="dervingEuro" /></div>
                          <div className="leading-tight mt-0.5"><IndexBadge value={d.indexDervingEuro} inverse /></div>
                        </TableCell>

                        {/* Derving % */}
                                                {!showOnlyDiff && (
                                                  <TableCell className="text-right font-sans px-1.5 py-0.5 align-middle tabular-nums whitespace-nowrap">
                                                    <div className="leading-tight font-medium">{formatDervingPercentage(d.curr.dervingPercentage)}</div>
                                                    <div className="text-[7.5px] text-muted-foreground/65 leading-tight">{formatDervingPercentage(d.prev.dervingPercentage)}</div>
                                                  </TableCell>
                                                )}
                        <TableCell className="text-right px-1.5 py-0.5 align-middle whitespace-nowrap">
                          <div className="leading-tight"><DiffCell value={d.curr.dervingPercentage - d.prev.dervingPercentage} type="dervingPct" /></div>
                          <div className="leading-tight mt-0.5"><IndexBadge value={d.indexDervingPct} inverse /></div>
                        </TableCell>
                      </TableRow>

                      {/* Actual Year-To-Date (YTD) Row shown directly underneath the active/current period */}
                      {d.status === 'current' && ytdTotals.weeksCount > 0 && (
                        <TableRow className="border-t border-b font-bold bg-primary/10 h-auto">
                          <TableCell className="px-1.5 py-1 border-r border-border font-bold text-primary whitespace-nowrap">
                            Actueel YTD
                            <div className="text-[7.5px] font-normal text-muted-foreground mt-0.5">W1–W{ytdTotals.maxWeek} (Actueel)</div>
                          </TableCell>
                          
                          {/* Omzet */}
                                                    {!showOnlyDiff && (
                                                      <TableCell className={`text-right font-sans px-1.5 py-1 tabular-nums whitespace-nowrap ${ytdTotals.indexOmzet >= 100 ? 'bg-accent/5' : 'bg-destructive/5'}`}>
                                                        <div className={`leading-tight font-bold ${ytdTotals.indexOmzet >= 100 ? 'text-accent' : 'text-destructive'}`}>{formatOmzet(ytdTotals.curr.omzet)}</div>
                                                        <div className="text-[7.5px] text-muted-foreground/65 leading-tight font-normal">{formatOmzet(ytdTotals.prev.omzet)}</div>
                                                      </TableCell>
                                                    )}
                          <TableCell className={`text-right px-1.5 py-1 border-r border-border whitespace-nowrap ${ytdTotals.indexOmzet >= 100 ? 'bg-accent/5' : 'bg-destructive/5'}`}>
                            <div className="leading-tight"><DiffCell value={ytdTotals.curr.omzet - ytdTotals.prev.omzet} type="omzet" /></div>
                            <div className="leading-tight mt-0.5"><IndexBadge value={ytdTotals.indexOmzet} /></div>
                          </TableCell>

                          {/* Klanten */}
                                                    {!showOnlyDiff && (
                                                      <TableCell className={`text-right font-sans px-1.5 py-1 tabular-nums whitespace-nowrap ${ytdTotals.indexKlanten >= 100 ? 'bg-accent/5' : 'bg-destructive/5'}`}>
                                                        <div className={`leading-tight font-bold ${ytdTotals.indexKlanten >= 100 ? 'text-accent' : 'text-destructive'}`}>{ytdTotals.curr.klanten.toLocaleString('nl-NL')}</div>
                                                        <div className="text-[7.5px] text-muted-foreground/65 leading-tight font-normal">{ytdTotals.prev.klanten.toLocaleString('nl-NL')}</div>
                                                      </TableCell>
                                                    )}
                          <TableCell className={`text-right px-1.5 py-1 border-r border-border whitespace-nowrap ${ytdTotals.indexKlanten >= 100 ? 'bg-accent/5' : 'bg-destructive/5'}`}>
                            <div className="leading-tight"><DiffCell value={ytdTotals.curr.klanten - ytdTotals.prev.klanten} /></div>
                            <div className="leading-tight mt-0.5"><IndexBadge value={ytdTotals.indexKlanten} /></div>
                          </TableCell>

                          {/* Besteding */}
                                                    {!showOnlyDiff && (
                                                      <TableCell className={`text-right font-sans px-1.5 py-1 tabular-nums whitespace-nowrap ${ytdTotals.indexBesteding >= 100 ? 'bg-accent/5' : 'bg-destructive/5'}`}>
                                                        <div className={`leading-tight font-bold ${ytdTotals.indexBesteding >= 100 ? 'text-accent' : 'text-destructive'}`}>{formatBesteding(ytdTotals.curr.besteding)}</div>
                                                        <div className="text-[7.5px] text-muted-foreground/65 leading-tight font-sans font-normal">{formatBesteding(ytdTotals.prev.besteding)}</div>
                                                      </TableCell>
                                                    )}
                          <TableCell className={`text-right px-1.5 py-1 border-r border-border whitespace-nowrap ${ytdTotals.indexBesteding >= 100 ? 'bg-accent/5' : 'bg-destructive/5'}`}>
                            <div className="leading-tight"><DiffCell value={ytdTotals.curr.besteding - ytdTotals.prev.besteding} type="besteding" /></div>
                            <div className="leading-tight mt-0.5"><IndexBadge value={ytdTotals.indexBesteding} /></div>
                          </TableCell>

                          {/* Derving € */}
                                                    {!showOnlyDiff && (
                                                      <TableCell className={`text-right font-sans px-1.5 py-1 tabular-nums whitespace-nowrap ${ytdTotals.indexDervingEuro <= 100 ? 'bg-accent/5' : 'bg-destructive/5'}`}>
                                                        <div className={`leading-tight font-bold ${ytdTotals.indexDervingEuro <= 100 ? 'text-accent' : 'text-destructive'}`}>{formatDervingEuro(ytdTotals.curr.dervingEuro)}</div>
                                                        <div className="text-[7.5px] text-muted-foreground/65 leading-tight font-sans font-normal">{formatDervingEuro(ytdTotals.prev.dervingEuro)}</div>
                                                      </TableCell>
                                                    )}
                          <TableCell className={`text-right px-1.5 py-1 border-r border-border whitespace-nowrap ${ytdTotals.indexDervingEuro <= 100 ? 'bg-accent/5' : 'bg-destructive/5'}`}>
                            <div className="leading-tight"><DiffCell value={ytdTotals.curr.dervingEuro - ytdTotals.prev.dervingEuro} type="dervingEuro" /></div>
                            <div className="leading-tight mt-0.5"><IndexBadge value={ytdTotals.indexDervingEuro} inverse /></div>
                          </TableCell>

                          {/* Derving % */}
                                                    {!showOnlyDiff && (
                                                      <TableCell className={`text-right font-sans px-1.5 py-1 tabular-nums whitespace-nowrap ${ytdTotals.indexDervingPct <= 100 ? 'bg-accent/5' : 'bg-destructive/5'}`}>
                                                        <div className={`leading-tight font-bold ${ytdTotals.indexDervingPct <= 100 ? 'text-accent' : 'text-destructive'}`}>{formatDervingPercentage(ytdTotals.curr.dervingPercentage)}</div>
                                                        <div className="text-[7.5px] text-muted-foreground/65 leading-tight font-sans font-normal">{formatDervingPercentage(ytdTotals.prev.dervingPercentage)}</div>
                                                      </TableCell>
                                                    )}
                          <TableCell className={`text-right px-1.5 py-1 whitespace-nowrap ${ytdTotals.indexDervingPct <= 100 ? 'bg-accent/5' : 'bg-destructive/5'}`}>
                            <div className="leading-tight"><DiffCell value={ytdTotals.curr.dervingPercentage - ytdTotals.prev.dervingPercentage} type="dervingPct" /></div>
                            <div className="leading-tight mt-0.5"><IndexBadge value={ytdTotals.indexDervingPct} inverse /></div>
                          </TableCell>
                        </TableRow>
                      )}

                      {index === pastTotals.lastPastIndex && (
                        <TableRow className="border-t border-b font-bold bg-muted/20 h-auto">
                          <TableCell className="px-1.5 py-1 border-r border-border font-bold text-foreground whitespace-nowrap">
                            Cumulatief
                            <div className="text-[7.5px] font-normal text-muted-foreground mt-0.5">P1–P{pastTotals.count}</div>
                          </TableCell>
                          
                          {/* Omzet */}
                                                    {!showOnlyDiff && (
                                                      <TableCell className={`text-right font-sans px-1.5 py-1 tabular-nums whitespace-nowrap ${pastTotals.indexOmzet >= 100 ? 'bg-accent/5' : 'bg-destructive/5'}`}>
                                                        <div className={`leading-tight font-bold ${pastTotals.indexOmzet >= 100 ? 'text-accent' : 'text-destructive'}`}>{formatOmzet(pastTotals.curr.omzet)}</div>
                                                        <div className="text-[7.5px] text-muted-foreground/65 leading-tight font-sans font-normal">{formatOmzet(pastTotals.prev.omzet)}</div>
                                                      </TableCell>
                                                    )}
                          <TableCell className={`text-right px-1.5 py-1 border-r border-border whitespace-nowrap ${pastTotals.indexOmzet >= 100 ? 'bg-accent/5' : 'bg-destructive/5'}`}>
                            <div className="leading-tight"><DiffCell value={pastTotals.curr.omzet - pastTotals.prev.omzet} type="omzet" /></div>
                            <div className="leading-tight mt-0.5"><IndexBadge value={pastTotals.indexOmzet} /></div>
                          </TableCell>

                          {/* Klanten */}
                                                    {!showOnlyDiff && (
                                                      <TableCell className={`text-right font-sans px-1.5 py-1 tabular-nums whitespace-nowrap ${pastTotals.indexKlanten >= 100 ? 'bg-accent/5' : 'bg-destructive/5'}`}>
                                                        <div className={`leading-tight font-bold ${pastTotals.indexKlanten >= 100 ? 'text-accent' : 'text-destructive'}`}>{pastTotals.curr.klanten.toLocaleString('nl-NL')}</div>
                                                        <div className="text-[7.5px] text-muted-foreground/65 leading-tight font-sans font-normal">{pastTotals.prev.klanten.toLocaleString('nl-NL')}</div>
                                                      </TableCell>
                                                    )}
                          <TableCell className={`text-right px-1.5 py-1 border-r border-border whitespace-nowrap ${pastTotals.indexKlanten >= 100 ? 'bg-accent/5' : 'bg-destructive/5'}`}>
                            <div className="leading-tight"><DiffCell value={pastTotals.curr.klanten - pastTotals.prev.klanten} /></div>
                            <div className="leading-tight mt-0.5"><IndexBadge value={pastTotals.indexKlanten} /></div>
                          </TableCell>

                          {/* Besteding */}
                                                    {!showOnlyDiff && (
                                                      <TableCell className={`text-right font-sans px-1.5 py-1 tabular-nums whitespace-nowrap ${pastTotals.indexBesteding >= 100 ? 'bg-accent/5' : 'bg-destructive/5'}`}>
                                                        <div className={`leading-tight font-bold ${pastTotals.indexBesteding >= 100 ? 'text-accent' : 'text-destructive'}`}>{formatBesteding(pastTotals.curr.besteding)}</div>
                                                        <div className="text-[7.5px] text-muted-foreground/65 leading-tight font-sans font-normal">{formatBesteding(pastTotals.prev.besteding)}</div>
                                                      </TableCell>
                                                    )}
                          <TableCell className={`text-right px-1.5 py-1 border-r border-border whitespace-nowrap ${pastTotals.indexBesteding >= 100 ? 'bg-accent/5' : 'bg-destructive/5'}`}>
                            <div className="leading-tight"><DiffCell value={pastTotals.curr.besteding - pastTotals.prev.besteding} type="besteding" /></div>
                            <div className="leading-tight mt-0.5"><IndexBadge value={pastTotals.indexBesteding} /></div>
                          </TableCell>

                          {/* Derving € */}
                                                    {!showOnlyDiff && (
                                                      <TableCell className={`text-right font-sans px-1.5 py-1 tabular-nums whitespace-nowrap ${pastTotals.indexDervingEuro <= 100 ? 'bg-accent/5' : 'bg-destructive/5'}`}>
                                                        <div className={`leading-tight font-bold ${pastTotals.indexDervingEuro <= 100 ? 'text-accent' : 'text-destructive'}`}>{formatDervingEuro(pastTotals.curr.dervingEuro)}</div>
                                                        <div className="text-[7.5px] text-muted-foreground/65 leading-tight font-sans font-normal">{formatDervingEuro(pastTotals.prev.dervingEuro)}</div>
                                                      </TableCell>
                                                    )}
                          <TableCell className={`text-right px-1.5 py-1 border-r border-border whitespace-nowrap ${pastTotals.indexDervingEuro <= 100 ? 'bg-accent/5' : 'bg-destructive/5'}`}>
                            <div className="leading-tight"><DiffCell value={pastTotals.curr.dervingEuro - pastTotals.prev.dervingEuro} type="dervingEuro" /></div>
                            <div className="leading-tight mt-0.5"><IndexBadge value={pastTotals.indexDervingEuro} inverse /></div>
                          </TableCell>

                          {/* Derving % */}
                                                    {!showOnlyDiff && (
                                                      <TableCell className={`text-right font-sans px-1.5 py-1 tabular-nums whitespace-nowrap ${pastTotals.indexDervingPct <= 100 ? 'bg-accent/5' : 'bg-destructive/5'}`}>
                                                        <div className={`leading-tight font-bold ${pastTotals.indexDervingPct <= 100 ? 'text-accent' : 'text-destructive'}`}>{formatDervingPercentage(pastTotals.curr.dervingPercentage)}</div>
                                                        <div className="text-[7.5px] text-muted-foreground/65 leading-tight font-sans font-normal">{formatDervingPercentage(pastTotals.prev.dervingPercentage)}</div>
                                                      </TableCell>
                                                    )}
                          <TableCell className={`text-right px-1.5 py-1 whitespace-nowrap ${pastTotals.indexDervingPct <= 100 ? 'bg-accent/5' : 'bg-destructive/5'}`}>
                            <div className="leading-tight"><DiffCell value={pastTotals.curr.dervingPercentage - pastTotals.prev.dervingPercentage} type="dervingPct" /></div>
                            <div className="leading-tight mt-0.5"><IndexBadge value={pastTotals.indexDervingPct} inverse /></div>
                          </TableCell>
                        </TableRow>
                      )}
                    </React.Fragment>
                  ))}

                  {/* Selected periods summary row (shown when periods are selected) */}
                  {selectedPeriods.size > 0 && (
                    <TableRow className="border-t border-b font-bold bg-primary/10 h-auto">
                      <TableCell className="px-1.5 py-1 border-r border-border font-bold text-primary whitespace-nowrap">
                        Geselecteerd
                        <div className="text-[7.5px] font-normal text-muted-foreground mt-0.5">{selectedPeriods.size} periodes</div>
                      </TableCell>
                      
                      {/* Omzet */}
                                            {!showOnlyDiff && (
                                              <TableCell className={`text-right font-sans px-1.5 py-1 tabular-nums whitespace-nowrap ${selectedTotals.indexOmzet >= 100 ? 'bg-accent/5' : 'bg-destructive/5'}`}>
                                                <div className={`leading-tight font-bold ${selectedTotals.indexOmzet >= 100 ? 'text-accent' : 'text-destructive'}`}>{formatOmzet(selectedTotals.curr.omzet)}</div>
                                                <div className="text-[7.5px] text-muted-foreground/65 leading-tight font-sans font-normal">{formatOmzet(selectedTotals.prev.omzet)}</div>
                                              </TableCell>
                                            )}
                      <TableCell className={`text-right px-1.5 py-1 border-r border-border whitespace-nowrap ${selectedTotals.indexOmzet >= 100 ? 'bg-accent/5' : 'bg-destructive/5'}`}>
                        <div className="leading-tight"><DiffCell value={selectedTotals.curr.omzet - selectedTotals.prev.omzet} type="omzet" /></div>
                        <div className="leading-tight mt-0.5"><IndexBadge value={selectedTotals.indexOmzet} /></div>
                      </TableCell>

                      {/* Klanten */}
                                            {!showOnlyDiff && (
                                              <TableCell className={`text-right font-sans px-1.5 py-1 tabular-nums whitespace-nowrap ${selectedTotals.indexKlanten >= 100 ? 'bg-accent/5' : 'bg-destructive/5'}`}>
                                                <div className={`leading-tight font-bold ${selectedTotals.indexKlanten >= 100 ? 'text-accent' : 'text-destructive'}`}>{selectedTotals.curr.klanten.toLocaleString('nl-NL')}</div>
                                                <div className="text-[7.5px] text-muted-foreground/65 leading-tight font-sans font-normal">{selectedTotals.prev.klanten.toLocaleString('nl-NL')}</div>
                                              </TableCell>
                                            )}
                      <TableCell className={`text-right px-1.5 py-1 border-r border-border whitespace-nowrap ${selectedTotals.indexKlanten >= 100 ? 'bg-accent/5' : 'bg-destructive/5'}`}>
                        <div className="leading-tight"><DiffCell value={selectedTotals.curr.klanten - selectedTotals.prev.klanten} /></div>
                        <div className="leading-tight mt-0.5"><IndexBadge value={selectedTotals.indexKlanten} /></div>
                      </TableCell>

                      {/* Besteding */}
                                            {!showOnlyDiff && (
                                              <TableCell className={`text-right font-sans px-1.5 py-1 tabular-nums whitespace-nowrap ${selectedTotals.indexBesteding >= 100 ? 'bg-accent/5' : 'bg-destructive/5'}`}>
                                                <div className={`leading-tight font-bold ${selectedTotals.indexBesteding >= 100 ? 'text-accent' : 'text-destructive'}`}>{formatBesteding(selectedTotals.curr.besteding)}</div>
                                                <div className="text-[7.5px] text-muted-foreground/65 leading-tight font-sans font-normal">{formatBesteding(selectedTotals.prev.besteding)}</div>
                                              </TableCell>
                                            )}
                      <TableCell className={`text-right px-1.5 py-1 border-r border-border whitespace-nowrap ${selectedTotals.indexBesteding >= 100 ? 'bg-accent/5' : 'bg-destructive/5'}`}>
                        <div className="leading-tight"><DiffCell value={selectedTotals.curr.besteding - selectedTotals.prev.besteding} type="besteding" /></div>
                        <div className="leading-tight mt-0.5"><IndexBadge value={selectedTotals.indexBesteding} /></div>
                      </TableCell>

                      {/* Derving € */}
                                            {!showOnlyDiff && (
                                              <TableCell className={`text-right font-sans px-1.5 py-1 tabular-nums whitespace-nowrap ${selectedTotals.indexDervingEuro <= 100 ? 'bg-accent/5' : 'bg-destructive/5'}`}>
                                                <div className={`leading-tight font-bold ${selectedTotals.indexDervingEuro <= 100 ? 'text-accent' : 'text-destructive'}`}>{formatDervingEuro(selectedTotals.curr.dervingEuro)}</div>
                                                <div className="text-[7.5px] text-muted-foreground/65 leading-tight font-sans font-normal">{formatDervingEuro(selectedTotals.prev.dervingEuro)}</div>
                                              </TableCell>
                                            )}
                      <TableCell className={`text-right px-1.5 py-1 border-r border-border whitespace-nowrap ${selectedTotals.indexDervingEuro <= 100 ? 'bg-accent/5' : 'bg-destructive/5'}`}>
                        <div className="leading-tight"><DiffCell value={selectedTotals.curr.dervingEuro - selectedTotals.prev.dervingEuro} type="dervingEuro" /></div>
                        <div className="leading-tight mt-0.5"><IndexBadge value={selectedTotals.indexDervingEuro} inverse /></div>
                      </TableCell>

                      {/* Derving % */}
                                            {!showOnlyDiff && (
                                              <TableCell className={`text-right font-sans px-1.5 py-1 tabular-nums whitespace-nowrap ${selectedTotals.indexDervingPct <= 100 ? 'bg-accent/5' : 'bg-destructive/5'}`}>
                                                <div className={`leading-tight font-bold ${selectedTotals.indexDervingPct <= 100 ? 'text-accent' : 'text-destructive'}`}>{formatDervingPercentage(selectedTotals.curr.dervingPercentage)}</div>
                                                <div className="text-[7.5px] text-muted-foreground/65 leading-tight font-sans font-normal">{formatDervingPercentage(selectedTotals.prev.dervingPercentage)}</div>
                                              </TableCell>
                                            )}
                      <TableCell className={`text-right px-1.5 py-1 whitespace-nowrap ${selectedTotals.indexDervingPct <= 100 ? 'bg-accent/5' : 'bg-destructive/5'}`}>
                        <div className="leading-tight"><DiffCell value={selectedTotals.curr.dervingPercentage - selectedTotals.prev.dervingPercentage} type="dervingPct" /></div>
                        <div className="leading-tight mt-0.5"><IndexBadge value={selectedTotals.indexDervingPct} inverse /></div>
                      </TableCell>
                    </TableRow>
                  )}

                  <TableRow className="border-t bg-muted/40 font-bold h-auto">
                    <TableCell className="px-1.5 py-1 border-r border-border font-bold whitespace-nowrap">Jaar Totaal</TableCell>
                    
                    {/* Omzet */}
                                        {!showOnlyDiff && (
                                          <TableCell className="text-right font-sans px-1.5 py-1 tabular-nums whitespace-nowrap">
                                            <div className="leading-tight font-bold">{formatOmzet(totals.curr.omzet)}</div>
                                            <div className="text-[7.5px] text-muted-foreground/65 leading-tight font-sans font-normal">{formatOmzet(totals.prev.omzet)}</div>
                                          </TableCell>
                                        )}
                    <TableCell className="text-right px-1.5 py-1 border-r border-border whitespace-nowrap">
                      <div className="leading-tight"><DiffCell value={totals.curr.omzet - totals.prev.omzet} type="omzet" /></div>
                      <div className="leading-tight mt-0.5"><IndexBadge value={totals.indexOmzet} /></div>
                    </TableCell>

                    {/* Klanten */}
                                        {!showOnlyDiff && (
                                          <TableCell className="text-right font-sans px-1.5 py-1 tabular-nums whitespace-nowrap">
                                            <div className="leading-tight font-bold">{totals.curr.klanten.toLocaleString('nl-NL')}</div>
                                            <div className="text-[7.5px] text-muted-foreground/65 leading-tight font-sans font-normal">{totals.prev.klanten.toLocaleString('nl-NL')}</div>
                                          </TableCell>
                                        )}
                    <TableCell className="text-right px-1.5 py-1 border-r border-border whitespace-nowrap">
                      <div className="leading-tight"><DiffCell value={totals.curr.klanten - totals.prev.klanten} /></div>
                      <div className="leading-tight mt-0.5"><IndexBadge value={totals.indexKlanten} /></div>
                    </TableCell>

                    {/* Besteding */}
                                        {!showOnlyDiff && (
                                          <TableCell className="text-right font-sans px-1.5 py-1 tabular-nums whitespace-nowrap">
                                            <div className="leading-tight font-bold">{formatBesteding(totals.curr.besteding)}</div>
                                            <div className="text-[7.5px] text-muted-foreground/65 leading-tight font-sans font-normal">{formatBesteding(totals.prev.besteding)}</div>
                                          </TableCell>
                                        )}
                    <TableCell className="text-right px-1.5 py-1 border-r border-border whitespace-nowrap">
                      <div className="leading-tight"><DiffCell value={totals.curr.besteding - totals.prev.besteding} type="besteding" /></div>
                      <div className="leading-tight mt-0.5"><IndexBadge value={totals.indexBesteding} /></div>
                    </TableCell>

                    {/* Derving € */}
                                        {!showOnlyDiff && (
                                          <TableCell className="text-right font-sans px-1.5 py-1 tabular-nums whitespace-nowrap">
                                            <div className="leading-tight font-bold">{formatDervingEuro(totals.curr.dervingEuro)}</div>
                                            <div className="text-[7.5px] text-muted-foreground/65 leading-tight font-sans font-normal">{formatDervingEuro(totals.prev.dervingEuro)}</div>
                                          </TableCell>
                                        )}
                    <TableCell className="text-right px-1.5 py-1 border-r border-border whitespace-nowrap">
                      <div className="leading-tight"><DiffCell value={totals.curr.dervingEuro - totals.prev.dervingEuro} type="dervingEuro" /></div>
                      <div className="leading-tight mt-0.5"><IndexBadge value={totals.indexDervingEuro} inverse /></div>
                    </TableCell>

                    {/* Derving % */}
                                        {!showOnlyDiff && (
                                          <TableCell className="text-right font-sans px-1.5 py-1 tabular-nums whitespace-nowrap">
                                            <div className="leading-tight font-bold">{formatDervingPercentage(totals.curr.dervingPercentage)}</div>
                                            <div className="text-[7.5px] text-muted-foreground/65 leading-tight font-sans font-normal">{formatDervingPercentage(totals.prev.dervingPercentage)}</div>
                                          </TableCell>
                                        )}
                    <TableCell className="text-right px-1.5 py-1">
                      <div className="leading-tight"><DiffCell value={totals.curr.dervingPercentage - totals.prev.dervingPercentage} type="dervingPct" /></div>
                      <div className="leading-tight mt-0.5"><IndexBadge value={totals.indexDervingPct} inverse /></div>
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