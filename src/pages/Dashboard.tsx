"use client";

import { useState, useMemo, useEffect } from 'react';
import { DAYS, DAY_LABELS, WeekData, weekTotals, calcBesteding, getWeeksInYear, getISOWeek } from '@/lib/kpi-types';
import { getYearData, getWeekData } from '@/lib/kpi-storage';
import { getArticleWeekData } from '@/lib/article-storage';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, ReferenceLine } from 'recharts';
import { ChevronLeft, ChevronRight, Layers, LayoutGrid, TrendingUp, BarChart3, LineChart as LineChartIcon, Euro, Users, ShoppingCart, AlertTriangle, Percent, Package, Weight } from 'lucide-react';
import { Slider } from '@/components/ui/slider';
import { AppMenu } from '@/components/AppMenu';
import { NavBar } from '@/components/NavBar';
import { LogoBanner } from '@/components/LogoBanner';
import DashboardKpiCard from '@/components/DashboardKpiCard';

// Helper to calculate dynamic domain from data values (ignoring nulls)
const calcDomain = (data: any[], key: string, buffer = 0.15): [number, number] => {
  const values = data.map(d => d[key]).filter((v): v is number => v !== null && v !== undefined && !isNaN(v));
  if (values.length === 0) return [0, 10];
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min;
  const buf = range * buffer;
  // Ensure a minimum lower bound of 1.2 for derving % (to show ~1.2% even if data starts lower)
  const lowerBound = key === 'currDervingPct' ? Math.max(1.2, Math.floor(Math.max(0, min - buf))) : Math.floor(Math.max(0, min - buf));
  return [lowerBound, Math.ceil(max + buf)];
};

