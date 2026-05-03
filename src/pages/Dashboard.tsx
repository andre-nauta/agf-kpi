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

  const KpiCard = ({ title, value, index, icon: Icon, subValue, trend }: any) => (
    <Card className="overflow-hidden">
      <CardContent className="p-3">
        <div className="flex items-center justify-between mb-1">
          <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{title}</p>
          <Icon className="h-3.5 w-3.5 text-muted-foreground/50" />
        </div>
        <div className="flex items-baseline gap-2">
          <h3 className="text-xl font-bold tracking-tight">{value}</h3>
          {index !== undefined && (
            <span className={cn(
              "text-[10px] font-bold px-1.5 py-0.5 rounded-full",
              index >= 100 ? "bg-accent/10 text-accent" : "bg-destructive/10 text-destructive"
            )}>
              {index.toFixed(1)}
            </span>
          )}
        </div>
        {subValue && <p className="text-[10px] text-muted-foreground mt-1">{subValue}</p>}
      </CardContent>
    </Card>
  );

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
        <div className="flex items-center justify-between">
          <h1 className="text-sm font-bold uppercase tracking-widest text-muted-foreground flex items-center gap-2">
            <Layers className="h-4 w-4" /> Dashboard
          </h1>
          <div className="flex items-center gap-0.5 bg-muted rounded-md p-0.5">
            <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => { if (selectedWeek > 1) setSelectedWeek(w => w - 1); else { setYear(y => y - 1); setSelectedWeek(getWeeksInYear(year - 1)); } }}>
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            <span className="text-[10px] font-bold px-2 whitespace-nowrap">W{currentWeek}, {year}</span>
            <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => { if (selectedWeek < getWeeksInYear(year)) setSelectedWeek(w => w + 1); else { setYear(y => y + 1); setSelectedWeek(1); } }}>
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          <KpiCard title="Omzet" value={formatCurrency(currentTotals.omzet)} index={calcIndex(currentTotals.omzet, (ytdPrev.omzet / currentWeek))} icon={Euro} subValue={`YTD: ${formatCurrency(ytdData.omzet)}`} />
          <KpiCard title="Klanten" value={Math.round(currentTotals.klanten)} index={calcIndex(currentTotals.klanten, (ytdPrev.klanten / currentWeek))} icon={Users} subValue={`Totaal: ${ytdData.klanten.toLocaleString()}`} />
          <KpiCard title="Besteding" value={formatCurrency2(currentTotals.besteding)} index={calcIndex(currentTotals.besteding, ytdPrev.besteding)} icon={ShoppingCart} subValue={`VJ: ${formatCurrency2(ytdPrev.besteding)}`} />
          <KpiCard title="Derving" value={`${currentTotals.dervingPercentage.toFixed(2)}%`} icon={AlertTriangle} subValue={`€ ${currentTotals.dervingEuro}`} />
        </div>

        <Tabs defaultValue="dag" className="space-y-4">
          <TabsList className="w-full h-8 bg-muted/50 p-0.5">
            <TabsTrigger value="dag" className="flex-1 text-[10px] py-1">Dag</TabsTrigger>
            <TabsTrigger value="stapel" className="flex-1 text-[10px] py-1">Weken</TabsTrigger>
            <TabsTrigger value="vergelijking" className="flex-1 text-[10px] py-1">VJ Vergelijking</TabsTrigger>
          </TabsList>

          <TabsContent value="dag">
            <Card>
              <CardHeader className="py-2 px-3">
                <CardTitle className="text-xs font-bold flex items-center gap-2">
                  <CalendarDays className="h-3.5 w-3.5 text-primary" /> Omzet per dag W{currentWeek}
                </CardTitle>
              </CardHeader>
              <CardContent className="h-64 px-1 pb-2">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={DAYS.map(day => ({ name: DAY_LABELS[day], omzet: currentWeekData.days[day].omzet }))}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.5} />
                    <XAxis dataKey="name" fontSize={10} tickLine={false} axisLine={false} />
                    <YAxis fontSize={10} tickLine={false} axisLine={false} />
                    <Tooltip cursor={{ fill: 'hsl(var(--primary)/0.05)' }} contentStyle={{ fontSize: '10px', borderRadius: '8px' }} formatter={(val: number) => [formatCurrency(val), 'Omzet']} />
                    <Bar dataKey="omzet" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="stapel">
            <Card>
              <CardHeader className="py-2 px-3">
                <CardTitle className="text-xs font-bold flex items-center gap-2">
                  <Layers className="h-3.5 w-3.5 text-primary" /> Cumulatieve Omzet (YTD)
                </CardTitle>
              </CardHeader>
              <CardContent className="h-64 px-1 pb-2">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={Array.from({ length: currentWeek }, (_, i) => {
                    const w = i + 1;
                    const d = yearData.find(yd => yd.week === w);
                    const prevD = prevYearData.find(pd => pd.week === w);
                    return {
                      week: `W${w}`,
                      huidig: d ? weekTotals(d).omzet : 0,
                      vorig: prevD ? weekTotals(prevD).omzet : 0
                    };
                  })}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.3} />
                    <XAxis dataKey="week" fontSize={9} />
                    <YAxis fontSize={9} />
                    <Tooltip contentStyle={{ fontSize: '10px', borderRadius: '8px' }} />
                    <Legend iconType="circle" wrapperStyle={{ fontSize: '10px' }} />
                    <Area type="monotone" dataKey="huidig" stackId="1" stroke="hsl(var(--primary))" fill="hsl(var(--primary))" fillOpacity={0.6} />
                    <Area type="monotone" dataKey="vorig" stackId="2" stroke="hsl(var(--muted-foreground))" fill="hsl(var(--muted-foreground))" fillOpacity={0.2} />
                  </AreaChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="vergelijking">
            <Card>
              <CardHeader className="py-2 px-3">
                <CardTitle className="text-xs font-bold flex items-center gap-2">
                  <GitCompareArrows className="h-3.5 w-3.5 text-primary" /> {year - 1} vs {year} Index
                </CardTitle>
              </CardHeader>
              <CardContent className="h-64 px-1 pb-2">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={Array.from({ length: currentWeek }, (_, i) => {
                    const w = i + 1;
                    const curr = yearData.find(yd => yd.week === w);
                    const prev = prevYearData.find(pd => pd.week === w);
                    const index = (curr && prev && weekTotals(prev).omzet > 0) 
                      ? (weekTotals(curr).omzet / weekTotals(prev).omzet) * 100 
                      : null;
                    return { week: `W${w}`, index };
                  })}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.3} />
                    <XAxis dataKey="week" fontSize={9} />
                    <YAxis domain={[90, 'auto']} fontSize={9} />
                    <Tooltip contentStyle={{ fontSize: '10px', borderRadius: '8px' }} />
                    <Line type="monotone" dataKey="index" stroke="hsl(var(--accent))" strokeWidth={2} dot={{ r: 3, fill: 'hsl(var(--accent))' }} />
                    <Line type="dashed" dataKey={() => 100} stroke="hsl(var(--muted-foreground))" strokeDasharray="5 5" dot={false} name="Basis" />
                  </LineChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
};

export default Dashboard;