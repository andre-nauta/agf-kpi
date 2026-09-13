import { useState, useMemo } from 'react';
import { getWeeksInYear, weekTotals, calcBesteding } from '@/lib/kpi-types';
import { getWeekData } from '@/lib/kpi-storage';
import { Header } from '@/components/Header';
import { Button } from '@/components/ui/button';
import { Euro, Users, ShoppingCart, AlertTriangle, Percent, TrendingUp, Calendar, BarChart3 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid } from 'recharts';

type KpiType = 'omzet' | 'klanten' | 'besteding' | 'dervingEuro' | 'dervingPct';

const Jaar = () => {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [activeKpi, setActiveKpi] = useState<KpiType>('omzet');
  const [showCompare, setShowCompare] = useState(true);
  const [yDomains, setYDomains] = useState<Record<KpiType, [number, number]>>({
    omzet: [0, 1],
    klanten: [0, 1],
    besteding: [0, 1],
    dervingEuro: [0, 1],
    dervingPct: [0, 1],
  });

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

  const isWaste = (type: KpiType) => type === 'dervingEuro' || type === 'dervingPct';

  const columnStats = (values: number[]) => {
    const v = values.filter(x => x > 0);
    if (!v.length) return { min: 0, max: 0, avg: 0 };
    const sum = v.reduce((a, b) => a + b, 0);
    return { min: Math.min(...v), max: Math.max(...v), avg: sum / v.length };
  };

  const valueColor = (value: number, stats) => {
    if (value <= 0 || stats.avg === 0) return '';
    if (value < stats.avg) {
      const range = stats.avg - stats.min;
      const intensity = range > 0 ? (stats.avg - value) / range : 0;
      const gb = Math.round(255 - 135 * intensity);
      return `rgb(255, ${gb}, ${gb})`;
    } else if (value > stats.avg) {
      const range = stats.max - stats.avg;
      const intensity = range > 0 ? (value - stats.avg) / range : 0;
      const rb = Math.round(255 - 135 * intensity);
      return `rgb(${rb}, 255, ${rb})`;
    }
    return '';
  };

  const diffColor = (diff: number, maxAbs: number, waste: boolean) => {
    if (maxAbs === 0) return '';
    const intensity = Math.min(1, Math.abs(diff) / maxAbs);
    const c = Math.round(255 - 135 * intensity);
    // good KPI: diff>0 green; waste KPI: diff>0 red (more waste is bad)
    return waste
      ? diff > 0
        ? `rgb(255, ${c}, ${c})`
        : diff < 0
          ? `rgb(${c}, 255, ${c})`
          : ''
      : diff > 0
        ? `rgb(${c}, 255, ${c})`
        : diff < 0
          ? `rgb(255, ${c}, ${c})`
          : '';
  };

  const indexColor = (index: number, waste: boolean, minIdx: number, maxIdx: number) => {
    if (index <= 0 || maxIdx === minIdx) return '';
    const dev = waste ? (100 - index) : (index - 100); // positive = good
    const absDev = Math.abs(dev);
    const range = Math.max(Math.abs(minIdx - 100), Math.abs(maxIdx - 100));
    if (range === 0) return '';
    const intensity = Math.min(1, absDev / range);
    const c = Math.round(255 - 135 * intensity);
    return dev > 0
      ? waste
        ? `rgb(255, ${c}, ${c})`
        : `rgb(${c}, 255, ${c})`
      : waste
        ? `rgb(${c}, 255, ${c})`
        : `rgb(255, ${c}, ${c})`;
  };

  const kpiLabel = (kpi: KpiType) => {
    switch (kpi) {
      case 'omzet': return 'Omzet';
      case 'klanten': return 'Klanten';
      case 'besteding': return 'Besteding';
      case 'dervingEuro': return 'Derving €';
      case 'dervingPct': return 'Derving %';
    }
  };

  const chartFmt = (kpi: KpiType) => (v: number) => {
    if (kpi === 'dervingPct') return `${v.toFixed(1)}%`;
    if (kpi === 'klanten') return v.toLocaleString('nl-NL');
    return `€${v.toLocaleString('nl-NL')}`;
  };

  const niceTicks = (min: number, max: number, count = 6): number[] => {
    const range = max - min;
    if (range <= 0) return [min];
    const rawStep = range / (count - 1);
    const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
    const niceSteps = [1, 2, 2.5, 5, 10];
    const niceStep = niceSteps.find(s => s * magnitude >= rawStep)! * magnitude;
    const niceMin = Math.floor(min / niceStep) * niceStep;
    const ticks: number[] = [];
    for (let v = niceMin; v <= max + niceStep * 0.5; v += niceStep) {
      ticks.push(parseFloat(v.toFixed(10)));
    }
    return ticks.length > 1 ? ticks : [min, max];
  };

  const chartData = useMemo(() => {
    return rows.map(r => {
      const { curr, prev } = getValues(r, activeKpi);
      return { week: r.week, current: curr, previous: prev };
    });
  }, [rows, activeKpi]);

  const chartConfig = {
    current: { label: String(year), color: 'hsl(var(--primary))' },
    previous: { label: String(year - 1), color: 'hsl(var(--muted-foreground))' },
  };

  const activeValues = useMemo(() => {
    return chartData.flatMap(d => [d.current, d.previous]).filter(v => v > 0);
  }, [chartData]);

  const rawMin = activeValues.length > 0 ? Math.min(...activeValues) : 0;
  const rawMax = activeValues.length > 0 ? Math.max(...activeValues) : 1;
  const range = rawMax - rawMin || 1;
  const niceStepsArr = [1, 2, 5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000, 250000, 500000, 1e6];
  const step = niceStepsArr.find(s => range / s <= 8) || Math.ceil(range / 8);
  const defaultMin = Math.max(0, Math.floor(rawMin / step) * step);
  const defaultMax = Math.ceil(rawMax / step) * step;
  const effectiveDomain = yDomains[activeKpi] ?? [defaultMin, defaultMax];

  const renderTable = () => {
    const t = getTotals(activeKpi);
    const totalDiff = t.curr - t.prev;
    const totalIndex = t.prev !== 0 ? (t.curr / t.prev) * 100 : 0;
    const waste = isWaste(activeKpi);

    // Compute column stats for coloring
    const currValues = rows.map(r => getValues(r, activeKpi).curr).filter(v => v > 0);
    const prevValues = rows.map(r => getValues(r, activeKpi).prev).filter(v => v > 0);
    const diffValues = rows.map(r => {
      const { curr, prev } = getValues(r, activeKpi);
      return curr - prev;
    }).filter(v => v !== 0);
    const indexValues = rows.map(r => {
      const { curr, prev } = getValues(r, activeKpi);
      return prev !== 0 ? (curr / prev) * 100 : 0;
    }).filter(v => v > 0);

    const currStats = columnStats(currValues);
    const prevStats = columnStats(prevValues);
    const maxAbsDiff = diffValues.length > 0 ? Math.max(...diffValues.map(Math.abs)) : 0;
    const minIdx = indexValues.length > 0 ? Math.min(...indexValues) : 0;
    const maxIdx = indexValues.length > 0 ? Math.max(...indexValues) : 0;

    return (
      <div className="overflow-auto max-h-[calc(100vh-260px)]">
        <table className="w-full text-[10px] font-sans border-collapse table-fixed" style={{ borderSpacing: 0 }}>
          <thead>
            <tr className="border-b bg-muted/50 h-[24px]">
              <th className="px-1 py-0 text-center font-bold w-8 min-w-[32px] max-w-[32px] border-r">Wk</th>
              {showCompare && (
                <>
                  <th className="px-0 py-0 text-center font-bold w-[32px] min-w-[32px] max-w-[32px] border-r">{year - 1}</th>
                  <th className="px-0 py-0 text-center font-bold w-[32px] min-w-[32px] max-w-[32px] border-r">{year}</th>
                  <th className="px-0 py-0 text-center font-bold">Verschil</th>
                  <th className="px-0 py-0 text-center font-bold w-14">Index</th>
                </>
              )}
              {!showCompare && (
                <th className="px-0 py-0 text-center font-bold w-[32px] min-w-[32px] max-w-[32px]">{year}</th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const { prev, curr } = getValues(row, activeKpi);
              const diff = curr - prev;
              const index = prev !== 0 ? (curr / prev) * 100 : 0;
              const hasData = prev !== 0 || curr !== 0;

              return (
                <tr key={row.week} className="border-b h-[12px]">
                  <td className="text-center font-medium py-0 px-0.5 border-r tabular-nums leading-[12px]">{row.week}</td>
                  {showCompare && (
                    <>
                      <td
                        className="text-right py-0 px-1 leading-[12px]"
                        style={{ backgroundColor: valueColor(prev, prevStats) }}
                      >
                        {hasData ? fmt(prev, activeKpi) : '-'}
                      </td>
                      <td
                        className="text-right py-0 px-1 leading-[12px]"
                        style={{ backgroundColor: valueColor(curr, currStats) }}
                      >
                        {hasData ? fmt(curr, activeKpi) : '-'}
                      </td>
                      <td
                        className={cn(
                          "text-right py-0 px-1 leading-[12px]",
                          waste
                            ? (diff > 0 ? 'text-red-600' : diff < 0 ? 'text-green-600' : '')
                            : (diff > 0 ? 'text-green-600' : diff < 0 ? 'text-red-600' : '')
                        )}
                        style={{ backgroundColor: diffColor(diff, maxAbsDiff, waste) }}
                      >
                        {hasData ? (diff > 0 ? '+' : '') + fmt(diff, activeKpi) : '-'}
                      </td>
                      <td
                        className={cn(
                          "text-right py-0 px-1 leading-[12px]",
                          waste
                            ? (index > 100 ? 'text-red-600' : index > 0 && index < 100 ? 'text-green-600' : '')
                            : (index > 100 ? 'text-green-600' : index > 0 && index < 100 ? 'text-red-600' : '')
                        )}
                        style={{ backgroundColor: indexColor(index, waste, minIdx, maxIdx) }}
                      >
                        {hasData && prev !== 0 ? index.toFixed(1) : '-'}
                      </td>
                    </>
                  )}
                  {!showCompare && (
                    <td
                      className="text-right py-0 px-1 leading-[12px]"
                      style={{ backgroundColor: valueColor(curr, currStats) }}
                    >
                      {hasData ? fmt(curr, activeKpi) : '-'}
                    </td>
                  )}
                </tr>
              );
            })}
            {showCompare && (
              <tr className="font-bold border-t h-[12px]">
                <td className="text-center py-0 px-0.5 border-r leading-[12px]">Totaal</td>
                <td
                  className="text-right py-0 px-1 leading-[12px]"
                  style={{ backgroundColor: valueColor(t.prev, prevStats) }}
                >
                  {fmt(t.prev, activeKpi)}
                </td>
                <td
                  className="text-right py-0 px-1 leading-[12px]"
                  style={{ backgroundColor: valueColor(t.curr, currStats) }}
                >
                  {fmt(t.curr, activeKpi)}
                </td>
                <td
                  className={cn(
                    "text-right py-0 px-1 leading-[12px]",
                    waste
                      ? (totalDiff > 0 ? 'text-red-600' : totalDiff < 0 ? 'text-green-600' : '')
                      : (totalDiff > 0 ? 'text-green-600' : totalDiff < 0 ? 'text-red-600' : '')
                  )}
                  style={{ backgroundColor: diffColor(totalDiff, maxAbsDiff, waste) }}
                >
                  {(totalDiff > 0 ? '+' : '') + fmt(totalDiff, activeKpi)}
                </td>
                <td
                  className={cn(
                    "text-right py-0 px-1 leading-[12px]",
                    waste
                      ? (totalIndex > 100 ? 'text-red-600' : totalIndex > 0 && totalIndex < 100 ? 'text-green-600' : '')
                      : (totalIndex > 100 ? 'text-green-600' : totalIndex > 0 && totalIndex < 100 ? 'text-red-600' : '')
                  )}
                  style={{ backgroundColor: indexColor(totalIndex, waste, minIdx, maxIdx) }}
                >
                  {t.prev !== 0 ? totalIndex.toFixed(1) : '-'}
                </td>
              </tr>
            )}
            {!showCompare && (
              <tr className="font-bold border-t h-[12px]">
                <td className="text-center py-0 px-0.5 border-r leading-[12px]">Totaal</td>
                <td
                  className="text-right py-0 px-1 leading-[12px]"
                  style={{ backgroundColor: valueColor(t.curr, currStats) }}
                >
                  {fmt(t.curr, activeKpi)}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="container mx-auto px-4 py-4 space-y-4">
        {/* Control bar like Omzet */}
        <div className="flex flex-wrap items-center gap-6 px-1">
          <div className="flex items-center space-x-2 bg-white px-3 py-1.5 rounded-md border shadow-sm">
            <Checkbox
              id="compare"
              checked={showCompare}
              onCheckedChange={setShowCompare}
            />
            <Label htmlFor="compare" className="text-xs font-bold cursor-pointer select-none">
              Vergelijk vorig jaar
            </Label>
          </div>
          <div className="flex items-center gap-2 bg-white px-3 py-1 rounded-md border shadow-sm h-[34px]">
            <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="text-[10px] font-bold uppercase text-muted-foreground mr-1">Jaar:</span>
            <Select value={String(year)} onValueChange={v => setYear(Number(v))}>
              <SelectTrigger className="h-7 w-[70px] text-xs font-bold border-none shadow-none focus:ring-0">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[year - 2, year - 1, year, year + 1].map(y => (
                  <SelectItem key={y} value={String(y)}>{y}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* KPI selector like DervingJaar mode buttons */}
        <div className="flex bg-muted p-0.5 rounded-md mb-4">
          <Button
            variant={activeKpi === 'omzet' ? 'secondary' : 'ghost'}
            size="sm"
            className="h-7 px-2.5 text-[10px] gap-1"
            onClick={() => setActiveKpi('omzet')}
          >
            <Euro className="h-3 w-3" /> Omzet
          </Button>
          <Button
            variant={activeKpi === 'klanten' ? 'secondary' : 'ghost'}
            size="sm"
            className="h-7 px-2.5 text-[10px] gap-1"
            onClick={() => setActiveKpi('klanten')}
          >
            <Users className="h-3 w-3" /> Klanten
          </Button>
          <Button
            variant={activeKpi === 'besteding' ? 'secondary' : 'ghost'}
            size="sm"
            className="h-7 px-2.5 text-[10px] gap-1"
            onClick={() => setActiveKpi('besteding')}
          >
            <ShoppingCart className="h-3 w-3" /> Besteding
          </Button>
          <Button
            variant={activeKpi === 'dervingEuro' ? 'secondary' : 'ghost'}
            size="sm"
            className="h-7 px-2.5 text-[10px] gap-1"
            onClick={() => setActiveKpi('dervingEuro')}
          >
            <AlertTriangle className="h-3 w-3" /> Derving €
          </Button>
          <Button
            variant={activeKpi === 'dervingPct' ? 'secondary' : 'ghost'}
            size="sm"
            className="h-7 px-2.5 text-[10px] gap-1"
            onClick={() => setActiveKpi('dervingPct')}
          >
            <Percent className="h-3 w-3" /> Derving %
          </Button>
        </div>

        {/* Card with header like Omzet */}
        <Card className="border shadow-sm overflow-hidden">
          <CardHeader className="py-2 px-3 bg-muted/5 border-b">
            <CardTitle className="text-xs font-bold flex items-center gap-1.5 uppercase tracking-wider">
              <TrendingUp className="h-3.5 w-3.5 text-primary" /> Jaarvergelijking: {kpiLabel(activeKpi)}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {renderTable()}
          </CardContent>
        </Card>

        {/* Trend chart like Omzet's per-day charts */}
        <Card className="border shadow-sm">
          <CardHeader className="py-2 px-3 bg-muted/5 border-b">
            <CardTitle className="text-xs font-bold flex items-center gap-1.5 uppercase tracking-wider">
              <BarChart3 className="h-3.5 w-3.5 text-primary" /> Trend: {kpiLabel(activeKpi)}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4">
            <div className="h-72 w-full">
              <ChartContainer config={chartConfig} className="h-full w-full">
                <ComposedChart
                  data={chartData}
                  margin={{ top: 10, right: 20, left: 0, bottom: 5 }}
                >
                  <CartesianGrid horizontal={true} vertical={true} strokeDasharray="3 3" />
                  <XAxis dataKey="week" type="number" domain={[1, 53]}
                    ticks={[1, 5, 9, 13, 17, 21, 25, 29, 33, 37, 41, 45, 49, 53]}
                    tick={{ fontSize: 10 }}
                    label={{ value: 'Week', position: 'bottom', fontSize: 10, offset: 0 }} />
                  <YAxis dataKey="current" type="number" domain={effectiveDomain}
                    ticks={niceTicks(effectiveDomain[0], effectiveDomain[1])}
                    tick={{ fontSize: 10 }} width={50} allowDataOverflow={true} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Bar
                    name={String(year)}
                    dataKey="current"
                    fill="hsl(var(--primary))"
                  />
                  <Line
                    name={String(year - 1)}
                    dataKey="previous"
                    type="monotone"
                    stroke="hsl(var(--muted-foreground))"
                    strokeWidth={1.5}
                    strokeDasharray="5 5"
                  />
                </ComposedChart>
              </ChartContainer>
            </div>
            <div className="mt-2 px-2 space-y-1">
              <div className="flex justify-between text-[10px] text-muted-foreground">
                <span>{chartFmt(activeKpi)(effectiveDomain[0])}</span>
                <span>Y-as bereik</span>
                <span>{chartFmt(activeKpi)(effectiveDomain[1])}</span>
              </div>
              <Slider
                min={Math.max(0, defaultMin - 2 * step)}
                max={defaultMax + 2 * step}
                step={step}
                value={[effectiveDomain[0], effectiveDomain[1]]}
                onValueChange={(val) =>
                  setYDomains(prev => ({
                    ...prev,
                    [activeKpi]: [val[0], val[1]],
                  }))}
                minStepsBetweenThumbs={1}
              />
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
};

export default Jaar;