const Dashboard = () => {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [selectedWeek, setSelectedWeek] = useState(getISOWeek(now));
  
  // Domains for charts (initialized with defaults, updated by useEffect)
  const [omzetYearDomain, setOmzetYearDomain] = useState<[number, number]>([0, 1]);
  const [klantenYearDomain, setKlantenYearDomain] = useState<[number, number]>([0, 1]);
  const [bestedingYearDomain, setBestedingYearDomain] = useState<[number, number]>([0, 1]);
  const [dervingEuroYearDomain, setDervingEuroYearDomain] = useState<[number, number]>([0, 1]);
  const [dervingPctYearDomain, setDervingPctYearDomain] = useState<[number, number]>([1.2, 5]); // Start at 1.2% for derving %
  
  const [omzetWeekDomain, setOmzetWeekDomain] = useState<[number, number]>([35000, 75000]);
  const [klantenWeekDomain, setKlantenWeekDomain] = useState<[number, number]>([5000, 9000]);
  const [bestedingWeekDomain, setBestedingWeekDomain] = useState<[number, number]>([6, 9]);
  const [dervingEuroWeekDomain, setDervingEuroWeekDomain] = useState<[number, number]>([400, 1600]);
  const [dervingPctWeekDomain, setDervingPctWeekDomain] = useState<[number, number]>([1, 3]);

  // Basic KPI data
  const ct = weekTotals(getWeekData(year, selectedWeek));
  const pt = weekTotals(getWeekData(year, selectedWeek - 1));

  // Article based data (Stuks / Gewicht)
  const getArticleTotals = (y: number, w: number) => {
    const art = getArticleWeekData(y, w);
    if (!art) return { stuks: 0, gewicht: 0 };
    let s = 0, g = 0;
    art.articles.forEach(a => {
      if (a.isWeighed) g += a.totaalAantal;
      else s += a.totaalAantal;
    });
    return { stuks: s, gewicht: g };
  };

  const currArt = useMemo(() => getArticleTotals(year, selectedWeek), [year, selectedWeek]);
  const prevArt = useMemo(() => getArticleTotals(year, selectedWeek - 1), [year, selectedWeek]);

  // Bouw één keer per (year,selectedWeek) alle benodigde week-totalen op
  const weekTotalsCache = useMemo(() => {
    const basic: Record<number, ReturnType<typeof weekTotals>> = {};
    const art: Record<number, { stuks: number; gewicht: number }> = {};
    for (let i = Math.max(1, selectedWeek - 7); i <= selectedWeek; i++) {
      basic[i] = weekTotals(getWeekData(year, i));
      art[i] = getArticleTotals(year, i);
    }
    return { basic, art };
  }, [year, selectedWeek]);
  
  // Calculate WoW Percentage
  const calcWow = (curr: number, prev: number) => {
    if (prev <= 0) return 0;
    return ((curr - prev) / prev) * 100;
  };

  // Rounded formatters
  const formatEuro = (n: number) => `€ ${Math.round(n).toLocaleString('nl-NL')}`;
  const formatEuroDec = (n: number) => `€ ${n.toLocaleString('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;  
  
  const getLast8WeeksData = (y: number, key: 'omzet' | 'klanten' | 'besteding' | 'dervingEuro' | 'dervingPercentage' | 'stuks' | 'gewicht') => {
    const data: { value: number }[] = [];
    for (let i = Math.max(1, selectedWeek - 7); i <= selectedWeek; i++) {
      if (key === 'stuks' || key === 'gewicht') {
        data.push({ value: weekTotalsCache.art[i][key] });
      } else {
        data.push({ value: (weekTotalsCache.basic[i] as any)[key] });
      }
    }
    return data;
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
        currOmzet: cTotals.omzet > 0 ? cTotals.omzet : null,
        prevOmzet: pTotals.omzet > 0 ? pTotals.omzet : null,
        currKlanten: cTotals.klanten > 0 ? cTotals.klanten : null,
        prevKlanten: pTotals.klanten > 0 ? pTotals.klanten : null,
        currBesteding: cTotals.besteding > 0 ? cTotals.besteding : null,
        prevBesteding: pTotals.besteding > 0 ? pTotals.besteding : null,
        currDervingEuro: cTotals.dervingEuro > 0 ? cTotals.dervingEuro : null,
        prevDervingEuro: pTotals.dervingEuro > 0 ? pTotals.dervingEuro : null,
        currDervingPct: cTotals.dervingPercentage > 0 ? cTotals.dervingPercentage : null,
        prevDervingPct: pTotals.dervingPercentage > 0 ? pTotals.dervingPercentage : null,
      };
    });
  }, [year]);

  // Update Year Domains dynamically when data changes
  useEffect(() => {
    setOmzetYearDomain(calcDomain(trendData, 'currOmzet'));
    setKlantenYearDomain(calcDomain(trendData, 'currKlanten'));
    setBestedingYearDomain(calcDomain(trendData, 'currBesteding'));
    setDervingEuroYearDomain(calcDomain(trendData, 'currDervingEuro'));
    setDervingPctYearDomain(prev => {
      const newDomain = calcDomain(trendData, 'currDervingPct');
      // Ensure lower bound is at least 1.2 for derving %
      return [Math.max(newDomain[0], 1.2), newDomain[1]];
    });
  }, [trendData]);

  // Bereken cumulatieve gemiddelden t/m de geselecteerde week
  const getCumulativeAverages = (y: number, maxWeek: number) => {
    const data = Array.from({ length: maxWeek }, (_, i) => {
      const basic = weekTotals(getWeekData(y, i + 1));
      const art = getArticleTotals(y, i + 1);
      return { ...basic, stuks: art.stuks, gewicht: art.gewicht };
    });

    const active = data.filter(d => d.omzet > 0);
    const sumOmzet = active.reduce((a, b) => a + b.omzet, 0);
    const sumKlanten = active.reduce((a, b) => a + b.klanten, 0);
    const sumDervEuro = active.reduce((a, b) => a + b.dervingEuro, 0);
    const sumDervPct = active.filter(d => d.dervingPercentage > 0).reduce((a, b) => a + b.dervingPercentage, 0);
    const dervCount = active.filter(d => d.dervingPercentage > 0).length;
    
    // Article stats
    const activeArt = data.filter(d => d.stuks > 0 || d.gewicht > 0);
    const sumStuks = activeArt.reduce((a, b) => a + b.stuks, 0);
    const sumGewicht = activeArt.reduce((a, b) => a + b.gewicht, 0);

    return {
      omzet: active.length > 0 ? sumOmzet / active.length : 0,
      klanten: active.length > 0 ? sumKlanten / active.length : 0,
      besteding: sumKlanten > 0 ? sumOmzet / sumKlanten : 0,
      dervEuro: active.length > 0 ? sumDervEuro / active.length : 0,
      dervPct: dervCount > 0 ? sumDervPct / dervCount : 0,
      stuks: activeArt.length > 0 ? sumStuks / activeArt.length : 0,
      gewicht: activeArt.length > 0 ? sumGewicht / activeArt.length : 0
    };
  };

  const currAvgs = useMemo(() => getCumulativeAverages(year, selectedWeek), [year, selectedWeek]);
  const prevAvgs = useMemo(() => getCumulativeAverages(year - 1, selectedWeek), [year, selectedWeek]);

  const calcIndex = (curr: number, prev: number) => {
    if (prev <= 0) return "100,0";
    return ((curr / prev) * 100).toFixed(1).replace('.', ',');
  };

  const dayChartData = useMemo(() => {
    const wd = getWeekData(year, selectedWeek);
    return DAYS.map(day => ({
      name: DAY_LABELS[day],
      value: wd.days[day].omzet,
    }));
  }, [year, selectedWeek]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-card">
        <LogoBanner />
        <div className="container mx-auto px-4 py-2 flex items-center justify-between">
          <NavBar />
          <AppMenu />
        </div>
      </header>

      <main className="container mx-auto px-2 py-4 space-y-3">
        <div className="flex items-center justify-end">
          <div className="flex items-center gap-0.5 bg-muted rounded-md p-0.5 shadow-inner">
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => { if (selectedWeek > 1) setSelectedWeek(w => w - 1); else { setYear(y => y - 1); setSelectedWeek(getWeeksInYear(year - 1)); } }}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <div className="px-3 py-1 bg-background rounded-sm shadow-sm">
              <span className="text-xs font-bold whitespace-nowrap">Week {selectedWeek}, {year}</span>
            </div>
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => { const max = getWeeksInYear(year); if (selectedWeek < max) setSelectedWeek(w => w + 1); else { setYear(y => y + 1); setSelectedWeek(1); } }}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Row 1: Omzet, Klanten, Besteding (3 columns always) */}
        <div className="grid grid-cols-3 gap-2">
          <DashboardKpiCard 
            title="Omzet" icon={Euro} variant="green"
            value={formatEuro(ct.omzet)} 
            wowPercentage={calcWow(ct.omzet, pt.omzet)}
            sparkData={getLast8WeeksData(year, 'omzet')}
            currentAvg={formatEuro(currAvgs.omzet)}
            prevAvg={formatEuro(prevAvgs.omzet)}
            index={calcIndex(currAvgs.omzet, prevAvgs.omzet)}
            selectedWeek={selectedWeek}
          />
          <DashboardKpiCard 
            title="Klanten" icon={Users} variant="blue"
            value={Math.round(ct.klanten).toLocaleString('nl-NL')} 
            wowPercentage={calcWow(ct.klanten, pt.klanten)}
            sparkData={getLast8WeeksData(year, 'klanten')}
            currentAvg={Math.round(currAvgs.klanten).toLocaleString('nl-NL')}
            prevAvg={Math.round(prevAvgs.klanten).toLocaleString('nl-NL')}
            index={calcIndex(currAvgs.klanten, prevAvgs.klanten)}
            selectedWeek={selectedWeek}
          />
          <DashboardKpiCard 
            title="Besteding" icon={ShoppingCart} variant="orange"
            value={formatEuroDec(ct.besteding)} 
            wowPercentage={calcWow(ct.besteding, pt.besteding)}
            sparkData={getLast8WeeksData(year, 'besteding')}
            currentAvg={formatEuroDec(currAvgs.besteding)}
            prevAvg={formatEuroDec(prevAvgs.besteding)}
            index={calcIndex(currAvgs.besteding, prevAvgs.besteding)}
            selectedWeek={selectedWeek}
          />
        </div>

        {/* Row 2: Stuks, Gewicht (2 columns) */}
        <div className="grid grid-cols-2 gap-2">
          <DashboardKpiCard 
            title="Stuks" icon={Package} variant="blue"
            value={Math.round(currArt.stuks).toLocaleString('nl-NL')} 
            wowPercentage={calcWow(currArt.stuks, prevArt.stuks)}
            sparkData={getLast8WeeksData(year, 'stuks')}
            currentAvg={Math.round(currAvgs.stuks).toLocaleString('nl-NL')}
            prevAvg={Math.round(prevAvgs.stuks).toLocaleString('nl-NL')}
            index={calcIndex(currAvgs.stuks, prevAvgs.stuks)}
            selectedWeek={selectedWeek}
          />
          <DashboardKpiCard 
            title="Gewicht" icon={Weight} variant="green"
            value={`${currArt.gewicht.toLocaleString('nl-NL', { maximumFractionDigits: 1 })} kg`} 
            wowPercentage={calcWow(currArt.gewicht, prevArt.gewicht)}
            sparkData={getLast8WeeksData(year, 'gewicht')}
            currentAvg={`${currAvgs.gewicht.toLocaleString('nl-NL', { maximumFractionDigits: 1 })} kg`}
            prevAvg={`${prevAvgs.gewicht.toLocaleString('nl-NL', { maximumFractionDigits: 1 })} kg`}
            index={calcIndex(currAvgs.gewicht, prevAvgs.gewicht)}
            selectedWeek={selectedWeek}
          />
        </div>

        {/* Row 3: Derving € and Derving % (2 columns) */}
        <div className="grid grid-cols-2 gap-2">
          <DashboardKpiCard 
            title="Derving €" icon={AlertTriangle} variant="red"
            value={formatEuro(ct.dervingEuro)} 
            wowPercentage={calcWow(ct.dervingEuro, pt.dervingEuro)}
            sparkData={getLast8WeeksData(year, 'dervingEuro')}
            currentAvg={formatEuro(currAvgs.dervEuro)}
            prevAvg={formatEuro(prevAvgs.dervEuro)}
            index={calcIndex(currAvgs.dervEuro, prevAvgs.dervEuro)}
            selectedWeek={selectedWeek}
            inverseColors={true}
          />
          <DashboardKpiCard 
            title="Derving %" icon={Percent} variant="orange"
            value={`${ct.dervingPercentage.toFixed(1)}%`} 
            wowPercentage={calcWow(ct.dervingPercentage, pt.dervingPercentage)}
            sparkData={getLast8WeeksData(year, 'dervingPercentage')}
            currentAvg={`${currAvgs.dervPct.toFixed(1)}%`}
            prevAvg={`${prevAvgs.dervPct.toFixed(1)}%`}
            index={calcIndex(currAvgs.dervPct, prevAvgs.dervPct)}
            selectedWeek={selectedWeek}
            inverseColors={true}
            targetValue={2.0}
          />
        </div>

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
                       <YAxis fontSize={10} tickLine={false} axisLine={false} tickFormatter={(v) => `€ ${Math.round(v)}`} />
                       <Tooltip cursor={{fill: '#f1f5f9'}} formatter={(v: any) => formatEuro(v)} contentStyle={{fontSize: '11px', borderRadius: '8px'}} />
                       <Bar dataKey="value" fill="#3b82f6" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                    </BarChart>
                 </ResponsiveContainer>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="week" className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-in fade-in">
             <Card>
              <CardHeader className="py-2 px-3 border-b"><CardTitle className="text-xs font-bold flex items-center gap-2"><Euro className="h-3.5 w-3.5" /> Omzet per week — {year}</CardTitle></CardHeader>
              <CardContent className="h-60 pt-4"><ResponsiveContainer><LineChart data={trendData.filter(d => d.currOmzet !== null)}><CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.5} /><XAxis dataKey="week" fontSize={9} interval={3} /><YAxis fontSize={9} /><Tooltip formatter={(v: any) => formatEuro(v)} /><Line type="monotone" dataKey="currOmzet" stroke="#3b82f6" strokeWidth={2} dot={{r:3}} isAnimationActive={false} /></LineChart></ResponsiveContainer></CardContent>
            </Card>
            <Card>
              <CardHeader className="py-2 px-3 border-b"><CardTitle className="text-xs font-bold flex items-center gap-2"><Users className="h-3.5 w-3.5" /> Klanten per week — {year}</CardTitle></CardHeader>
              <CardContent className="h-60 pt-4"><ResponsiveContainer><LineChart data={trendData.filter(d => d.currKlanten !== null)}><CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.5} /><XAxis dataKey="week" fontSize={9} interval={3} /><YAxis fontSize={9} /><Tooltip /><Line type="monotone" dataKey="currKlanten" stroke="#10b981" strokeWidth={2} dot={{r:3}} isAnimationActive={false} /></LineChart></ResponsiveContainer></CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="grafiek" className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-in fade-in">
             <Card>
              <CardHeader className="py-2 px-3 border-b"><CardTitle className="text-xs font-bold">Omzet per week — {year}</CardTitle></CardHeader>
              <CardContent className="h-64 pt-4">
                <ResponsiveContainer width="100%" height={180}>
                  <LineChart data={trendData.filter(d => d.currOmzet !== null)} margin={{ left: -10, right: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.5} />
                    <XAxis dataKey="week" fontSize={9} interval={3} />
                    <YAxis fontSize={9} domain={omzetYearDomain} allowDataOverflow={true} tickFormatter={(v) => `€${Math.round(v/1000)}k`} />
                    <Tooltip formatter={(v: any) => formatEuro(v)} />
                    <Line type="monotone" dataKey="currOmzet" stroke="#3b82f6" strokeWidth={2} dot={{r:3}} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
                <div className="px-4 mt-2 space-y-1">
                  <div className="flex justify-between text-[8px] font-bold text-muted-foreground uppercase"><span>{formatEuro(omzetYearDomain[0])}</span><span>Y-as schaal</span><span>{formatEuro(omzetYearDomain[1])}</span></div>
                  <Slider min={0} max={100000} step={1000} value={[omzetYearDomain[0], omzetYearDomain[1]]} onValueChange={(val: any) => setOmzetYearDomain([val[0], val[1]])} />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="py-2 px-3 border-b"><CardTitle className="text-xs font-bold">Klanten per week — {year}</CardTitle></CardHeader>
              <CardContent className="h-64 pt-4">
                <ResponsiveContainer width="100%" height={180}>
                  <LineChart data={trendData.filter(d => d.currKlanten !== null)} margin={{ left: -10, right: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.5} />
                    <XAxis dataKey="week" fontSize={9} interval={3} />
                    <YAxis fontSize={9} domain={klantenYearDomain} allowDataOverflow={true} />
                    <Tooltip /><Line type="monotone" dataKey="currKlanten" stroke="#10b981" strokeWidth={2} dot={{r:3}} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
                <div className="px-4 mt-2 space-y-1">
                  <div className="flex justify-between text-[8px] font-bold text-muted-foreground uppercase"><span>{klantenYearDomain[0]}</span><span>Y-as schaal</span><span>{klantenYearDomain[1]}</span></div>
                  <Slider min={0} max={15000} step={100} value={[klantenYearDomain[0], klantenYearDomain[1]]} onValueChange={(val: any) => setKlantenYearDomain([val[0], val[1]])} />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="py-2 px-3 border-b"><CardTitle className="text-xs font-bold">Gem. Besteding per week — {year}</CardTitle></CardHeader>
              <CardContent className="h-64 pt-4">
                <ResponsiveContainer width="100%" height={180}>
                  <LineChart data={trendData.filter(d => d.currBesteding! > 0)} margin={{ left: -10, right: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.5} />
                    <XAxis dataKey="week" fontSize={9} interval={3} />
                    <YAxis fontSize={9} domain={bestedingYearDomain} allowDataOverflow={true} tickFormatter={(v) => `€ ${Math.round(v)}`} />
                    <Tooltip formatter={(v: any) => formatEuroDec(v)} /><Line type="monotone" dataKey="currBesteding" stroke="#f59e0b" strokeWidth={2} dot={{r:3}} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
                <div className="px-4 mt-2 space-y-1">
                  <div className="flex justify-between text-[8px] font-bold text-muted-foreground uppercase"><span>€{bestedingYearDomain[0]}</span><span>Y-as schaal</span><span>€{bestedingYearDomain[1]}</span></div>
                  <Slider min={0} max={20} step={0.5} value={[bestedingYearDomain[0], bestedingYearDomain[1]]} onValueChange={(val: any) => setBestedingYearDomain([val[0], val[1]])} />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="py-2 px-3 border-b"><CardTitle className="text-xs font-bold">Derving € per week — {year}</CardTitle></CardHeader>
              <CardContent className="h-64 pt-4">
                <ResponsiveContainer width="100%" height={180}>
                  <LineChart data={trendData.filter(d => d.currDervingEuro! > 0)} margin={{ left: -10, right: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.5} />
                    <XAxis dataKey="week" fontSize={9} interval={3} />
                    <YAxis fontSize={9} domain={dervingEuroYearDomain} allowDataOverflow={true} tickFormatter={(v) => `€ ${Math.round(v)}`} />
                    <Tooltip formatter={(v: any) => formatEuro(v)} /><Legend verticalAlign="bottom" height={36} iconType="circle" wrapperStyle={{fontSize: '11px'}} />
                    <Line type="monotone" dataKey="currDervingEuro" stroke="#ef4444" strokeWidth={2} dot={{r:3}} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
                <div className="px-4 mt-2 space-y-1">
                  <div className="flex justify-between text-[8px] font-bold text-muted-foreground uppercase"><span>{formatEuro(dervingEuroYearDomain[0])}</span><span>Y-as schaal</span><span>{formatEuro(dervingEuroYearDomain[1])}</span></div>
                  <Slider min={0} max={5000} step={100} value={[dervingEuroYearDomain[0], dervingEuroYearDomain[1]]} onValueChange={(val: any) => setDervingEuroYearDomain([val[0], val[1]])} />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="py-2 px-3 border-b"><CardTitle className="text-xs font-bold">Derving % per week — {year}</CardTitle></CardHeader>
              <CardContent className="h-64 pt-4">
                <ResponsiveContainer width="100%" height={180}>
                  <LineChart data={trendData.filter(d => d.currDervingPct! > 0)} margin={{ left: -10, right: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.5} />
                    <XAxis dataKey="week" fontSize={9} interval={3} />
                    <YAxis fontSize={9} domain={dervingPctYearDomain} allowDataOverflow={true} tickFormatter={(v) => `${v.toFixed(1)}%`} />
                    <Tooltip formatter={(v: any) => `${parseFloat(v).toFixed(1)}%`} />
                    <ReferenceLine y={2} stroke="#94a3b8" strokeDasharray="3 3" label={{ position: 'right', value: 'Norm (2%)', fontSize: 8, fill: '#64748b' }} isAnimationActive={false} />
                    <Line type="monotone" dataKey="currDervingPct" stroke="#ea580c" strokeWidth={2} dot={{r:3}} isAnimationActive={false} />
                    {/* Legend removed per request */}
                  </LineChart>
                </ResponsiveContainer>
                <div className="px-4 mt-2 space-y-1">
                  <div className="flex justify-between text-[8px] font-bold text-muted-foreground uppercase"><span>{dervingPctYearDomain[0].toFixed(1)}%</span><span>Y-as schaal</span><span>{dervingPctYearDomain[1].toFixed(1)}%</span></div>
                  <Slider min={0} max={10} step={0.1} value={[dervingPctYearDomain[0], dervingPctYearDomain[1]]} onValueChange={(val: any) => setDervingPctYearDomain([val[0], val[1]])} />
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="jaar" className="grid grid-cols-1 md:grid-cols-2 gap-6 animate-in fade-in">
            <Card>
              <CardHeader className="py-2 px-3 border-b"><CardTitle className="text-xs font-bold">Omzet: {year} vs {year-1}</CardTitle></CardHeader>
              <CardContent className="p-1 h-[280px]">
                 <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={trendData} margin={{ top: 5, right: 5, left: -25, bottom: 0 }}>
                       <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.3} />
                       <XAxis dataKey="week" fontSize={9} interval={3} tickLine={false} axisLine={false} />
                       <YAxis fontSize={9} tickLine={false} axisLine={false} domain={omzetYearDomain} allowDataOverflow={true} tickFormatter={(v) => `€ ${Math.round(v/1000)}k`} />
                       <Tooltip formatter={(v: any) => formatEuro(v)} />
                       {/* Legend removed per request */}
                       <Line type="linear" dataKey="prevOmzet" name={String(year-1)} stroke="#cbd5e1" strokeWidth={1.5} dot={false} isAnimationActive={false} />
                       <Line type="linear" dataKey="currOmzet" name={String(year)} stroke="#2563eb" strokeWidth={2} dot={{r:2}} isAnimationActive={false} />
                    </LineChart>
                 </ResponsiveContainer>
                 <div className="px-2 pb-1 pt-1">
                    <div className="flex justify-between text-[9px] font-bold text-muted-foreground uppercase tracking-widest"><span>€ {Math.round(omzetYearDomain[0]).toLocaleString()}</span><span>Y-as schaal</span><span>€ {Math.round(omzetYearDomain[1]).toLocaleString()}</span></div>
                    <Slider min={0} max={100000} step={1000} value={[omzetYearDomain[0], omzetYearDomain[1]]} onValueChange={(val: any) => setOmzetYearDomain([val[0], val[1]])} />
                 </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="py-2 px-3 border-b"><CardTitle className="text-xs font-bold">Klanten: {year} vs {year-1}</CardTitle></CardHeader>
              <CardContent className="p-1 h-[280px]">
                 <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={trendData} margin={{ top: 5, right: 5, left: -25, bottom: 0 }}>
                       <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.3} />
                       <XAxis dataKey="week" fontSize={9} interval={3} tickLine={false} axisLine={false} />
                       <YAxis fontSize={9} tickLine={false} axisLine={false} domain={klantenYearDomain} allowDataOverflow={true} />
                       <Tooltip /><Legend verticalAlign="bottom" height={36} iconType="circle" wrapperStyle={{fontSize: '11px'}} />
                       {/* Legend removed per request */}
                       <Line type="linear" dataKey="prevKlanten" name={String(year-1)} stroke="#cbd5e1" strokeWidth={1.5} dot={false} isAnimationActive={false} />
                       <Line type="linear" dataKey="currKlanten" name={String(year)} stroke="#059669" strokeWidth={2} dot={{r:2}} isAnimationActive={false} />
                    </LineChart>
                 </ResponsiveContainer>
                 <div className="px-2 pb-1 pt-1">
                    <div className="flex justify-between text-[9px] font-bold text-muted-foreground uppercase tracking-widest"><span>{klantenYearDomain[0].toLocaleString()}</span><span>Y-as schaal</span><span>{klantenYearDomain[1].toLocaleString()}</span></div>
                    <Slider min={0} max={15000} step={100} value={[klantenYearDomain[0], klantenYearDomain[1]]} onValueChange={(val: any) => setKlantenYearDomain([val[0], val[1]])} />
                 </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="py-2 px-3 border-b"><CardTitle className="text-xs font-bold">Besteding: {year} vs {year-1}</CardTitle></CardHeader>
              <CardContent className="p-1 h-[280px]">
                 <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={trendData} margin={{ top: 5, right: 5, left: -25, bottom: 0 }}>
                       <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.3} />
                       <XAxis dataKey="week" fontSize={9} interval={3} tickLine={false} axisLine={false} />
                       <YAxis fontSize={9} tickLine={false} axisLine={false} domain={bestedingYearDomain} allowDataOverflow={true} tickFormatter={(v) => `€ ${Math.round(v)}`} />
                       <Tooltip formatter={(v: any) => formatEuroDec(v)} />
                       {/* Legend removed per request */}
                       <ReferenceLine y={2} stroke="#94a3b8" strokeDasharray="3 3" label={{ position: 'right', value: 'Norm (2%)', fontSize: 8, fill: '#64748b' }} isAnimationActive={false} />
                       <Line type="linear" dataKey="prevBesteding" name={String(year-1)} stroke="#cbd5e1" strokeWidth={1.5} dot={false} isAnimationActive={false} />
                       <Line type="linear" dataKey="currBesteding" name={String(year)} stroke="#f59e0b" strokeWidth={2} dot={{r:2}} isAnimationActive={false} />
                    </LineChart>
                 </ResponsiveContainer>
                 <div className="px-2 pb-1 pt-1">
                    <div className="flex justify-between text-[9px] font-bold text-muted-foreground uppercase tracking-widest"><span>€ {bestedingYearDomain[0]}</span><span>Y-as schaal</span><span>€ {bestedingYearDomain[1]}</span></div>
                    <Slider min={0} max={20} step={0.5} value={[bestedingYearDomain[0], bestedingYearDomain[1]]} onValueChange={(val: any) => setBestedingYearDomain([val[0], val[1]])} />
                 </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="py-2 px-3 border-b"><CardTitle className="text-xs font-bold">Derving €: {year} vs {year-1}</CardTitle></CardHeader>
              <CardContent className="p-1 h-[280px]">
                 <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={trendData} margin={{ top: 5, right: 5, left: -25, bottom: 0 }}>
                       <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.3} />
                       <XAxis dataKey="week" fontSize={9} interval={3} tickLine={false} axisLine={false} />
                       <YAxis fontSize={9} tickLine={false} axisLine={false} domain={dervingEuroYearDomain} allowDataOverflow={true} tickFormatter={(v) => `€ ${Math.round(v)}`} />
                       <Tooltip formatter={(v: any) => formatEuro(v)} />
                       {/* Legend removed per request */}
                       <Line type="linear" dataKey="prevDervingEuro" name={String(year-1)} stroke="#cbd5e1" strokeWidth={1.5} dot={false} isAnimationActive={false} />
                       <Line type="linear" dataKey="currDervingEuro" name={String(year)} stroke="#ef4444" strokeWidth={2} dot={{r:2}} isAnimationActive={false} />
                    </LineChart>
                 </ResponsiveContainer>
                 <div className="px-2 pb-1 pt-1">
                    <div className="flex justify-between text-[9px] font-bold text-muted-foreground uppercase tracking-widest"><span>€ {dervingEuroYearDomain[0]}</span><span>Y-as schaal</span><span>€ {dervingEuroYearDomain[1]}</span></div>
                    <Slider min={0} max={5000} step={100} value={[dervingEuroYearDomain[0], dervingEuroYearDomain[1]]} onValueChange={(val: any) => setDervingEuroYearDomain([val[0], val[1]])} />
                 </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="py-2 px-3 border-b"><CardTitle className="text-xs font-bold">Derving %: {year} vs {year-1}</CardTitle></CardHeader>
              <CardContent className="p-1 h-[280px]">
                 <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={trendData} margin={{ top: 5, right: 5, left: -25, bottom: 0 }}>
                       <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.3} />
                       <XAxis dataKey="week" fontSize={9} interval={3} tickLine={false} axisLine={false} />
                       <YAxis fontSize={9} tickLine={false} axisLine={false} domain={dervingPctYearDomain} allowDataOverflow={true} tickFormatter={(v) => `${v.toFixed(1)}%`} />
                       <Tooltip formatter={(v: any) => `${parseFloat(v).toFixed(1)}%`} />
                       {/* Legend removed per request */}
                       <ReferenceLine y={2} stroke="#94a3b8" strokeDasharray="3 3" label={{ position: 'right', value: 'Norm (2%)', fontSize: 8, fill: '#64748b' }} isAnimationActive={false} />
                       <Line type="linear" dataKey="prevDervingPct" name={String(year-1)} stroke="#cbd5e1" strokeWidth={1.5} dot={false} isAnimationActive={false} />
                       <Line type="linear" dataKey="currDervingPct" name={String(year)} stroke="#ea580c" strokeWidth={2} dot={{r:2}} isAnimationActive={false} />
                    </LineChart>
                 </ResponsiveContainer>
                 <div className="px-2 pb-1 pt-1">
                    <div className="flex justify-between text-[9px] font-bold text-muted-foreground uppercase tracking-widest"><span>{dervingPctYearDomain[0].toFixed(1)}%</span><span>Y-as schaal</span><span>{dervingPctYearDomain[1].toFixed(1)}%</span></div>
                    <Slider min={0} max={10} step={0.1} value={[dervingPctYearDomain[0], dervingPctYearDomain[1]]} onValueChange={(val: any) => setDervingPctYearDomain([val[0], val[1]])} />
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