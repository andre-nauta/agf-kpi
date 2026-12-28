import { useState, useMemo } from 'react';
import { getWeeksInYear, weekTotals, calcBesteding, DAYS } from '@/lib/kpi-types';
import { getWeekData, getAvailableYears } from '@/lib/kpi-storage';
import { Header } from '@/components/Header';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ChartContainer, ChartTooltip } from '@/components/ui/chart';
import { ComposedChart, Line, XAxis, YAxis, CartesianGrid } from 'recharts';
import {
  GitCompareArrows, Calendar, Euro, Users, ShoppingCart, AlertTriangle, Percent,
  TrendingUp, TrendingDown,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { getDateFromWeekAndDay } from '@/lib/weather-service';
import { getWeatherForDate } from '@/lib/weather-storage';
import { getTemperatureColor } from '@/lib/weather-colors-storage';
import { getEventsForWeek } from '@/lib/events-storage';
import { EventBadges } from '@/components/EventBadges';

type KpiType = 'omzet' | 'klanten' | 'besteding' | 'dervingEuro' | 'dervingPct';

const TAB_CONFIG: Record<KpiType, { label: string; icon: typeof Euro }> = {
  omzet: { label: 'Omzet', icon: Euro },
  klanten: { label: 'Klanten', icon: Users },
  besteding: { label: 'Best.', icon: ShoppingCart },
  dervingEuro: { label: 'Derv. €', icon: AlertTriangle },
  dervingPct: { label: 'Derv. %', icon: Percent },
};

const fmt = (v: number, type: KpiType) => {
  if (type === 'besteding') return `€${v.toFixed(2)}`;
  if (type === 'omzet') return `€${v.toLocaleString('nl-NL', { minimumFractionDigits: 0 })}`;
  if (type === 'dervingEuro') return `€${Math.round(v).toLocaleString('nl-NL')}`;
  if (type === 'dervingPct') return `${v.toFixed(2)}%`;
  return v.toLocaleString('nl-NL');
};

const fmtCompact = (v: number, type: KpiType) => {
  const sign = v < 0 ? '-' : '';
  const abs = Math.abs(v);
  if (type === 'omzet' || type === 'dervingEuro') {
    if (abs >= 1000) return `${sign}€${(abs / 1000).toLocaleString('nl-NL', { maximumFractionDigits: 1 })}k`;
    return `${sign}€${Math.round(abs)}`;
  }
  if (type === 'besteding') return `${sign}€${abs.toFixed(2)}`;
  if (type === 'dervingPct') return `${v.toFixed(1)}%`;
  return Math.round(abs).toLocaleString('nl-NL');
};

const fmtTick = (v: number, type: KpiType) => {
  if (type === 'omzet' || type === 'dervingEuro') {
    const abs = Math.abs(v);
    return abs >= 1000 ? `€${(abs / 1000).toLocaleString('nl-NL', { maximumFractionDigits: 1 })}k` : `€${abs}`;
  }
  if (type === 'besteding') return `€${v.toFixed(0)}`;
  if (type === 'dervingPct') return `${v.toFixed(1)}%`;
  return String(v);
};

const getStats = (values: number[]) => {
  const vs = values.filter((v) => v > 0);
  if (vs.length === 0) return { min: 0, max: 0, avg: 0 };
  const sum = vs.reduce((a, b) => a + b, 0);
  return { min: Math.min(...vs), max: Math.max(...vs), avg: sum / vs.length };
};

const getCellColor = (value: number, s: { min: number; max: number; avg: number }) => {
  if (!s || value <= 0 || s.avg === 0) return '';
  if (value < s.avg) {
    const range = s.avg - s.min;
    const intensity = range > 0 ? (s.avg - value) / range : 0;
    const gb = Math.round(255 - 135 * intensity);
    return `rgb(255, ${gb}, ${gb})`;
  } else if (value > s.avg) {
    const range = s.max - s.avg;
    const intensity = range > 0 ? (value - s.avg) / range : 0;
    const rb = Math.round(255 - 135 * intensity);
    return `rgb(${rb}, 255, ${rb})`;
  }
  return '';
};

function KpiSummaryCard({ label, icon: Icon, prev, curr, type, inverted, prevLabel, active, onClick }: {
  label: string; icon: typeof Euro; prev: number; curr: number; type: KpiType; inverted?: boolean; prevLabel: string;
  active?: boolean; onClick?: () => void;
}) {
  const idx = prev === 0 ? 0 : (curr / prev) * 100;
  const isUp = idx >= 100;
  const good = inverted ? !isUp : isUp;
  const TrendIcon = isUp ? TrendingUp : TrendingDown;
  const trendColor = good ? 'text-accent' : 'text-destructive';
  const bgClass = good ? 'bg-accent/5 border-accent/20' : 'bg-destructive/5 border-destructive/20';
  const d = curr - prev;

  return (
    <Card
      onClick={onClick}
      title={`Bekijk ${label} per week`}
      className={`relative overflow-hidden cursor-pointer select-none transition-all ${bgClass} ${
        active ? 'border-primary ring-2 ring-primary/50 shadow-md' : 'hover:border-primary/40'
      }`}
    >
      <CardContent className="p-1.5 sm:p-2">
        <div className="flex items-center gap-1">
          <Icon className="h-2.5 w-2.5 shrink-0 text-muted-foreground" />
          <p className={cn(
            "text-[8px] sm:text-[9px] font-medium uppercase tracking-wide text-muted-foreground truncate",
            active && 'text-primary font-bold'
          )}>{label}</p>
          <TrendIcon className={`h-2.5 w-2.5 sm:h-3 sm:w-3 ml-auto shrink-0 ${trendColor}`} />
        </div>
        <p
          className="text-[11px] sm:text-sm font-bold leading-tight mt-1 truncate"
          title={`${fmt(curr, type)} (${prevLabel}: ${fmt(prev, type)})`}
        >
          {fmtCompact(curr, type)}
        </p>
        <div className="flex items-center justify-between border-t mt-1 pt-0.5 sm:pt-1 gap-1">
          <span className={`text-[8px] sm:text-[10px] font-semibold truncate ${trendColor}`} title={`Verschil t.o.v. ${prevLabel}: ${(d >= 0 ? '+' : '') + fmt(d, type)}`}>
            {(d >= 0 ? '+' : '') + fmtCompact(d, type)}
          </span>
          <span className="text-[8px] sm:text-[10px] text-muted-foreground shrink-0">{idx > 0 ? idx.toFixed(0) : '-'}</span>
        </div>
      </CardContent>
    </Card>
  );
}

const Jaar = () => {
  const now = new Date();
  const availableYears = getAvailableYears();
  const yearOptions = availableYears.length > 0 ? availableYears : [now.getFullYear()];
  const [year, setYear] = useState(
    yearOptions.includes(now.getFullYear()) ? now.getFullYear() : yearOptions[yearOptions.length - 1]
  );
  const [activeTab, setActiveTab] = useState<KpiType>('omzet');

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

  const renderWeatherCell = (yr: number, wk: number) => {
    const temps = getWeatherBar(yr, wk);
    return (
      <td className="py-0 px-0.5">
        <div className="flex items-stretch h-[12px] w-[26px] mx-auto gap-0 overflow-hidden">
          {temps.map((temp, idx) => {
            const color = temp !== null ? getTemperatureColor(temp) : 'rgba(0,0,0,0.06)';
            return (
              <div key={idx} className="w-[5px] h-full" style={{ backgroundColor: color }} />
            );
          })}
        </div>
      </td>
    );
  };

  const renderWeekTooltip = ({ active, payload, label }: { active?: boolean; payload?: Array<{ dataKey?: string; value?: number }>; label?: number }) => {
    if (!active || !payload || payload.length === 0) return null;
    const cur = payload.find((p) => p.dataKey === 'curr')?.value;
    const prev = payload.find((p) => p.dataKey === 'prev')?.value;
    const type = activeTab;
    const diff = cur !== undefined && prev !== undefined ? cur - prev : undefined;
    const pct = diff !== undefined && prev && prev > 0 ? Math.round((diff / prev) * 100) : undefined;
    return (
      <div className="rounded-lg border bg-background px-2.5 py-1.5 text-xs shadow-md min-w-[150px]">
        <div className="font-semibold mb-1">Week {label}</div>
        {cur !== undefined && (
          <div className="flex justify-between gap-4">
            <span className="text-muted-foreground">{year}</span>
            <span className="font-medium tabular-nums">{fmt(cur, type)}</span>
          </div>
        )}
        {prev !== undefined && (
          <div className="flex justify-between gap-4">
            <span className="text-muted-foreground">{year - 1}</span>
            <span className="font-medium tabular-nums">{fmt(prev, type)}</span>
          </div>
        )}
        {diff !== undefined && (cur !== 0 || prev !== 0) && (
          <div className={cn(
            "flex justify-between gap-4 border-t mt-1 pt-1 font-semibold tabular-nums",
            diff > 0 ? "text-emerald-600" : diff < 0 ? "text-red-600" : "text-muted-foreground"
          )}>
            <span>Verschil</span>
            <span>
              {(diff > 0 ? '+' : '') + fmt(diff, type)}
              {pct !== undefined && ` (${pct > 0 ? '+' : ''}${pct}%)`}
            </span>
          </div>
        )}
      </div>
    );
  };

  const renderChart = (type: KpiType) => {
    const data = rows.map((r) => {
      const { prev, curr } = getValues(r, type);
      return { week: r.week, prev, curr };
    });
    const chartConfig = {
      curr: { label: String(year), color: 'hsl(var(--primary))' },
      prev: { label: String(year - 1), color: 'hsl(var(--muted-foreground))' },
    };

    return (
      <Card className="border shadow-sm">
        <CardHeader className="py-2 px-3 bg-muted/5 border-b">
          <CardTitle className="text-xs font-bold flex items-center gap-1.5 uppercase tracking-wider">
            <GitCompareArrows className="h-3.5 w-3.5 text-primary" /> {TAB_CONFIG[type].label} per week — {year} vs {year - 1}
          </CardTitle>
        </CardHeader>
        <CardContent className="pb-2 pt-3">
          <div className="h-48 w-full">
            <ChartContainer config={chartConfig} className="h-full w-full">
              <ComposedChart margin={{ top: 5, right: 10, bottom: 15, left: 5 }}>
                <CartesianGrid stroke="hsl(var(--border))" strokeOpacity={0.7} horizontal vertical strokeDasharray="3 3" />
                <XAxis dataKey="week" type="number" domain={[1, 53]}
                  ticks={[1, 5, 9, 13, 17, 21, 25, 29, 33, 37, 41, 45, 49, 53]}
                  tick={{ fontSize: 10 }}
                  label={{ value: 'Week', position: 'bottom', fontSize: 10, offset: 0 }} />
                <YAxis tick={{ fontSize: 10 }} width={55} tickFormatter={(v: number) => fmtTick(v, type)} />
                <ChartTooltip content={renderWeekTooltip} />
                <Line name={String(year - 1)} data={data} dataKey="prev" type="linear"
                  stroke="hsl(var(--muted-foreground))" strokeWidth={2} opacity={0.7} dot={false} />
                <Line name={String(year)} data={data} dataKey="curr" type="linear"
                  stroke="hsl(var(--primary))" strokeWidth={1.5} dot={false} />
              </ComposedChart>
            </ChartContainer>
          </div>
        </CardContent>
      </Card>
    );
  };

  const renderTable = (type: KpiType) => {
    const t = getTotals(type);
    const totalDiff = t.curr - t.prev;
    const totalIndex = t.prev !== 0 ? (t.curr / t.prev) * 100 : 0;
    const isWaste = type === 'dervingEuro' || type === 'dervingPct';
    const TabIcon = TAB_CONFIG[type].icon;

    const prevStats = getStats(rows.map((r) => getValues(r, type).prev));
    const currStats = getStats(rows.map((r) => getValues(r, type).curr));
    const gemDiff = currStats.avg - prevStats.avg;
    const gemIndex = prevStats.avg !== 0 ? (currStats.avg / prevStats.avg) * 100 : 0;

    return (
      <Card className="border shadow-sm overflow-hidden">
        <CardHeader className="py-2 px-3 bg-muted/5 border-b">
          <CardTitle className="text-xs font-bold flex items-center gap-1.5 uppercase tracking-wider">
            <TabIcon className="h-3.5 w-3.5 text-primary" /> {TAB_CONFIG[type].label} {year} vs {year - 1}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-[10px] font-sans border-collapse table-fixed" style={{ borderSpacing: 0 }}>
              <thead>
                <tr className="border-b bg-muted/50 h-[24px]">
                  <th className="px-1 text-center font-bold border-r w-8">Wk</th>
                  <th className="px-1 text-right font-semibold w-16">{year - 1}</th>
                  <th className="px-1 text-right font-semibold w-16">{year}</th>
                  <th className="px-1 text-right font-semibold w-16">Verschil</th>
                  <th className="px-1 text-right font-semibold w-14">Index</th>
                  <th className="px-0.5 text-center font-semibold w-[32px]" title={`Weersomstandigheden ${year - 1} (Ma t/m Za)`}>W. {String(year - 1).slice(2)}</th>
                  <th className="px-0.5 text-center font-semibold w-[32px]" title="Weersomstandigheden (Ma t/m Za)">Weer</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const { prev, curr } = getValues(row, type);
                  const diff = curr - prev;
                  const index = prev !== 0 ? (curr / prev) * 100 : 0;
                  const hasData = prev !== 0 || curr !== 0;
                  const prevWeekEvents = getEventsForWeek(year - 1, row.week);
                  const currWeekEvents = getEventsForWeek(year, row.week);

                  return (
                    <tr key={row.week} className="border-b h-[12px]">
                      <td className="px-1 text-center font-bold border-r tabular-nums leading-[12px]">{row.week}</td>
                      <td className="relative px-1 text-right leading-[12px] text-muted-foreground"
                        style={{ backgroundColor: prev > 0 ? getCellColor(prev, prevStats) : '' }}>
                        {prevWeekEvents.length > 0 && (
                          <span className="absolute left-0 top-0 h-full flex items-center pointer-events-auto">
                            <EventBadges events={prevWeekEvents} size="xs" />
                          </span>
                        )}
                        {hasData ? fmt(prev, type) : '-'}
                      </td>
                      <td className={cn(
                        "relative px-1 text-right leading-[12px] font-medium",
                        curr > 0 && curr === currStats.min ? (isWaste ? 'text-green-700 font-bold' : 'text-red-700 font-bold') : '',
                        curr > 0 && curr === currStats.max ? (isWaste ? 'text-red-700 font-bold' : 'text-green-700 font-bold') : ''
                      )}
                        style={{ backgroundColor: curr > 0 ? getCellColor(curr, currStats) : '' }}>
                        {currWeekEvents.length > 0 && (
                          <span className="absolute left-0 top-0 h-full flex items-center pointer-events-auto">
                            <EventBadges events={currWeekEvents} size="xs" />
                          </span>
                        )}
                        {hasData ? fmt(curr, type) : '-'}
                      </td>
                      <td className={cn(
                        "px-1 text-right leading-[12px] font-semibold",
                        isWaste
                          ? (diff > 0 ? 'text-red-600' : diff < 0 ? 'text-emerald-600' : '')
                          : (diff > 0 ? 'text-emerald-600' : diff < 0 ? 'text-red-600' : '')
                      )}>
                        {hasData ? (diff > 0 ? '+' : '') + fmt(diff, type) : '-'}
                      </td>
                      <td className={cn(
                        "px-1 text-right leading-[12px]",
                        isWaste
                          ? (index > 100 ? 'text-red-600' : index > 0 && index < 100 ? 'text-emerald-600' : '')
                          : (index > 100 ? 'text-emerald-600' : index > 0 && index < 100 ? 'text-red-600' : '')
                      )}>
                        {hasData && prev !== 0 ? index.toFixed(1) : '-'}
                      </td>
                      {renderWeatherCell(year - 1, row.week)}
                      {renderWeatherCell(year, row.week)}
                    </tr>
                  );
                })}
                <tr className="border-t bg-muted/30 font-semibold h-[20px]">
                  <td className="px-1 text-center border-r leading-[20px]">Gem.</td>
                  <td className="px-1 text-right leading-[20px]">{prevStats.avg > 0 ? fmt(prevStats.avg, type) : '-'}</td>
                  <td className="px-1 text-right leading-[20px]">{currStats.avg > 0 ? fmt(currStats.avg, type) : '-'}</td>
                  <td className={cn(
                    "px-1 text-right leading-[20px]",
                    isWaste
                      ? (gemDiff > 0 ? 'text-red-600' : gemDiff < 0 ? 'text-emerald-600' : '')
                      : (gemDiff > 0 ? 'text-emerald-600' : gemDiff < 0 ? 'text-red-600' : '')
                  )}>
                    {(gemDiff > 0 ? '+' : '') + fmt(gemDiff, type)}
                  </td>
                  <td className={cn(
                    "px-1 text-right leading-[20px]",
                    isWaste
                      ? (gemIndex > 100 ? 'text-red-600' : gemIndex > 0 && gemIndex < 100 ? 'text-emerald-600' : '')
                      : (gemIndex > 100 ? 'text-emerald-600' : gemIndex > 0 && gemIndex < 100 ? 'text-red-600' : '')
                  )}>
                    {prevStats.avg > 0 ? gemIndex.toFixed(1) : '-'}
                  </td>
                  <td></td>
                  <td></td>
                </tr>
                <tr className="border-t-2 bg-muted/50 font-bold h-[24px]">
                  <td className="px-1 text-center border-r leading-[24px]">Totaal</td>
                  <td className="px-1 text-right leading-[24px]">{fmt(t.prev, type)}</td>
                  <td className="px-1 text-right leading-[24px]">{fmt(t.curr, type)}</td>
                  <td className={cn(
                    "px-1 text-right leading-[24px]",
                    isWaste
                      ? (totalDiff > 0 ? 'text-red-600' : totalDiff < 0 ? 'text-emerald-600' : '')
                      : (totalDiff > 0 ? 'text-emerald-600' : totalDiff < 0 ? 'text-red-600' : '')
                  )}>
                    {(totalDiff > 0 ? '+' : '') + fmt(totalDiff, type)}
                  </td>
                  <td className={cn(
                    "px-1 text-right leading-[24px]",
                    isWaste
                      ? (totalIndex > 100 ? 'text-red-600' : totalIndex > 0 && totalIndex < 100 ? 'text-emerald-600' : '')
                      : (totalIndex > 100 ? 'text-emerald-600' : totalIndex > 0 && totalIndex < 100 ? 'text-red-600' : '')
                  )}>
                    {t.prev !== 0 ? totalIndex.toFixed(1) : '-'}
                  </td>
                  <td></td>
                  <td></td>
                </tr>
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main className="container mx-auto px-2 sm:px-4 py-4 space-y-4">
        {/* Titel + jaarselectie */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <GitCompareArrows className="h-5 w-5 text-primary" />
            <h1 className="text-base font-black">Jaarvergelijking</h1>
          </div>

          <div className="flex items-center gap-2 bg-white px-3 py-1 rounded-md border shadow-sm h-[30px]">
            <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="text-[10px] font-bold uppercase text-muted-foreground mr-1">Jaar:</span>
            <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
              <SelectTrigger className="h-7 w-[70px] text-xs font-bold border-none shadow-none focus:ring-0">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {yearOptions.map((y) => (
                  <SelectItem key={y} value={String(y)}>{y}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Menu met tapjes + KPI-cards als één geheel */}
        <div>
        <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as KpiType)} className="w-full">
          <TabsList className="flex h-8 p-0.5 w-full gap-1 sm:gap-2 rounded-b-none">
            {(Object.keys(TAB_CONFIG) as KpiType[]).map((k) => {
              const Icon = TAB_CONFIG[k].icon;
              return (
                <TabsTrigger
                  key={k}
                  value={k}
                  className="flex-1 text-[10px] sm:text-[11px] font-bold uppercase gap-1 px-1 sm:px-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" /> {TAB_CONFIG[k].label}
                </TabsTrigger>
              );
            })}
          </TabsList>
        </Tabs>

        {/* KPI-cards: jaar vs vorig jaar, klikbaar als snelkoppeling */}
        <div className="grid grid-cols-5 gap-1 sm:gap-2">
          <KpiSummaryCard label="Omzet" icon={Euro} prev={totals.prevOmzet} curr={totals.currOmzet} type="omzet" prevLabel={String(year - 1)} active={activeTab === 'omzet'} onClick={() => setActiveTab('omzet')} />
          <KpiSummaryCard label="Klanten" icon={Users} prev={totals.prevKlanten} curr={totals.currKlanten} type="klanten" prevLabel={String(year - 1)} active={activeTab === 'klanten'} onClick={() => setActiveTab('klanten')} />
          <KpiSummaryCard label="Besteding" icon={ShoppingCart} prev={totals.prevBesteding} curr={totals.currBesteding} type="besteding" prevLabel={String(year - 1)} active={activeTab === 'besteding'} onClick={() => setActiveTab('besteding')} />
          <KpiSummaryCard label="Derving €" icon={AlertTriangle} prev={totals.prevDervingEuro} curr={totals.currDervingEuro} type="dervingEuro" inverted prevLabel={String(year - 1)} active={activeTab === 'dervingEuro'} onClick={() => setActiveTab('dervingEuro')} />
          <KpiSummaryCard label="Derving %" icon={Percent} prev={totals.prevDervingPct} curr={totals.currDervingPct} type="dervingPct" inverted prevLabel={String(year - 1)} active={activeTab === 'dervingPct'} onClick={() => setActiveTab('dervingPct')} />
        </div>
        </div>

        {/* Weekgrafiek */}
        {renderChart(activeTab)}

        {/* Tabel */}
        {renderTable(activeTab)}
      </main>
    </div>
  );
};

export default Jaar;
