"use client";

import { useState, useMemo } from 'react';
import { DAYS, DAY_LABELS, WeekData, weekTotals, calcBesteding, getWeeksInYear, getISOWeek } from '@/lib/kpi-types';
import { getYearData, getWeekData } from '@/lib/kpi-storage';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { ChevronLeft, ChevronRight, CalendarDays, Layers, LayoutGrid, TrendingUp, BarChart3, LineChart as LineChartIcon } from 'lucide-react';
import { Slider } from '@/components/ui/slider';
import { AppMenu } from '@/components/AppMenu';
import { NavBar } from '@/components/NavBar';
import { LogoBanner } from '@/components/LogoBanner';
import DashboardKpiCard from '@/components/DashboardKpiCard';

const Dashboard = () => {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [selectedWeek, setSelectedWeek] = useState(getISOWeek(now));
  
  const [omzetDomain, setOmzetDomain] = useState<[number, number]>([40000, 65000]);
  const [klantenDomain, setKlantenDomain] = useState<[number, number]>([5500, 8500]);

  const yearData = useMemo(() => getYearData(year), [year]);
  const prevYearData = useMemo(() => getYearData(year - 1), [year]);
  
  const currentWeekData = useMemo(() => getWeekData(year, selectedWeek), [year, selectedWeek]);
  const prevWeekData = useMemo(() => getWeekData(year - 1, selectedWeek), [year, selectedWeek]);
  
  const ct = weekTotals(currentWeekData);
  const pt = weekTotals(prevWeekData);

  const formatEuro = (n: number) => `€${n.toLocaleString('nl-NL', { maximumFractionDigits: 0 })}`;
  const formatEuroDec = (n: number) => `€${n.toLocaleString('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  
  const getSparklineData = (y: number, key: 'omzet' | 'klanten' | 'besteding' | 'dervingEuro' | 'dervingPercentage') => {
    return Array.from({ length: selectedWeek }, (_, i) => {
      const d = getWeekData(y, i + 1);
      const t = weekTotals(d);
      return { value: t[key] };
    });
  };

  const trendData = useMemo(() => {
    const weeks = Math.max(52, getWeeksInYear(year));
    return Array.from({ length: weeks }, (_, i) => {
      const w = i + 1;
      const curr = getWeekData(year, w);
      const prev = getWeekData(year - 1, w);
      const cTotals = weekTotals(curr);
      const pTotals = weekTotals(prev);
      
      return {
        week: `W${w}`,
        currOmzet: cTotals.omzet || null,
        prevOmzet: pTotals.omzet || null,
        currKlanten: cTotals.klanten || null,
        prevKlanten: pTotals.klanten || null,
        currBesteding: cTotals.besteding || null,
        currDervingEuro: cTotals.dervingEuro || null,
        currDervingPct: cTotals.dervingPercentage || null,
      };
    });
  }, [year]);

  const yearStats = useMemo(() => {
    const items = trendData.filter(d => d.currOmzet !== null);
    const sumOmzet = items.reduce((a, b) => a + (b.currOmzet || 0), 0);
    const sumKlanten = items.reduce((a, b) => a + (b.currKlanten || 0), 0);
    const sumDervEuro = items.reduce((a, b) => a + (b.currDervingEuro || 0), 0);
    const sumDervPct = items.filter(d => d.currDervingPct! > 0).reduce((a, b) => a + (b.currDervingPct || 0), 0);
    const dervCount = items.filter(d => d.currDervingPct! > 0).length;

    return {
      avgOmzet: items.length > 0 ? sumOmzet / items.length : 0,
      avgKlanten: items.length > 0 ? sumKlanten / items.length : 0,
      avgBesteding: sumKlanten > 0 ? sumOmzet / sumKlanten : 0,
      totalDervEuro: sumDervEuro,
      avgDervEuro: items.length > 0 ? sumDervEuro / items.length : 0,
      cumDervPct: dervCount > 0 ? sumDervPct / dervCount : 0
    };
  }, [trendData]);

  const index = (cur: number, prev: number) => {
    if (prev === 0) return 100;
    return (cur / prev) * 100;
  };

  const dayChartData = useMemo(() => {
    return DAYS.map(day => ({
      name: DAY_LABELS[day],
      value: currentWeekData.days[day].omzet
    }));
  }, [currentWeekData]);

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
        <div className="flex items-center justify-end">
          <div className="flex items-center gap-0.5 bg-muted rounded-md p-0.5 shadow-inner">
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={() => {
                if (selectedWeek > 1) setSelectedWeek(w => w - 1);
                else { setYear(y => y - 1); setSelectedWeek(getWeeksInYear(year - 1)); }
              }}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <div className="px-3 py-1 bg-background rounded-sm shadow-sm">
              <span className="text-xs font-bold whitespace-nowrap">Week {selectedWeek}, {year}</span>
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={() => {
                const max = getWeeksInYear(year);
                if (selectedWeek < max) setSelectedWeek(w => w + 1);
                else { setYear(y => y + 1); setSelectedWeek(1); }
              }}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* KPI Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-3">
          <DashboardKpiCard 
            title="Omzet" 
            value={formatEuro(ct.omzet)} 
            percentage={`${(index(ct.omzet, pt.omzet) - 100) >= 0 ? '+' : ''}${(index(ct.omzet, pt.omzet) - 100).toFixed(1)}%`}
            isPositive={ct.omzet >= pt.omzet}
            chartData={getSparklineData(year, 'omzet')}
            chartColor="#3b82f6"
            footerItems={[
              { label: "Gem.", value: formatEuro(yearStats.avgOmzet) },
              { label: "VJ", value: formatEuro(pt.omzet), subValue: index(ct.omzet, pt.omzet).toFixed(1), subValueColor: ct.omzet >= pt.omzet ? 'green' : 'red' }
            ]}
          />
          <DashboardKpiCard 
            title="Klanten" 
            value={Math.round(ct.klanten).toLocaleString('nl-NL')} 
            percentage={`${(index(ct.klanten, pt.klanten) - 100) >= 0 ? '+' : ''}${(index(ct.klanten, pt.klanten) - 100).toFixed(1)}%`}
            isPositive={ct.klanten >= pt.klanten}
            chartData={getSparklineData(year, 'klanten')}
            chartColor="#ef4444"
            variant="blue"
            footerItems={[
              { label: "Gem.", value: Math.round(yearStats.avgKlanten).toLocaleString('nl-NL') },
              { label: "VJ", value: Math.round(pt.klanten).toLocaleString('nl-NL'), subValue: index(ct.klanten, pt.klanten).toFixed(1), subValueColor: ct.klanten >= pt.klanten ? 'green' : 'red' }
            ]}
          />
          <DashboardKpiCard 
            title="Besteding" 
            value={formatEuroDec(ct.besteding)} 
            percentage={`${(index(ct.besteding, pt.besteding) - 100) >= 0 ? '+' : ''}${(index(ct.besteding, pt.besteding) - 100).toFixed(1)}%`}
            isPositive={ct.besteding >= pt.besteding}
            chartData={getSparklineData(year, 'besteding')}
            chartColor="#10b981"
            variant="red"
            footerItems={[
              { label: "Gem.", value: formatEuroDec(yearStats.avgBesteding) },
              { label: "VJ", value: formatEuroDec(pt.besteding), subValue: index(ct.besteding, pt.besteding).toFixed(1), subValueColor: ct.besteding >= pt.besteding ? 'green' : 'red' }
            ]}
          />
          <DashboardKpiCard 
            title="Derving €" 
            value={formatEuro(ct.dervingEuro)} 
            chartData={getSparklineData(year, 'dervingEuro')}
            chartColor="#10b981"
            variant="blue"
            footerItems={[
              { label: "Gem.", value: formatEuro(yearStats.avgDervEuro) },
              { label: "YTD", value: formatEuro(yearStats.totalDervEuro) }
            ]}
          />
          <DashboardKpiCard 
            title="% Derving %" 
            value={`${ct.dervingPercentage.toFixed(2)}%`} 
            chartData={getSparklineData(year, 'dervingPercentage')}
            chartColor="#10b981"
            variant="blue"
            footerItems={[
              { label: "Cum.", value: `${yearStats.cumDervPct.toFixed(2)}%` },
              { label: "Doel", value: "2,00%", subValue: "OK", subValueColor: 'neutral' }
            ]}
          />
        </div>

        {/* Tabs section */}
        <Tabs defaultValue="dag" className="space-y-4">
          <TabsList className="bg-muted/50 p-1 h-9">
            <TabsTrigger value="dag" className="text-[10px] font-bold uppercase gap-1.5"><Layers className="h-3 w-3" /> Dag</TabsTrigger>
            <TabsTrigger value="week" className="text-[10px] font-bold uppercase gap-1.5"><LayoutGrid className="h-3 w-3" /> Week</TabsTrigger>
            <TabsTrigger value="grafiek" className="text-[10px] font-bold uppercase gap-1.5"><LineChartIcon className="h-3 w-3" /> Grafiek</TabsTrigger>
            <TabsTrigger value="jaar" className="text-[10px] font-bold uppercase gap-1.5"><BarChart3 className="h-3 w-3" /> Jaar grafiek</TabsTrigger>
          </TabsList>

          <TabsContent value="dag" className="animate-in fade-in duration-300">
            <Card>
              <CardHeader className="py-2 px-3 border-b"><CardTitle className="text-xs font-bold">Omzet per dag — Week {selectedWeek}</CardTitle></CardHeader>
              <CardContent className="h-80 pt-6">
                 <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={dayChartData}>
                       <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.5} />
                       <XAxis dataKey="name" fontSize={10} tickLine={false} axisLine={false} />
                       <YAxis fontSize={10} tickLine={false} axisLine={false} tickFormatter={(v) => `€${v}`} />
                       <Tooltip cursor={{fill: '#f1f5f9'}} formatter={(v: any) => formatEuro(v)} contentStyle={{fontSize: '11px', borderRadius: '8px'}} />
                       <Bar dataKey="value" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                    </BarChart>
                 </ResponsiveContainer>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="week" className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-in fade-in">
            <Card>
              <CardHeader className="py-2 px-3 border-b"><CardTitle className="text-xs font-bold">Klanten per week — {year}</CardTitle></CardHeader>
              <CardContent className="h-60 pt-4"><ResponsiveContainer><LineChart data={trendData.filter(d => d.currKlanten !== null)}><CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.5} /><XAxis dataKey="week" fontSize={9} interval={2} /><YAxis fontSize={9} /><Tooltip /><Line type="monotone" dataKey="currKlanten" stroke="#10b981" strokeWidth={2} dot={{r:3}} /></LineChart></ResponsiveContainer></CardContent>
            </Card>
            <Card>
              <CardHeader className="py-2 px-3 border-b"><CardTitle className="text-xs font-bold">Gem. Besteding per week — {year}</CardTitle></CardHeader>
              <CardContent className="h-60 pt-4"><ResponsiveContainer><LineChart data={trendData.filter(d => d.currBesteding! > 0)}><CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.5} /><XAxis dataKey="week" fontSize={9} interval={2} /><YAxis fontSize={9} domain={['auto', 'auto']} /><Tooltip /><Line type="monotone" dataKey="currBesteding" stroke="#f59e0b" strokeWidth={2} dot={{r:3}} /></LineChart></ResponsiveContainer></CardContent>
            </Card>
            <Card>
              <CardHeader className="py-2 px-3 border-b"><CardTitle className="text-xs font-bold">Derving € per week — {year}</CardTitle></CardHeader>
              <CardContent className="h-60 pt-4"><ResponsiveContainer><LineChart data={trendData.filter(d => d.currDervingEuro! > 0)}><CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.5} /><XAxis dataKey="week" fontSize={9} interval={2} /><YAxis fontSize={9} /><Tooltip /><Line type="monotone" dataKey="currDervingEuro" stroke="#ef4444" strokeWidth={2} dot={{r:3}} /></LineChart></ResponsiveContainer></CardContent>
            </Card>
            <Card>
              <CardHeader className="py-2 px-3 border-b"><CardTitle className="text-xs font-bold">Derving % per week — {year}</CardTitle></CardHeader>
              <CardContent className="h-60 pt-4"><ResponsiveContainer><LineChart data={trendData.filter(d => d.currDervingPct! > 0)}><CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.5} /><XAxis dataKey="week" fontSize={9} interval={2} /><YAxis fontSize={9} /><Tooltip /><Line type="monotone" dataKey="currDervingPct" stroke="#ea580c" strokeWidth={2} dot={{r:3}} /></LineChart></ResponsiveContainer></CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="jaar" className="space-y-6 animate-in fade-in">
            {/* Omzet Comparison */}
            <Card>
              <CardHeader className="py-2 px-3 border-b"><CardTitle className="text-xs font-bold">Omzet: {year} vs {year-1}</CardTitle></CardHeader>
              <CardContent className="h-80 pt-6">
                 <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={trendData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                       <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.3} />
                       <XAxis dataKey="week" fontSize={9} interval={3} tickLine={false} axisLine={false} />
                       <YAxis fontSize={9} tickLine={false} axisLine={false} domain={omzetDomain} allowDataOverflow={true} tickFormatter={(v) => `€${v/1000}k`} />
                       <Tooltip formatter={(v: any) => formatEuro(v)} />
                       <Legend verticalAlign="bottom" height={36} iconType="circle" wrapperStyle={{fontSize: '11px'}} />
                       <Line type="monotone" dataKey="prevOmzet" name={String(year-1)} stroke="#cbd5e1" strokeWidth={1.5} dot={false} />
                       <Line type="monotone" dataKey="currOmzet" name={String(year)} stroke="#2563eb" strokeWidth={2} dot={{r:2}} />
                    </LineChart>
                 </ResponsiveContainer>
                 <div className="px-4 mt-4 space-y-1">
                    <div className="flex justify-between text-[9px] font-bold text-muted-foreground uppercase tracking-widest">
                       <span>€{omzetDomain[0].toLocaleString()}</span>
                       <span>Y-as bereik</span>
                       <span>€{omzetDomain[1].toLocaleString()}</span>
                    </div>
                    <Slider 
                      min={0} max={100000} step={1000} 
                      value={[omzetDomain[0], omzetDomain[1]]} 
                      onValueChange={(val: any) => setOmzetDomain([val[0], val[1]])} 
                    />
                 </div>
              </CardContent>
            </Card>

            {/* Klanten Comparison */}
            <Card>
              <CardHeader className="py-2 px-3 border-b"><CardTitle className="text-xs font-bold">Klanten: {year} vs {year-1}</CardTitle></CardHeader>
              <CardContent className="h-80 pt-6">
                 <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={trendData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                       <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.3} />
                       <XAxis dataKey="week" fontSize={9} interval={3} tickLine={false} axisLine={false} />
                       <YAxis fontSize={9} tickLine={false} axisLine={false} domain={klantenDomain} allowDataOverflow={true} />
                       <Tooltip />
                       <Line type="monotone" dataKey="prevKlanten" name={String(year-1)} stroke="#cbd5e1" strokeWidth={1.5} dot={false} />
                       <Line type="monotone" dataKey="currKlanten" name={String(year)} stroke="#059669" strokeWidth={2} dot={{r:2}} />
                    </LineChart>
                 </ResponsiveContainer>
                 <div className="px-4 mt-4 space-y-1">
                    <div className="flex justify-between text-[9px] font-bold text-muted-foreground uppercase tracking-widest">
                       <span>{klantenDomain[0].toLocaleString()}</span>
                       <span>Y-as bereik</span>
                       <span>{klantenDomain[1].toLocaleString()}</span>
                    </div>
                    <Slider 
                      min={0} max={15000} step={100} 
                      value={[klantenDomain[0], klantenDomain[1]]} 
                      onValueChange={(val: any) => setKlantenDomain([val[0], val[1]])} 
                    />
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