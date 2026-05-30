import { useState, useMemo } from 'react';
import { AppMenu } from '@/components/AppMenu';
import { NavBar } from '@/components/NavBar';
import { LogoBanner } from '@/components/LogoBanner';
import { getWeekData } from '@/lib/kpi-storage';
import { weekTotals, getISOWeek } from '@/lib/kpi-types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { CalendarDays, TrendingUp, Users, ShoppingCart, CheckCircle2, Circle, Clock3, Clock6, Clock9, AlertTriangle, Percent } from 'lucide-react';
import { cn } from '@/lib/utils';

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
  const currentWeek = getISOWeek(now);
  const isCurrentYear = year === now.getFullYear();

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
        "inline-flex items-center rounded px-1 py-0 text-[9px] font-bold mt-0.5",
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
      <span className={cn("font-mono text-[9px]", colorClass)}>
        {text}
      </span>
    );
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <LogoBanner />
        <div className="container mx-auto px-3 py-1 flex items-center justify-between">
          <NavBar />
          <AppMenu />
        </div>
      </header>

      <main className="max-w-[1280px] mx-auto p-2 sm:p-3 space-y-3">
        <Card className="border shadow-none overflow-hidden">
          <CardHeader className="py-2 px-3 flex flex-row items-center justify-between border-b">
            <CardTitle className="text-xs font-bold flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5 text-primary" />Periodes {year}</CardTitle>
            <Select value={String(year)} onValueChange={v => setYear(Number(v))}>
              <SelectTrigger className="w-[65px] h-6 text-xs">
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
              <Table className="text-[9.5px] border-collapse min-w-[850px] w-full">
                <TableHeader>
                  <TableRow className="bg-muted/50">
                    <TableHead className="w-16 px-1.5 py-1 border-r border-border h-auto">
                      <div className="font-bold text-foreground">Periode</div>
                      <div className="text-[8px] font-normal text-muted-foreground">week</div>
                    </TableHead>
                    <TableHead className="text-right px-1.5 py-1 h-auto"><span className="inline-flex items-center gap-0.5 justify-end font-bold text-foreground">Omzet</span></TableHead>
                    <TableHead className="text-right px-1.5 py-1 h-auto border-r border-border font-bold text-foreground">Verschil</TableHead>
                    <TableHead className="text-right px-1.5 py-1 h-auto"><span className="inline-flex items-center gap-0.5 justify-end font-bold text-foreground">Klanten</span></TableHead>
                    <TableHead className="text-right px-1.5 py-1 h-auto border-r border-border font-bold text-foreground">Verschil</TableHead>
                    <TableHead className="text-right px-1.5 py-1 h-auto"><span className="inline-flex items-center gap-0.5 justify-end font-bold text-foreground">Besteding</span></TableHead>
                    <TableHead className="text-right px-1.5 py-1 h-auto border-r border-border font-bold text-foreground">Verschil</TableHead>
                    <TableHead className="text-right px-1.5 py-1 h-auto"><span className="inline-flex items-center gap-0.5 justify-end font-bold text-foreground">Derving €</span></TableHead>
                    <TableHead className="text-right px-1.5 py-1 h-auto border-r border-border font-bold text-foreground">Verschil</TableHead>
                    <TableHead className="text-right px-1.5 py-1 h-auto"><span className="inline-flex items-center gap-0.5 justify-end font-bold text-foreground">Derving %</span></TableHead>
                    <TableHead className="text-right px-1.5 py-1 h-auto font-bold text-foreground">Verschil</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.map((d, index) => (
                    <React.Fragment key={d.period}>
                      <TableRow 
                        className={cn(
                          "hover:bg-muted/30 transition-colors border-b",
                          d.status === 'current' && 'bg-primary/5 ring-1 ring-primary/20 relative z-10',
                          d.status === 'future' && 'opacity-40 grayscale-[50%]'
                        )}
                      >
                        <TableCell className="font-bold px-1.5 py-0.5 border-r border-border align-middle">
                          <div className="flex items-center gap-1">
                            {d.status === 'past' && <CheckCircle2 className="h-3 w-3 text-accent" />}
                            {d.status === 'current' && <ProgressIcon weeks={d.curr.weeksWithData} />}
                            {d.status === 'future' && <Circle className="h-3 w-3 text-muted-foreground" />}
                            <span className="leading-tight">P{d.period}</span>
                          </div>
                          <div className="text-[8px] text-muted-foreground font-normal leading-tight mt-0.5">
                            {d.weeks[0]}–{d.weeks[3]}
                          </div>
                        </TableCell>
                        <TableCell className="text-right font-mono px-1.5 py-0.5 align-middle tabular-nums">
                          <div className="leading-tight font-medium">{formatOmzet(d.curr.omzet)}</div>
                          <div className="text-[8px] text-muted-foreground/60 leading-tight">{formatOmzet(d.prev.omzet)}</div>
                        </TableCell>
                        <TableCell className="text-right px-1.5 py-0.5 border-r border-border align-middle">
                          <div className="leading-tight"><DiffCell value={d.curr.omzet - d.prev.omzet} type="omzet" /></div>
                          <div className="leading-tight"><IndexBadge value={d.indexOmzet} /></div>
                        </TableCell>
                        <TableCell className="text-right font-mono px-1.5 py-0.5 align-middle tabular-nums">
                          <div className="leading-tight font-medium">{d.curr.klanten.toLocaleString('nl-NL')}</div>
                          <div className="text-[8px] text-muted-foreground/60 leading-tight">{d.prev.klanten.toLocaleString('nl-NL')}</div>
                        </TableCell>
                        <TableCell className="text-right px-1.5 py-0.5 border-r border-border align-middle">
                          <div className="leading-tight"><DiffCell value={d.curr.klanten - d.prev.klanten} /></div>
                          <div className="leading-tight"><IndexBadge value={d.indexKlanten} /></div>
                        </TableCell>
                        <TableCell className="text-right font-mono px-1.5 py-0.5 align-middle tabular-nums">
                          <div className="leading-tight font-medium">{formatBesteding(d.curr.besteding)}</div>
                          <div className="text-[8px] text-muted-foreground/60 leading-tight">{formatBesteding(d.prev.besteding)}</div>
                        </TableCell>
                        <TableCell className="text-right px-1.5 py-0.5 border-r border-border align-middle">
                          <div className="leading-tight"><DiffCell value={d.curr.besteding - d.prev.besteding} type="besteding" /></div>
                          <div className="leading-tight"><IndexBadge value={d.indexBesteding} /></div>
                        </TableCell>
                        <TableCell className="text-right font-mono px-1.5 py-0.5 align-middle tabular-nums">
                          <div className="leading-tight font-medium">{formatDervingEuro(d.curr.dervingEuro)}</div>
                          <div className="text-[8px] text-muted-foreground/60 leading-tight">{formatDervingEuro(d.prev.dervingEuro)}</div>
                        </TableCell>
                        <TableCell className="text-right px-1.5 py-0.5 border-r border-border align-middle">
                          <div className="leading-tight"><DiffCell value={d.curr.dervingEuro - d.prev.dervingEuro} type="dervingEuro" /></div>
                          <div className="leading-tight"><IndexBadge value={d.indexDervingEuro} inverse /></div>
                        </TableCell>
                        <TableCell className="text-right font-mono px-1.5 py-0.5 align-middle tabular-nums">
                          <div className="leading-tight font-medium">{formatDervingPercentage(d.curr.dervingPercentage)}</div>
                          <div className="text-[8px] text-muted-foreground/60 leading-tight">{formatDervingPercentage(d.prev.dervingPercentage)}</div>
                        </TableCell>
                        <TableCell className="text-right px-1.5 py-0.5 align-middle">
                          <div className="leading-tight"><DiffCell value={d.curr.dervingPercentage - d.prev.dervingPercentage} type="dervingPct" /></div>
                          <div className="leading-tight"><IndexBadge value={d.indexDervingPct} inverse /></div>
                        </TableCell>
                      </TableRow>

                      {index === pastTotals.lastPastIndex && (
                        <TableRow className="border-t-2 font-bold bg-muted/20">
                          <TableCell className="px-1.5 py-1 border-r border-border font-bold text-foreground">
                            Cumulatief
                            <div className="text-[8px] font-normal text-muted-foreground mt-0.5">P1–P{pastTotals.count}</div>
                          </TableCell>
                          <TableCell className={`text-right font-mono px-1.5 py-1 tabular-nums ${pastTotals.indexOmzet >= 100 ? 'bg-accent/5' : 'bg-destructive/5'}`}>
                            <div className={`leading-tight font-bold ${pastTotals.indexOmzet >= 100 ? 'text-accent' : 'text-destructive'}`}>{formatOmzet(pastTotals.curr.omzet)}</div>
                            <div className="text-[8px] text-muted-foreground/60 leading-tight font-normal">{formatOmzet(pastTotals.prev.omzet)}</div>
                          </TableCell>
                          <TableCell className={`text-right px-1.5 py-1 border-r border-border ${pastTotals.indexOmzet >= 100 ? 'bg-accent/5' : 'bg-destructive/5'}`}>
                            <div className="leading-tight"><DiffCell value={pastTotals.curr.omzet - pastTotals.prev.omzet} type="omzet" /></div>
                            <div className="leading-tight"><IndexBadge value={pastTotals.indexOmzet} /></div>
                          </TableCell>
                          <TableCell className={`text-right font-mono px-1.5 py-1 tabular-nums ${pastTotals.indexKlanten >= 100 ? 'bg-accent/5' : 'bg-destructive/5'}`}>
                            <div className={`leading-tight font-bold ${pastTotals.indexKlanten >= 100 ? 'text-accent' : 'text-destructive'}`}>{pastTotals.curr.klanten.toLocaleString('nl-NL')}</div>
                            <div className="text-[8px] text-muted-foreground/60 leading-tight font-normal">{pastTotals.prev.klanten.toLocaleString('nl-NL')}</div>
                          </TableCell>
                          <TableCell className={`text-right px-1.5 py-1 border-r border-border ${pastTotals.indexKlanten >= 100 ? 'bg-accent/5' : 'bg-destructive/5'}`}>
                            <div className="leading-tight"><DiffCell value={pastTotals.curr.klanten - pastTotals.prev.klanten} /></div>
                            <div className="leading-tight"><IndexBadge value={pastTotals.indexKlanten} /></div>
                          </TableCell>
                          <TableCell className={`text-right font-mono px-1.5 py-1 tabular-nums ${pastTotals.indexBesteding >= 100 ? 'bg-accent/5' : 'bg-destructive/5'}`}>
                            <div className={`leading-tight font-bold ${pastTotals.indexBesteding >= 100 ? 'text-accent' : 'text-destructive'}`}>{formatBesteding(pastTotals.curr.besteding)}</div>
                            <div className="text-[8px] text-muted-foreground/60 leading-tight font-normal">{formatBesteding(pastTotals.prev.besteding)}</div>
                          </TableCell>
                          <TableCell className={`text-right px-1.5 py-1 border-r border-border ${pastTotals.indexBesteding >= 100 ? 'bg-accent/5' : 'bg-destructive/5'}`}>
                            <div className="leading-tight"><DiffCell value={pastTotals.curr.besteding - pastTotals.prev.besteding} type="besteding" /></div>
                            <div className="leading-tight"><IndexBadge value={pastTotals.indexBesteding} /></div>
                          </TableCell>
                          <TableCell className={`text-right font-mono px-1.5 py-1 tabular-nums ${pastTotals.indexDervingEuro <= 100 ? 'bg-accent/5' : 'bg-destructive/5'}`}>
                            <div className={`leading-tight font-bold ${pastTotals.indexDervingEuro <= 100 ? 'text-accent' : 'text-destructive'}`}>{formatDervingEuro(pastTotals.curr.dervingEuro)}</div>
                            <div className="text-[8px] text-muted-foreground/60 leading-tight font-normal">{formatDervingEuro(pastTotals.prev.dervingEuro)}</div>
                          </TableCell>
                          <TableCell className={`text-right px-1.5 py-1 border-r border-border ${pastTotals.indexDervingEuro <= 100 ? 'bg-accent/5' : 'bg-destructive/5'}`}>
                            <div className="leading-tight"><DiffCell value={pastTotals.curr.dervingEuro - pastTotals.prev.dervingEuro} type="dervingEuro" /></div>
                            <div className="leading-tight"><IndexBadge value={pastTotals.indexDervingEuro} inverse /></div>
                          </TableCell>
                          <TableCell className={`text-right font-mono px-1.5 py-1 tabular-nums ${pastTotals.indexDervingPct <= 100 ? 'bg-accent/5' : 'bg-destructive/5'}`}>
                            <div className={`leading-tight font-bold ${pastTotals.indexDervingPct <= 100 ? 'text-accent' : 'text-destructive'}`}>{formatDervingPercentage(pastTotals.curr.dervingPercentage)}</div>
                            <div className="text-[8px] text-muted-foreground/60 leading-tight font-normal">{formatDervingPercentage(pastTotals.prev.dervingPercentage)}</div>
                          </TableCell>
                          <TableCell className={`text-right px-1.5 py-1 ${pastTotals.indexDervingPct <= 100 ? 'bg-accent/5' : 'bg-destructive/5'}`}>
                            <div className="leading-tight"><DiffCell value={pastTotals.curr.dervingPercentage - pastTotals.prev.dervingPercentage} type="dervingPct" /></div>
                            <div className="leading-tight"><IndexBadge value={pastTotals.indexDervingPct} inverse /></div>
                          </TableCell>
                        </TableRow>
                      )}
                    </React.Fragment>
                  ))}

                  <TableRow className="border-t-2 font-bold bg-muted/40">
                    <TableCell className="px-1.5 py-1 border-r border-border font-bold">Jaar Totaal</TableCell>
                    <TableCell className="text-right font-mono px-1.5 py-1 tabular-nums">
                      <div className="leading-tight font-bold">{formatOmzet(totals.curr.omzet)}</div>
                      <div className="text-[8px] text-muted-foreground/60 leading-tight font-normal">{formatOmzet(totals.prev.omzet)}</div>
                    </TableCell>
                    <TableCell className="text-right px-1.5 py-1 border-r border-border">
                      <div className="leading-tight"><DiffCell value={totals.curr.omzet - totals.prev.omzet} type="omzet" /></div>
                      <div className="leading-tight"><IndexBadge value={totals.indexOmzet} /></div>
                    </TableCell>
                    <TableCell className="text-right font-mono px-1.5 py-1 tabular-nums">
                      <div className="leading-tight font-bold">{totals.curr.klanten.toLocaleString('nl-NL')}</div>
                      <div className="text-[8px] text-muted-foreground/60 leading-tight font-normal">{totals.prev.klanten.toLocaleString('nl-NL')}</div>
                    </TableCell>
                    <TableCell className="text-right px-1.5 py-1 border-r border-border">
                      <div className="leading-tight"><DiffCell value={totals.curr.klanten - totals.prev.klanten} /></div>
                      <div className="leading-tight"><IndexBadge value={totals.indexKlanten} /></div>
                    </TableCell>
                    <TableCell className="text-right font-mono px-1.5 py-1 tabular-nums">
                      <div className="leading-tight font-bold">{formatBesteding(totals.curr.besteding)}</div>
                      <div className="text-[8px] text-muted-foreground/60 leading-tight font-normal">{formatBesteding(totals.prev.besteding)}</div>
                    </TableCell>
                    <TableCell className="text-right px-1.5 py-1 border-r border-border">
                      <div className="leading-tight"><DiffCell value={totals.curr.besteding - totals.prev.besteding} type="besteding" /></div>
                      <div className="leading-tight"><IndexBadge value={totals.indexBesteding} /></div>
                    </TableCell>
                    <TableCell className="text-right font-mono px-1.5 py-1 tabular-nums">
                      <div className="leading-tight font-bold">{formatDervingEuro(totals.curr.dervingEuro)}</div>
                      <div className="text-[8px] text-muted-foreground/60 leading-tight font-normal">{formatDervingEuro(totals.prev.dervingEuro)}</div>
                    </TableCell>
                    <TableCell className="text-right px-1.5 py-1 border-r border-border">
                      <div className="leading-tight"><DiffCell value={totals.curr.dervingEuro - totals.prev.dervingEuro} type="dervingEuro" /></div>
                      <div className="leading-tight"><IndexBadge value={totals.indexDervingEuro} inverse /></div>
                    </TableCell>
                    <TableCell className="text-right font-mono px-1.5 py-1 tabular-nums">
                      <div className="leading-tight font-bold">{formatDervingPercentage(totals.curr.dervingPercentage)}</div>
                      <div className="text-[8px] text-muted-foreground/60 leading-tight font-normal">{formatDervingPercentage(totals.prev.dervingPercentage)}</div>
                    </TableCell>
                    <TableCell className="text-right px-1.5 py-1">
                      <div className="leading-tight"><DiffCell value={totals.curr.dervingPercentage - totals.prev.dervingPercentage} type="dervingPct" /></div>
                      <div className="leading-tight"><IndexBadge value={totals.indexDervingPct} inverse /></div>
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

import React from 'react';

export default Periodes;