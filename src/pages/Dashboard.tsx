import { useState, useMemo } from 'react';
import { DAYS, DAY_LABELS, WeekData, weekTotals, calcBesteding, getWeeksInYear, getISOWeek } from '@/lib/kpi-types';
import { getYearData, getWeekData } from '@/lib/kpi-storage';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, AreaChart, Area } from 'recharts';
import { Users, ShoppingCart, Euro, ChevronLeft, ChevronRight, Home, TrendingUp, TrendingDown, Minus, CalendarDays, Layers, LineChart as LineChartIcon, GitCompareArrows, AlertTriangle, Percent } from 'lucide-react';
import { Slider } from '@/components/ui/slider';
import { AppMenu } from '@/components/AppMenu';
import { NavBar } from '@/components/NavBar';
import { LogoBanner } from '@/components/LogoBanner';

const Dashboard = () => {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [selectedWeek, setSelectedWeek] = useState(getISOWeek(now));
  const currentWeek = selectedWeek;

  const yearData = useMemo(() => getYearData(year), [year]);
  const prevYearData = useMemo(() => getYearData(year - 1), [year]);

  // Current week data (for daily charts)
  const currentWeekData = useMemo(() => getWeekData(year, currentWeek), [year, currentWeek]);

  // YTD: all weeks 1..selectedWeek
  const ytdData = useMemo(() => {
    let totalOmzet = 0, totalKlanten = 0, totalDervingEuro = 0, totalDervingPctSum = 0, dervingPctCount = 0;
    for (let w = 1; w <= currentWeek; w++) {
      const found = yearData.find(yd => yd.week === w);
      if (found) {
        const t = weekTotals(found);
        totalOmzet += t.omzet;
        totalKlanten += t.klanten;
        totalDervingEuro += t.dervingEuro;
        if (t.dervingPercentage > 0) { totalDervingPctSum += t.dervingPercentage; dervingPctCount++; }
      }
    }
    return {
      omzet: totalOmzet, klanten: totalKlanten,
      besteding: totalKlanten > 0 ? totalOmzet / totalKlanten : 0,
      dervingEuro: totalDervingEuro,
      dervingPercentage: dervingPctCount > 0 ? totalDervingPctSum / dervingPctCount : 0,
      count: currentWeek,
    };
  }, [yearData, currentWeek]);

  // Previous year same weeks (1..selectedWeek)
  const ytdPrev = useMemo(() => {
    let totalOmzet = 0, totalKlanten = 0, totalDervingEuro = 0, totalDervingPctSum = 0, dervingPctCount = 0;
    for (let w = 1; w <= currentWeek; w++) {
      const found = prevYearData.find(pw => pw.week === w);
      if (found) {
        const t = weekTotals(found);
        totalOmzet += t.omzet;
        totalKlanten += t.klanten;
        totalDervingEuro += t.dervingEuro;
        if (t.dervingPercentage > 0) { totalDervingPctSum += t.dervingPercentage; dervingPctCount++; }
      }
    }
    return {
      omzet: totalOmzet, klanten: totalKlanten,
      besteding: totalKlanten > 0 ? totalOmzet / totalKlanten : 0,
      dervingEuro: totalDervingEuro,
      dervingPercentage: dervingPctCount > 0 ? totalDervingPctSum / dervingPctCount : 0,
    };
  }, [prevYearData, currentWeek]);

  const formatCurrency = (n: number) => new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR', minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(n);
  const formatCurrency2 = (n: number) => new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);

  // Index calculation (current vs previous year) — 1 decimal
  const calcIndex = (current: number, prev: number) => {
    if (prev === 0) return current > 0 ? 999.0 : 100.0;
    return parseFloat(((current / prev) * 100).toFixed(1));
  };

  // Daily chart data for current week
  const dailyChartData = useMemo(() => {
    return DAYS.map(day => ({
      name: DAY_LABELS[day],
      omzet: currentWeekData.days[day].omzet,
      klanten: currentWeekData.days[day].klanten,
      besteding: calcBesteding(currentWeekData.days[day].omzet, currentWeekData.days[day].klanten),
    }));
  }, [currentWeekData]);

  // Weekly chart data for the year
  const buildWeeklyData = (maxWeek: number) => {
    const prevMap = new Map<number, WeekData>();
    prevYearData.forEach(w => prevMap.set(w.week, w));
    const currentMap = new Map<number, WeekData>();
    yearData.forEach(w => currentMap.set(w.week, w));

    return Array.from({ length: maxWeek }, (_, i) => {
      const w = i + 1;
      const curr = currentMap.get(w);
      const prev = prevMap.get(w);
      const ct = curr ? weekTotals(curr) : { omzet: 0, klanten: 0, besteding: 0, dervingEuro: 0, dervingPercentage: 0 };
      const pt = prev ? weekTotals(prev) : { omzet: 0, klanten: 0, besteding: 0, dervingEuro: 0, dervingPercentage: 0 };

      const dayBreakdown: Record<string, number> = {};
      const dayBreakdownKlanten: Record<string, number> = {};
      for (const day of DAYS) {
        dayBreakdown[`omzet_${day}`] = curr ? curr.days[day].omzet : 0;
        dayBreakdownKlanten[`klanten_${day}`] = curr ? curr.days[day].klanten : 0;
      }

      return {
        name: `W${w}`,
        omzet: ct.omzet || null,
        klanten: ct.klanten || null,
        besteding: ct.besteding || null,
        dervingEuro: ct.dervingEuro || null,
        dervingPct: ct.dervingPercentage || null,
        omzetVJ: pt.omzet || null,
        klantenVJ: pt.klanten || null,
        bestedingVJ: pt.besteding || null,
        dervingEuroVJ: pt.dervingEuro || null,
        dervingPctVJ: pt.dervingPercentage || null,
        ...dayBreakdown,
        ...dayBreakdownKlanten,
      };
    });
  };

  const weeklyChartData = useMemo(() => {
    const now = new Date();
    const currentISOYear = now.getFullYear();
    const currentISOWeek = getISOWeek(now);
    const maxWeek = year < currentISOYear ? getWeeksInYear(year) : year === currentISOYear ? currentISOWeek : 0;
    return buildWeeklyData(maxWeek);
  }, [yearData, prevYearData, year]);

  // Full year data for comparison tab (shows previous year completely)
  const comparisonChartData = useMemo(() => {
    const maxPrevWeeks = getWeeksInYear(year - 1);
    const now = new Date();
    const currentISOYear = now.getFullYear();
    const currentISOWeek = getISOWeek(now);
    const maxCurrentWeek = year < currentISOYear ? getWeeksInYear(year) : year === currentISOYear ? currentISOWeek : 0;
    const maxWeek = Math.max(maxPrevWeeks, maxCurrentWeek);
    return buildWeeklyData(maxWeek).filter(d => d.omzet > 0 || d.omzetVJ > 0);
  }, [yearData, prevYearData, year]);

  // Y-axis slider ranges for comparison tab
  const calcYRange = (values: (number | null)[], step: number, padding: number) => {
    const valid = values.filter((v): v is number => v != null && v > 0);
    if (valid.length === 0) return { min: 0, max: step * 10 };
    const min = Math.floor(Math.min(...valid) / step) * step;
    const max = Math.ceil(Math.max(...valid) / step) * step;
    return { min: Math.max(0, min - padding), max: max + padding };
  };

  const omzetYRange = useMemo(() => calcYRange(comparisonChartData.flatMap(d => [d.omzet, d.omzetVJ]), 1000, 2000), [comparisonChartData]);
  const klantenYRange = useMemo(() => calcYRange(comparisonChartData.flatMap(d => [d.klanten, d.klantenVJ]), 100, 200), [comparisonChartData]);
  const bestedingYRange = useMemo(() => calcYRange(comparisonChartData.flatMap(d => [d.besteding, d.bestedingVJ]), 1, 2), [comparisonChartData]);
  const dervingEuroYRange = useMemo(() => calcYRange(comparisonChartData.flatMap(d => [d.dervingEuro, d.dervingEuroVJ]), 100, 200), [comparisonChartData]);
  const dervingPctYRange = useMemo(() => calcYRange(comparisonChartData.flatMap(d => [d.dervingPct, d.dervingPctVJ]), 0.5, 1), [comparisonChartData]);

  const [omzetYDomain, setOmzetYDomain] = useState<[number, number] | null>(null);
  const [klantenYDomain, setKlantenYDomain] = useState<[number, number] | null>(null);
  const [bestedingYDomain, setBestedingYDomain] = useState<[number, number] | null>(null);
  const [dervingEuroYDomain, setDervingEuroYDomain] = useState<[number, number] | null>(null);
  const [dervingPctYDomain, setDervingPctYDomain] = useState<[number, number] | null>(null);
  // Generate 6 nice round tick values between min and max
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

  const effectiveOmzetDomain = omzetYDomain ?? [omzetYRange.min, omzetYRange.max];
  const effectiveKlantenDomain = klantenYDomain ?? [klantenYRange.min, klantenYRange.max];
  const effectiveBestedingDomain = bestedingYDomain ?? [bestedingYRange.min, bestedingYRange.max];
  const effectiveDervingEuroDomain = dervingEuroYDomain ?? [dervingEuroYRange.min, dervingEuroYRange.max];
  const effectiveDervingPctDomain = dervingPctYDomain ?? [dervingPctYRange.min, dervingPctYRange.max];

  const omzetTicks = niceTicks(effectiveOmzetDomain[0], effectiveOmzetDomain[1]);
  const klantenTicks = niceTicks(effectiveKlantenDomain[0], effectiveKlantenDomain[1]);
  const bestedingTicks = niceTicks(effectiveBestedingDomain[0], effectiveBestedingDomain[1]);
  const dervingEuroTicks = niceTicks(effectiveDervingEuroDomain[0], effectiveDervingEuroDomain[1]);
  const dervingPctTicks = niceTicks(effectiveDervingPctDomain[0], effectiveDervingPctDomain[1]);

  const DAY_COLORS: Record<string, string> = {
    maandag: 'hsl(220 70% 45%)',
    dinsdag: 'hsl(200 65% 50%)',
    woensdag: 'hsl(160 60% 42%)',
    donderdag: 'hsl(35 90% 55%)',
    vrijdag: 'hsl(350 65% 55%)',
    zaterdag: 'hsl(280 55% 55%)',
  };

  const formatDiff = (current: number, prev: number, isCurrency: boolean) => {
    const diff = current - prev;
    const prefix = diff >= 0 ? '+' : '';
    return isCurrency ? `${prefix}${formatCurrency(diff)}` : `${prefix}${diff.toLocaleString('nl-NL')}`;
  };

  const currentTotals = useMemo(() => weekTotals(currentWeekData), [currentWeekData]);

  // Sparkline data: last 8 weeks
  const sparklineData = useMemo(() => {
    const weeks: { omzet: number; klanten: number; besteding: number; dervingEuro: number; dervingPct: number }[] = [];
    for (let w = Math.max(1, currentWeek - 7); w <= currentWeek; w++) {
      const found = yearData.find(yd => yd.week === w);
      if (found) {
        const t = weekTotals(found);
        weeks.push({ omzet: t.omzet, klanten: t.klanten, besteding: t.besteding, dervingEuro: t.dervingEuro, dervingPct: t.dervingPercentage });
      } else {
        weeks.push({ omzet: 0, klanten: 0, besteding: 0, dervingEuro: 0, dervingPct: 0 });
      }
    }
    return weeks;
  }, [yearData, currentWeek]);

  // Trend direction based on last 4 weeks
  const getTrend = (values: number[]): 'up' | 'down' | 'flat' => {
    if (values.length < 2) return 'flat';
    const first = values[0];
    const last = values[values.length - 1];
    const pctChange = first > 0 ? ((last - first) / first) * 100 : 0;
    if (pctChange > 2) return 'up';
    if (pctChange < -2) return 'down';
    return 'flat';
  };

  const omzetTrend = getTrend(sparklineData.map(d => d.omzet));
  const klantenTrend = getTrend(sparklineData.map(d => d.klanten));
  const bestedingTrend = getTrend(sparklineData.map(d => d.besteding));
  const dervingEuroTrend = getTrend(sparklineData.map(d => d.dervingEuro));
  const dervingPctTrend = getTrend(sparklineData.map(d => d.dervingPct));

  const avgOmzet = ytdData.count > 0 ? ytdData.omzet / ytdData.count : 0;
  const avgKlanten = ytdData.count > 0 ? ytdData.klanten / ytdData.count : 0;
  const avgOmzetPrev = ytdData.count > 0 ? ytdPrev.omzet / ytdData.count : 0;
  const avgKlantenPrev = ytdData.count > 0 ? ytdPrev.klanten / ytdData.count : 0;
  const avgDervingEuro = ytdData.count > 0 ? ytdData.dervingEuro / ytdData.count : 0;
  const avgDervingEuroPrev = ytdData.count > 0 ? ytdPrev.dervingEuro / ytdData.count : 0;

  const trendColors = { up: 'hsl(160 60% 42%)', down: 'hsl(350 65% 55%)', flat: 'hsl(220 10% 60%)' };
  // For derving: lower is better, so invert trend colors
  const dervingTrendColors = { up: 'hsl(350 65% 55%)', down: 'hsl(160 60% 42%)', flat: 'hsl(220 10% 60%)' };
  const TrendIcon = ({ trend, inverted }: { trend: 'up' | 'down' | 'flat'; inverted?: boolean }) => {
    const colors = inverted ? dervingTrendColors : trendColors;
    if (trend === 'up') return <TrendingUp className="h-3 w-3" style={{ color: colors.up }} />;
    if (trend === 'down') return <TrendingDown className="h-3 w-3" style={{ color: colors.down }} />;
    return <Minus className="h-3 w-3" style={{ color: colors.flat }} />;
  };

  const kpiCards = [
    {
      title: 'Omzet',
      weekValue: formatCurrency(currentTotals.omzet),
      avg: formatCurrency(avgOmzet),
      avgPrev: formatCurrency(avgOmzetPrev),
      index: calcIndex(avgOmzet, avgOmzetPrev),
      icon: Euro,
      color: 'text-muted-foreground',
      sparkData: sparklineData.map(d => ({ v: d.omzet })),
      trend: omzetTrend,
    },
    {
      title: 'Klanten',
      weekValue: Math.round(currentTotals.klanten).toLocaleString('nl-NL'),
      avg: Math.round(avgKlanten).toLocaleString('nl-NL'),
      avgPrev: Math.round(avgKlantenPrev).toLocaleString('nl-NL'),
      index: calcIndex(avgKlanten, avgKlantenPrev),
      icon: Users,
      color: 'text-muted-foreground',
      sparkData: sparklineData.map(d => ({ v: d.klanten })),
      trend: klantenTrend,
    },
    {
      title: 'Besteding',
      weekValue: formatCurrency2(currentTotals.besteding),
      avg: formatCurrency2(ytdData.besteding),
      avgPrev: formatCurrency2(ytdPrev.besteding),
      index: calcIndex(ytdData.besteding, ytdPrev.besteding),
      icon: ShoppingCart,
      color: 'text-muted-foreground',
      sparkData: sparklineData.map(d => ({ v: d.besteding })),
      trend: bestedingTrend,
    },
  ];

  const tooltipStyle = {
    backgroundColor: 'hsl(220 30% 12%)',
    border: 'none',
    borderRadius: '8px',
    color: '#fff',
    fontSize: '12px',
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b bg-card">
        <div className="container mx-auto px-4 py-2 flex items-center justify-between">
          <NavBar />
          <AppMenu />
        </div>
        <LogoBanner />
      </header>

      <main className="container mx-auto px-4 py-8 space-y-8">
        {/* Title + Week selector + KPI Cards */}
        <div className="space-y-3">
          <div className="flex items-center justify-end">
            <div className="flex items-center gap-0.5">
              <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => {
                if (selectedWeek > 1) setSelectedWeek(w => w - 1);
                else { setYear(y => y - 1); setSelectedWeek(getWeeksInYear(year - 1)); }
              }}>
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <span className="text-xs md:text-sm text-muted-foreground whitespace-nowrap">Week {currentWeek}, {year}</span>
              <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => {
                if (selectedWeek < getWeeksInYear(year)) setSelectedWeek(w => w + 1);
                else { setYear(y => y + 1); setSelectedWeek(1); }
              }}>
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            {kpiCards.map(kpi => {
              const isUp = kpi.index >= 100;
              const bgClass = kpi.index >= 100 ? 'bg-accent/5 border-accent/20' : 'bg-destructive/5 border-destructive/20';
              const trendColor = kpi.trend === 'up' ? 'text-accent' : kpi.trend === 'down' ? 'text-destructive' : 'text-muted-foreground';
              const KpiIcon = kpi.icon;
              const pctChange = kpi.index - 100;
              const pctDisplay = (pctChange >= 0 ? '+' : '') + pctChange.toFixed(1) + '%';
              const pctColor = pctChange >= 0 ? 'text-accent' : 'text-destructive';
              return (
              <Card key={kpi.title} className={`relative overflow-hidden ${bgClass}`}>
                <CardContent className="p-3">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-1">
                      <KpiIcon className="h-3 w-3 text-muted-foreground" />
                      <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">{kpi.title}</p>
                    </div>
                    <TrendIcon trend={kpi.trend} />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <p className="text-lg font-bold leading-tight">{kpi.weekValue}</p>
                    <span className={`text-[10px] font-semibold ${pctColor}`}>{pctDisplay}</span>
                  </div>
                  <div className="w-full h-10 mt-2">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={kpi.sparkData} margin={{ top: 2, right: 0, left: 0, bottom: 2 }}>
                        <defs>
                          <linearGradient id={`spark-${kpi.title}`} x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={trendColors[kpi.trend]} stopOpacity={0.3} />
                            <stop offset="100%" stopColor={trendColors[kpi.trend]} stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <YAxis domain={['dataMin', 'dataMax']} hide />
                        <Area type="monotone" dataKey="v" stroke={trendColors[kpi.trend]} strokeWidth={1.5} fill={`url(#spark-${kpi.title})`} dot={false} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="mt-2 space-y-1 border-t pt-2">
                    <div className="flex justify-between items-center">
                      <span className="text-[10px] text-muted-foreground">Gem.</span>
                      <span className="text-xs font-semibold">{kpi.avg}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-[10px] text-muted-foreground">VJ</span>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs">{kpi.avgPrev}</span>
                        <span className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                          kpi.index >= 100 ? 'bg-accent/10 text-accent' : 'bg-destructive/10 text-destructive'
                        }`}>
                          {kpi.index.toFixed(1)}
                        </span>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
              );
            })}
          </div>

          {/* Derving KPI Cards */}
          <div className="grid grid-cols-2 gap-3">
            {/* Derving € */}
            <Card className="relative overflow-hidden">
              <CardContent className="p-3">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-1">
                    <AlertTriangle className="h-3 w-3 text-muted-foreground" />
                    <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">Derving €</p>
                  </div>
                  <TrendIcon trend={dervingEuroTrend} inverted />
                </div>
                <div className="flex items-center gap-1.5">
                  <p className="text-lg font-bold leading-tight">€{Math.round(currentTotals.dervingEuro).toLocaleString('nl-NL')}</p>
                </div>
                <div className="w-full h-10 mt-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={sparklineData.map(d => ({ v: d.dervingEuro }))} margin={{ top: 2, right: 0, left: 0, bottom: 2 }}>
                      <defs>
                        <linearGradient id="spark-dervingEuro" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={dervingTrendColors[dervingEuroTrend]} stopOpacity={0.3} />
                          <stop offset="100%" stopColor={dervingTrendColors[dervingEuroTrend]} stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <YAxis domain={['dataMin', 'dataMax']} hide />
                      <Area type="monotone" dataKey="v" stroke={dervingTrendColors[dervingEuroTrend]} strokeWidth={1.5} fill="url(#spark-dervingEuro)" dot={false} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
                <div className="mt-2 space-y-1 border-t pt-2">
                  <div className="flex justify-between items-center">
                    <span className="text-[10px] text-muted-foreground">Gem.</span>
                    <span className="text-xs font-semibold">€{Math.round(avgDervingEuro).toLocaleString('nl-NL')}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-[10px] text-muted-foreground">YTD</span>
                    <span className="text-xs font-semibold">€{Math.round(ytdData.dervingEuro).toLocaleString('nl-NL')}</span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Derving % */}
            <Card className="relative overflow-hidden">
              <CardContent className="p-3">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-1">
                    <Percent className="h-3 w-3 text-muted-foreground" />
                    <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">Derving %</p>
                  </div>
                  <TrendIcon trend={dervingPctTrend} inverted />
                </div>
                <div className="flex items-center gap-1.5">
                  <p className="text-lg font-bold leading-tight">{currentTotals.dervingPercentage.toFixed(2)}%</p>
                </div>
                <div className="w-full h-10 mt-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={sparklineData.map(d => ({ v: d.dervingPct }))} margin={{ top: 2, right: 0, left: 0, bottom: 2 }}>
                      <defs>
                        <linearGradient id="spark-dervingPct" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={dervingTrendColors[dervingPctTrend]} stopOpacity={0.3} />
                          <stop offset="100%" stopColor={dervingTrendColors[dervingPctTrend]} stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <YAxis domain={['dataMin', 'dataMax']} hide />
                      <Area type="monotone" dataKey="v" stroke={dervingTrendColors[dervingPctTrend]} strokeWidth={1.5} fill="url(#spark-dervingPct)" dot={false} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
                <div className="mt-2 space-y-1 border-t pt-2">
                  <div className="flex justify-between items-center">
                    <span className="text-[10px] text-muted-foreground">Cum.</span>
                    <span className={`text-xs font-semibold ${ytdData.dervingPercentage <= 2 ? 'text-accent' : 'text-destructive'}`}>{ytdData.dervingPercentage.toFixed(2)}%</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-[10px] text-muted-foreground">Doel</span>
                    <span className="text-xs text-muted-foreground">2,00%</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Charts */}
        <Tabs defaultValue="dag" className="space-y-6">
          <TabsList>
            <TabsTrigger value="dag"><CalendarDays className="h-3.5 w-3.5 mr-1.5" />Dag</TabsTrigger>
            <TabsTrigger value="stapel"><Layers className="h-3.5 w-3.5 mr-1.5" />Week</TabsTrigger>
            <TabsTrigger value="week"><LineChartIcon className="h-3.5 w-3.5 mr-1.5" />Grafiek</TabsTrigger>
            <TabsTrigger value="vergelijking"><GitCompareArrows className="h-3.5 w-3.5 mr-1.5" />Jaar grafiek</TabsTrigger>
          </TabsList>

          {/* Daily view */}
          <TabsContent value="dag" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Omzet per dag — Week {currentWeek}</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={dailyChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(220 15% 90%)" />
                    <XAxis dataKey="name" fontSize={12} />
                    <YAxis fontSize={12} tickFormatter={v => `€${v}`} domain={['auto', 'auto']} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => formatCurrency(v)} />
                    <Bar dataKey="omzet" fill="hsl(220 70% 45%)" radius={[6, 6, 0, 0]} name="Omzet" />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Aantal klanten per dag — Week {currentWeek}</CardTitle>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={dailyChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(220 15% 90%)" />
                      <XAxis dataKey="name" fontSize={12} />
                      <YAxis fontSize={12} domain={['auto', 'auto']} />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Bar dataKey="klanten" fill="hsl(160 60% 42%)" radius={[6, 6, 0, 0]} name="Klanten" />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Gem. Besteding per dag — Week {currentWeek}</CardTitle>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={dailyChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(220 15% 90%)" />
                      <XAxis dataKey="name" fontSize={12} />
                      <YAxis fontSize={12} tickFormatter={v => `€${v}`} domain={['auto', 'auto']} />
                      <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => formatCurrency(v)} />
                      <Bar dataKey="besteding" fill="hsl(35 90% 55%)" radius={[6, 6, 0, 0]} name="Gem. Besteding" />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* Stacked view - day breakdown per week */}
          <TabsContent value="stapel" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Omzet opbouw per week — {year}</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={350}>
                  <BarChart data={weeklyChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(220 15% 90%)" />
                    <XAxis dataKey="name" fontSize={10} interval={3} />
                    <YAxis fontSize={12} tickFormatter={v => `€${(v/1000).toLocaleString('nl-NL', {minimumFractionDigits:1, maximumFractionDigits:1})}k`} ticks={(() => { const maxVal = Math.max(...weeklyChartData.map(d => DAYS.reduce((s, day) => s + (d[`omzet_${day}` as keyof typeof d] as number || 0), 0))); const top = Math.ceil(maxVal / 5000) * 5000; return Array.from({length: top / 5000 + 1}, (_, i) => i * 5000); })()} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => formatCurrency(v)} />
                    <Legend />
                    {DAYS.map(day => (
                      <Bar key={day} dataKey={`omzet_${day}`} stackId="omzet" fill={DAY_COLORS[day]} name={DAY_LABELS[day]} />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Klanten opbouw per week — {year}</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={350}>
                  <BarChart data={weeklyChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(220 15% 90%)" />
                    <XAxis dataKey="name" fontSize={10} interval={3} />
                    <YAxis fontSize={12} ticks={(() => { const maxVal = Math.max(...weeklyChartData.map(d => DAYS.reduce((s, day) => s + (d[`klanten_${day}` as keyof typeof d] as number || 0), 0))); const top = Math.ceil(maxVal / 1000) * 1000; return Array.from({length: top / 1000 + 1}, (_, i) => i * 1000); })()} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend />
                    {DAYS.map(day => (
                      <Bar key={day} dataKey={`klanten_${day}`} stackId="klanten" fill={DAY_COLORS[day]} name={DAY_LABELS[day]} />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Weekly view */}
          <TabsContent value="week" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Omzet per week — {year}</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={350}>
                  <LineChart data={weeklyChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(220 15% 90%)" />
                    <XAxis dataKey="name" fontSize={10} interval={3} />
                    <YAxis fontSize={12} tickFormatter={v => `€${v}`} domain={['auto', 'auto']} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => formatCurrency(v)} />
                    <Line type="linear" dataKey="omzet" stroke="hsl(220 70% 45%)" strokeWidth={2} dot={{ r: 3 }} name="Omzet" />
                  </LineChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Klanten per week — {year}</CardTitle>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={300}>
                    <LineChart data={weeklyChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(220 15% 90%)" />
                      <XAxis dataKey="name" fontSize={10} interval={3} />
                      <YAxis fontSize={12} domain={['auto', 'auto']} />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Line type="linear" dataKey="klanten" stroke="hsl(160 60% 42%)" strokeWidth={2} dot={{ r: 3 }} name="Klanten" />
                    </LineChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Gem. Besteding per week — {year}</CardTitle>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={300}>
                    <LineChart data={weeklyChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(220 15% 90%)" />
                      <XAxis dataKey="name" fontSize={10} interval={3} />
                      <YAxis fontSize={12} tickFormatter={v => `€${v}`} domain={['auto', 'auto']} />
                      <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => formatCurrency(v)} />
                      <Line type="linear" dataKey="besteding" stroke="hsl(35 90% 55%)" strokeWidth={2} dot={{ r: 3 }} name="Gem. Besteding" />
                    </LineChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Derving € per week — {year}</CardTitle>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={300}>
                    <LineChart data={weeklyChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(220 15% 90%)" />
                      <XAxis dataKey="name" fontSize={10} interval={3} />
                      <YAxis fontSize={12} tickFormatter={v => `€${v}`} domain={['auto', 'auto']} />
                      <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => `€${Math.round(v).toLocaleString('nl-NL')}`} />
                      <Line type="linear" dataKey="dervingEuro" stroke="hsl(0 70% 50%)" strokeWidth={2} dot={{ r: 3 }} name="Derving €" />
                    </LineChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Derving % per week — {year}</CardTitle>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={300}>
                    <LineChart data={weeklyChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(220 15% 90%)" />
                      <XAxis dataKey="name" fontSize={10} interval={3} />
                      <YAxis fontSize={12} tickFormatter={v => `${v}%`} domain={['auto', 'auto']} />
                      <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => `${v.toFixed(2)}%`} />
                      <Line type="linear" dataKey="dervingPct" stroke="hsl(25 90% 50%)" strokeWidth={2} dot={{ r: 3 }} name="Derving %" />
                      <Line type="linear" dataKey={() => 2} stroke="hsl(0 0% 70%)" strokeWidth={1} strokeDasharray="5 5" dot={false} name="Doel 2%" />
                    </LineChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* Year comparison */}
          <TabsContent value="vergelijking" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Omzet: {year} vs {year - 1}</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={350}>
                  <LineChart data={comparisonChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(220 15% 90%)" />
                    <XAxis dataKey="name" fontSize={10} interval={3} />
                    <YAxis fontSize={12} tickFormatter={v => `€${(v/1000).toLocaleString('nl-NL', {minimumFractionDigits:1, maximumFractionDigits:1})}k`} domain={effectiveOmzetDomain} allowDataOverflow={true} ticks={omzetTicks} width={50} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => formatCurrency(v)} />
                    <Legend />
                    <Line type="linear" dataKey="omzet" stroke="hsl(220 70% 45%)" strokeWidth={2} dot={false} name={`${year}`} connectNulls={false} />
                    <Line type="linear" dataKey="omzetVJ" stroke="hsl(220 15% 70%)" strokeWidth={1} dot={false} name={`${year - 1}`} connectNulls={false} />
                  </LineChart>
                </ResponsiveContainer>
                <div className="mt-4 px-2 space-y-1">
                  <div className="flex justify-between text-[10px] text-muted-foreground">
                    <span>{formatCurrency(effectiveOmzetDomain[0])}</span>
                    <span className="text-[10px] text-muted-foreground">Y-as bereik</span>
                    <span>{formatCurrency(effectiveOmzetDomain[1])}</span>
                  </div>
                  <Slider
                    min={omzetYRange.min}
                    max={omzetYRange.max}
                    step={500}
                    value={[effectiveOmzetDomain[0], effectiveOmzetDomain[1]]}
                    onValueChange={(val) => setOmzetYDomain([val[0], val[1]])}
                    minStepsBetweenThumbs={1}
                  />
                </div>
              </CardContent>
            </Card>

            <div className="grid grid-cols-1 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Klanten: {year} vs {year - 1}</CardTitle>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={300}>
                    <LineChart data={comparisonChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(220 15% 90%)" />
                      <XAxis dataKey="name" fontSize={10} interval={3} />
                      <YAxis fontSize={12} domain={effectiveKlantenDomain} allowDataOverflow={true} ticks={klantenTicks} />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Legend />
                      <Line type="linear" dataKey="klanten" stroke="hsl(160 60% 42%)" strokeWidth={2} dot={false} name={`${year}`} connectNulls={false} />
                      <Line type="linear" dataKey="klantenVJ" stroke="hsl(220 15% 70%)" strokeWidth={1} dot={false} name={`${year - 1}`} connectNulls={false} />
                    </LineChart>
                  </ResponsiveContainer>
                  <div className="mt-4 px-2 space-y-1">
                    <div className="flex justify-between text-[10px] text-muted-foreground">
                      <span>{Math.round(effectiveKlantenDomain[0])}</span>
                      <span>Y-as bereik</span>
                      <span>{Math.round(effectiveKlantenDomain[1])}</span>
                    </div>
                    <Slider
                      min={klantenYRange.min}
                      max={klantenYRange.max}
                      step={50}
                      value={[effectiveKlantenDomain[0], effectiveKlantenDomain[1]]}
                      onValueChange={(val) => setKlantenYDomain([val[0], val[1]])}
                      minStepsBetweenThumbs={1}
                    />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Besteding: {year} vs {year - 1}</CardTitle>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={300}>
                    <LineChart data={comparisonChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(220 15% 90%)" />
                      <XAxis dataKey="name" fontSize={10} interval={3} />
                      <YAxis fontSize={12} tickFormatter={v => `€${v.toLocaleString('nl-NL', {minimumFractionDigits:2, maximumFractionDigits:2})}`} domain={effectiveBestedingDomain} allowDataOverflow={true} ticks={bestedingTicks} />
                      <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => formatCurrency2(v)} />
                      <Legend />
                      <Line type="linear" dataKey="besteding" stroke="hsl(35 90% 55%)" strokeWidth={2} dot={false} name={`${year}`} connectNulls={false} />
                      <Line type="linear" dataKey="bestedingVJ" stroke="hsl(220 15% 70%)" strokeWidth={1} dot={false} name={`${year - 1}`} connectNulls={false} />
                    </LineChart>
                  </ResponsiveContainer>
                  <div className="mt-4 px-2 space-y-1">
                    <div className="flex justify-between text-[10px] text-muted-foreground">
                      <span>{formatCurrency2(effectiveBestedingDomain[0])}</span>
                      <span>Y-as bereik</span>
                      <span>{formatCurrency2(effectiveBestedingDomain[1])}</span>
                    </div>
                    <Slider
                      min={bestedingYRange.min}
                      max={bestedingYRange.max}
                      step={0.5}
                      value={[effectiveBestedingDomain[0], effectiveBestedingDomain[1]]}
                      onValueChange={(val) => setBestedingYDomain([val[0], val[1]])}
                      minStepsBetweenThumbs={1}
                    />
                  </div>
                </CardContent>
              </Card>
            </div>

            <div className="grid grid-cols-1 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Derving €: {year} vs {year - 1}</CardTitle>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={300}>
                    <LineChart data={comparisonChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(220 15% 90%)" />
                      <XAxis dataKey="name" fontSize={10} interval={3} />
                      <YAxis fontSize={12} tickFormatter={v => `€${v}`} domain={effectiveDervingEuroDomain} allowDataOverflow={true} ticks={dervingEuroTicks} />
                      <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => `€${Math.round(v).toLocaleString('nl-NL')}`} />
                      <Legend />
                      <Line type="linear" dataKey="dervingEuro" stroke="hsl(0 70% 50%)" strokeWidth={2} dot={false} name={`${year}`} connectNulls={false} />
                      <Line type="linear" dataKey="dervingEuroVJ" stroke="hsl(220 15% 70%)" strokeWidth={1} dot={false} name={`${year - 1}`} connectNulls={false} />
                    </LineChart>
                  </ResponsiveContainer>
                  <div className="mt-4 px-2 space-y-1">
                    <div className="flex justify-between text-[10px] text-muted-foreground">
                      <span>€{Math.round(effectiveDervingEuroDomain[0])}</span>
                      <span>Y-as bereik</span>
                      <span>€{Math.round(effectiveDervingEuroDomain[1])}</span>
                    </div>
                    <Slider
                      min={dervingEuroYRange.min}
                      max={dervingEuroYRange.max}
                      step={50}
                      value={[effectiveDervingEuroDomain[0], effectiveDervingEuroDomain[1]]}
                      onValueChange={(val) => setDervingEuroYDomain([val[0], val[1]])}
                      minStepsBetweenThumbs={1}
                    />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Derving %: {year} vs {year - 1}</CardTitle>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={300}>
                    <LineChart data={comparisonChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(220 15% 90%)" />
                      <XAxis dataKey="name" fontSize={10} interval={3} />
                      <YAxis fontSize={12} tickFormatter={v => `${v}%`} domain={effectiveDervingPctDomain} allowDataOverflow={true} ticks={dervingPctTicks} />
                      <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => `${v.toFixed(2)}%`} />
                      <Legend />
                      <Line type="linear" dataKey="dervingPct" stroke="hsl(25 90% 50%)" strokeWidth={2} dot={false} name={`${year}`} connectNulls={false} />
                      <Line type="linear" dataKey="dervingPctVJ" stroke="hsl(220 15% 70%)" strokeWidth={1} dot={false} name={`${year - 1}`} connectNulls={false} />
                    </LineChart>
                  </ResponsiveContainer>
                  <div className="mt-4 px-2 space-y-1">
                    <div className="flex justify-between text-[10px] text-muted-foreground">
                      <span>{effectiveDervingPctDomain[0].toFixed(2)}%</span>
                      <span>Y-as bereik</span>
                      <span>{effectiveDervingPctDomain[1].toFixed(2)}%</span>
                    </div>
                    <Slider
                      min={dervingPctYRange.min}
                      max={dervingPctYRange.max}
                      step={0.1}
                      value={[effectiveDervingPctDomain[0], effectiveDervingPctDomain[1]]}
                      onValueChange={(val) => setDervingPctYDomain([val[0], val[1]])}
                      minStepsBetweenThumbs={1}
                    />
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
};

export default Dashboard;
