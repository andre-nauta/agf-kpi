"use client";

import { useState, useMemo } from 'react';
import { DAYS, DAY_LABELS, WeekData, weekTotals, calcBesteding, getWeeksInYear, getISOWeek } from '@/lib/kpi-types';
import { getYearData, getWeekData } from '@/lib/kpi-storage';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, AreaChart, Area } from 'recharts';
import { Users, ShoppingCart, Euro, ChevronLeft, ChevronRight, TrendingUp, TrendingDown, Minus, CalendarDays, Layers, LineChart as LineChartIcon, GitCompareArrows, AlertTriangle, Percent } from 'lucide-react';
import { Slider } from '@/components/ui/slider';
import { AppMenu } from '@/components/AppMenu';
import { NavBar } from '@/components/NavBar';
import { LogoBanner } from '@/components/LogoBanner';
import { cn } from '@/lib/utils';

const Dashboard = () => {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [selectedWeek, setSelectedWeek] = useState(getISOWeek(now));
  const currentWeek = selectedWeek;

  const yearData = useMemo(() => getYearData(year), [year]);
  const prevYearData = useMemo(() => getYearData(year - 1), [year]);
  const currentWeekData = useMemo(() => getWeekData(year, currentWeek), [year, currentWeek]);

  const [yDomain, setYDomain] = useState<[number, number]>([0, 10000]);

  const ytdData = useMemo(() => {
    let totalOmzet = 0;
    let totalKlanten = 0;
    let totalDervingEuro = 0;
    let totalDervingPctSum = 0;
    let dervingPctCount = 0;
    
    for (let w = 1; w <= currentWeek; w++) {
      const found = yearData.find(yd => yd.week === w);
      if (found) {
        const t = weekTotals(found);
        totalOmzet += t.omzet;
        totalKlanten += t.klanten;
        totalDervingEuro += t.dervingEuro;
        if (t.dervingPercentage > 0) {
          totalDervingPctSum += t.dervingPercentage;
          dervingPctCount++;
        }
      }
    }
    return {
      omzet: totalOmzet,
      klanten: totalKlanten,
      besteding: totalKlanten > 0 ? totalOmzet / totalKlanten : 0,
      dervingEuro: totalDervingEuro,
      dervingPercentage: dervingPctCount > 0 ? totalDervingPctSum / dervingPctCount : 0,
      count: currentWeek
    };
  }, [yearData, currentWeek]);

  const ytdPrev = useMemo(() => {
    let totalOmzet = 0;
    let totalKlanten = 0;
    for (let w = 1; w <= currentWeek; w++) {
      const found = prevYearData.find(pw => pw.week === w);
      if (found) {
        const t = weekTotals(found);
        totalOmzet += t.omzet;
        totalKlanten += t.klanten;
      }
    }
    return {
      omzet: totalOmzet,
      klanten: totalKlanten,
      besteding: totalKlanten > 0 ? totalOmzet / totalKlanten : 0
    };
  }, [prevYearData, currentWeek]);

  const formatCurrency = (n: number) =>
    new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR', minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(n);

  const formatCurrency2 = (n: number) =>
    new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);

  const calcIndex = (current: number, prev: number) => {
    if (prev === 0) return current > 0 ? 999.0 : 100.0;
    return parseFloat(((current / prev) * 100).toFixed(1));
  };

  const currentTotals = useMemo(() => weekTotals(currentWeekData), [currentWeekData]);

  const prevWeekData = useMemo(() => getWeekData(year - 1, currentWeek), [year, currentWeek]);
  const prevTotals = useMemo(() => weekTotals(prevWeekData), [prevWeekData]);

  const trendData = useMemo(() => {
    const data = [];
    const maxW = Math.max(
      yearData.length > 0 ? Math.max(...yearData.map(d => d.week)) : 0,
      prevYearData.length > 0 ? Math.max(...prevYearData.map(d => d.week)) : 0
    );
    
    for (let w = 1; w <= 53; w++) {
      const curr = yearData.find(d => d.week === w);
      const prev = prevYearData.find(d => d.week === w);
      if (!curr && !prev) continue;
      
      data.push({
        week: `W${w}`,
        current: curr ? weekTotals(curr).omzet : null,
        previous: prev ? weekTotals(prev).omzet : null,
      });
    }
    return data;
  }, [yearData, prevYearData]);

  const cumulativeTrendData = useMemo(() => {
    const data = [];
    let cumCurr = 0;
    let cumPrev = 0;
    for (let w = 1; w <= 53; w++) {
      const curr = yearData.find(d => d.week === w);
      const prev = prevYearData.find(d => d.week === w);
      if (!curr && !prev) continue;

      if (curr) cumCurr += weekTotals(curr).omzet;
      if (prev) cumPrev += weekTotals(prev).omzet;

      data.push({
        week: `W${w}`,
        current: curr ? cumCurr : null,
        previous: prev ? cumPrev : null,
      });
    }
    return data;
  }, [yearData, prevYearData]);

  const dayData = useMemo(() => {
    return DAYS.map(day => ({
      name: DAY_LABELS[day],
      current: currentWeekData.days[day].omzet,
      previous: prevWeekData.days[day].omzet,
    }));
  }, [currentWeekData, prevWeekData]);

  const KpiCard = ({ title, current, prev, type = 'currency', icon: Icon, color = 'primary' }: any) => {
    const index = calcIndex(current, prev);
    const isUp = index >= 100;
    const TrendIcon = isUp ? TrendingUp : TrendingDown;
    const trendColor = isUp ? 'text-accent' : 'text-destructive';

    return (
      <Card className="overflow-hidden">
        <CardContent className="p-3">
          <div className="flex items-center justify-between mb-1">
            <div className="flex items-center gap-1.5">
              <Icon className="h-3.5 w-3.5 text-muted-foreground" />
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{title}</p>
            </div>
            <div className={cn("flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-muted text-[10px] font-bold", trendColor)}>
              <TrendIcon className="h-3 w-3" />
              {index.toFixed(1)}
            </div>
          </div>
          <div className="flex items-baseline gap-1.5">
            <h3 className="text-xl font-bold tracking-tight">
              {type === 'currency' ? formatCurrency(current) : type === 'currency2' ? formatCurrency2(current) : type === 'pct' ? `${current.toFixed(2)}%` : Math.round(current).toLocaleString('nl-NL')}
            </h3>
            <span className="text-[10px] text-muted-foreground font-medium">vs VJ</span>
          </div>
          <div className="mt-2 flex items-center justify-between border-t pt-2">
            <div className="flex flex-col">
              <span className="text-[9px] text-muted-foreground uppercase font-semibold">Vorig jaar</span>
              <span className="text-xs font-mono font-medium">
                {type === 'currency' ? formatCurrency(prev) : type === 'currency2' ? formatCurrency2(prev) : type === 'pct' ? `${prev.toFixed(2)}%` : Math.round(prev).toLocaleString('nl-NL')}
              </span>
            </div>
            <div className="flex flex-col items-end">
              <span className="text-[9px] text-muted-foreground uppercase font-semibold">Verschil</span>
              <span className={cn("text-xs font-mono font-bold", trendColor)}>
                {(current - prev >= 0 ? '+' : '')}{type === 'currency' ? formatCurrency(current - prev) : type === 'currency2' ? formatCurrency2(current - prev) : type === 'pct' ? `${(current - prev).toFixed(2)}%` : Math.round(current - prev).toLocaleString('nl-NL')}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  };

  const currentDervingIndex = calcIndex(currentTotals.dervingEuro, prevTotals.dervingEuro);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-card">
        <LogoBanner />
        <div className="container mx-auto px-4 py-2 flex items-center justify-between">
          <NavBar />
          <AppMenu />
        </div>
      </header>

      <main className="container mx-auto px-3 py-4 space-y-4">
        {/* Week Selector */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-bold uppercase tracking-widest text-muted-foreground">Prestaties</h2>
          </div>
          <div className="flex items-center gap-0.5 bg-muted rounded-md p-0.5 shadow-inner">
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={() => {
                if (selectedWeek > 1) setSelectedWeek(w => w - 1);
                else {
                  setYear(y => y - 1);
                  setSelectedWeek(getWeeksInYear(year - 1));
                }
              }}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <div className="px-3 py-1 bg-background rounded-sm shadow-sm">
              <span className="text-xs font-bold whitespace-nowrap">Week {currentWeek}, {year}</span>
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={() => {
                const max = getWeeksInYear(year);
                if (selectedWeek < max) setSelectedWeek(w => w + 1);
                else {
                  setYear(y => y + 1);
                  setSelectedWeek(1);
                }
              }}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* KPI Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <KpiCard title="Weekomzet" current={currentTotals.omzet} prev={prevTotals.omzet} icon={Euro} />
          <KpiCard title="Aantal Klanten" current={currentTotals.klanten} prev={prevTotals.klanten} type="number" icon={Users} />
          <KpiCard title="Gem. Besteding" current={currentTotals.besteding} prev={prevTotals.besteding} type="currency2" icon={ShoppingCart} />
        </div>

        <Tabs defaultValue="dag" className="space-y-4">
          <TabsList className="w-full h-9 bg-muted/50 p-1">
            <TabsTrigger value="dag" className="flex-1 text-[10px] font-bold uppercase tracking-wider data-[state=active]:bg-background data-[state=active]:shadow-sm">
              <Layers className="h-3 w-3 mr-1.5" /> Dag
            </TabsTrigger>
            <TabsTrigger value="stapel" className="flex-1 text-[10px] font-bold uppercase tracking-wider data-[state=active]:bg-background data-[state=active]:shadow-sm">
              <LineChartIcon className="h-3 w-3 mr-1.5" /> Trend
            </TabsTrigger>
            <TabsTrigger value="vergelijking" className="flex-1 text-[10px] font-bold uppercase tracking-wider data-[state=active]:bg-background data-[state=active]:shadow-sm">
              <GitCompareArrows className="h-3 w-3 mr-1.5" /> YTD
            </TabsTrigger>
            <TabsTrigger value="derving" className="flex-1 text-[10px] font-bold uppercase tracking-wider data-[state=active]:bg-background data-[state=active]:shadow-sm">
              <AlertTriangle className="h-3 w-3 mr-1.5" /> Derving
            </TabsTrigger>
          </TabsList>

          <TabsContent value="dag" className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
            <Card>
              <CardHeader className="py-2 px-3 border-b flex flex-row items-center justify-between">
                <CardTitle className="text-xs font-bold flex items-center gap-2">
                  <Euro className="h-4 w-4 text-primary" /> Omzetverdeling per dag
                </CardTitle>
                <div className="flex items-center gap-4 text-[9px] font-bold uppercase text-muted-foreground">
                   <div className="flex items-center gap-1.5"><div className="w-2.5 h-2.5 rounded-sm bg-primary"></div> {year}</div>
                   <div className="flex items-center gap-1.5"><div className="w-2.5 h-2.5 rounded-sm bg-muted-foreground/30"></div> {year - 1}</div>
                </div>
              </CardHeader>
              <CardContent className="h-72 px-1 pb-4">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dayData} margin={{ top: 20, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.5} />
                    <XAxis dataKey="name" fontSize={10} fontWeight="bold" tickLine={false} axisLine={false} />
                    <YAxis fontSize={10} tickLine={false} axisLine={false} domain={yDomain} allowDataOverflow={true} />
                    <Tooltip 
                      cursor={{ fill: 'hsl(var(--muted))', opacity: 0.4 }}
                      contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)', fontSize: '11px' }}
                      formatter={(val: number) => [formatCurrency(val), '']}
                    />
                    <Bar dataKey="previous" fill="hsl(var(--muted-foreground))" opacity={0.3} radius={[4, 4, 0, 0]} name={String(year - 1)} />
                    <Bar dataKey="current" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} name={String(year)} />
                  </BarChart>
                </ResponsiveContainer>
                <div className="px-4 mt-2">
                  <div className="flex justify-between text-[10px] text-muted-foreground font-bold mb-1 uppercase tracking-tighter">
                    <span>Y-as schaal</span>
                    <span>Max: €{yDomain[1].toLocaleString()}</span>
                  </div>
                  <Slider 
                    min={2000} 
                    max={25000} 
                    step={1000} 
                    value={[yDomain[1]]} 
                    onValueChange={([val]) => setYDomain([0, val])} 
                    className="py-2"
                  />
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="stapel" className="space-y-4">
            <Card>
              <CardHeader className="py-2 px-3 border-b">
                <CardTitle className="text-xs font-bold">Wekelijkse Omzet Trend</CardTitle>
              </CardHeader>
              <CardContent className="h-64 px-1 pb-2">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.3} />
                    <XAxis dataKey="week" fontSize={9} tickLine={false} axisLine={false} interval={3} />
                    <YAxis fontSize={9} tickLine={false} axisLine={false} />
                    <Tooltip formatter={(v: any) => formatCurrency(v)} contentStyle={{ fontSize: '10px' }} />
                    <Legend iconType="circle" wrapperStyle={{ fontSize: '10px', paddingTop: '10px' }} />
                    <Line type="monotone" dataKey="previous" stroke="hsl(var(--muted-foreground))" strokeWidth={2} strokeDasharray="5 5" dot={false} name={String(year - 1)} />
                    <Line type="monotone" dataKey="current" stroke="hsl(var(--primary))" strokeWidth={3} dot={{ r: 3, fill: 'hsl(var(--primary))' }} name={String(year)} />
                  </LineChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="vergelijking" className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Card className="bg-primary/5 border-primary/20">
                <CardHeader className="py-2 px-3"><CardTitle className="text-[10px] uppercase text-primary font-black tracking-widest">YTD Omzet (W1-W{currentWeek})</CardTitle></CardHeader>
                <CardContent className="p-3 pt-0">
                  <div className="flex items-baseline gap-2">
                    <span className="text-2xl font-black text-primary">{formatCurrency(ytdData.omzet)}</span>
                    <span className={cn("text-xs font-bold", ytdData.omzet >= ytdPrev.omzet ? 'text-accent' : 'text-destructive')}>
                      {calcIndex(ytdData.omzet, ytdPrev.omzet)}%
                    </span>
                  </div>
                  <p className="text-[10px] text-muted-foreground font-bold mt-1">VJ: {formatCurrency(ytdPrev.omzet)}</p>
                </CardContent>
              </Card>
              <Card className="bg-accent/5 border-accent/20">
                <CardHeader className="py-2 px-3"><CardTitle className="text-[10px] uppercase text-accent font-black tracking-widest">YTD Klanten</CardTitle></CardHeader>
                <CardContent className="p-3 pt-0">
                  <div className="flex items-baseline gap-2">
                    <span className="text-2xl font-black text-accent">{ytdData.klanten.toLocaleString('nl-NL')}</span>
                    <span className={cn("text-xs font-bold", ytdData.klanten >= ytdPrev.klanten ? 'text-accent' : 'text-destructive')}>
                      {calcIndex(ytdData.klanten, ytdPrev.klanten)}%
                    </span>
                  </div>
                  <p className="text-[10px] text-muted-foreground font-bold mt-1">VJ: {ytdPrev.klanten.toLocaleString('nl-NL')}</p>
                </CardContent>
              </Card>
            </div>
            
            <Card>
              <CardHeader className="py-2 px-3 border-b">
                <CardTitle className="text-xs font-bold">Cumulatieve Omzet Vergelijking</CardTitle>
              </CardHeader>
              <CardContent className="h-64 px-1 pb-10">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={cumulativeTrendData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                    <defs>
                      <linearGradient id="colorCurr" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.3}/>
                        <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.3} />
                    <XAxis dataKey="week" fontSize={9} tickLine={false} axisLine={false} interval={4} />
                    <YAxis fontSize={9} tickLine={false} axisLine={false} tickFormatter={(v) => `€${v/1000}k`} />
                    <Tooltip formatter={(v: any) => formatCurrency(v)} contentStyle={{ fontSize: '10px' }} />
                    <Area type="monotone" dataKey="previous" stroke="hsl(var(--muted-foreground))" fill="transparent" strokeWidth={2} name={String(year - 1)} />
                    <Area type="monotone" dataKey="current" stroke="hsl(var(--primary))" fillOpacity={1} fill="url(#colorCurr)" strokeWidth={3} name={String(year)} />
                  </AreaChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="derving" className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <KpiCard title="Derving Bedrag (Week)" current={currentTotals.dervingEuro} prev={prevTotals.dervingEuro} icon={Euro} color="destructive" />
              <KpiCard title="Derving Percentage" current={currentTotals.dervingPercentage} prev={prevTotals.dervingPercentage} type="pct" icon={Percent} color="destructive" />
            </div>

            <Card className="border-destructive/30 bg-destructive/5">
              <CardHeader className="py-2 px-3 border-b border-destructive/20">
                <CardTitle className="text-xs font-bold text-destructive flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4" /> Jaar-tot-datum Derving
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4 grid grid-cols-2 gap-4">
                <div>
                  <p className="text-[10px] font-bold text-muted-foreground uppercase mb-1">Totaal YTD (€)</p>
                  <p className="text-2xl font-black text-destructive">{formatCurrency(ytdData.dervingEuro)}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold text-muted-foreground uppercase mb-1">Gemiddeld YTD (%)</p>
                  <p className="text-2xl font-black text-destructive">{ytdData.dervingPercentage.toFixed(2)}%</p>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
};

export default Dashboard;