"use client";

import { useState, useMemo, useEffect } from 'react';
import { DAYS, DAY_LABELS, WeekData, weekTotals, calcBesteding, getWeeksInYear, getISOWeek, DayData } from '@/lib/kpi-types';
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
import { LoadingScreen } from '@/components/LoadingScreen';

const calcDomain = (data: any[], key: string, buffer = 0.15): [number, number] => {
  const values = data.map(d => d[key]).filter((v): v is number => v !== null && v !== undefined && !isNaN(v));
  if (values.length === 0) return [0, 10];
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min;
  const buf = range * buffer;
  const lowerBound = key === 'currDervingPct' ? Math.max(1.2, Math.floor(Math.max(0, min - buf))) : Math.floor(Math.max(0, min - buf));
  return [lowerBound, Math.ceil(max + buf)];
};

const Dashboard = () => {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [selectedWeek, setSelectedWeek] = useState(getISOWeek(now));
  const [loading, setLoading] = useState(true);
  
  // State voor alle berekende data
  const [kpiData, setKpiData] = useState<{
    ct: any, pt: any, currArt: any, prevArt: any, 
    trendData: any[], currAvgs: any, prevAvgs: any,
    sparkLines: Record<string, any[]>,
    dayChart: any[]
  } | null>(null);

  const [omzetYearDomain, setOmzetYearDomain] = useState<[number, number]>([0, 10000]);
  const [klantenYearDomain, setKlantenYearDomain] = useState<[number, number]>([0, 2000]);
  const [bestedingYearDomain, setBestedingYearDomain] = useState<[number, number]>([0, 15]);
  const [dervingEuroYearDomain, setDervingEuroYearDomain] = useState<[number, number]>([0, 1000]);
  const [dervingPctYearDomain, setDervingPctYearDomain] = useState<[number, number]>([1.2, 5]);

  useEffect(() => {
    const loadDashboardData = async () => {
      setLoading(true);
      
      // 1. Basis week data ophalen
      const cRaw = await getWeekData(year, selectedWeek);
      const pRaw = await getWeekData(year, selectedWeek - 1);
      const ct = weekTotals(cRaw);
      const pt = weekTotals(pRaw);

      // 2. Artikel totals
      const getArtTotals = async (y: number, w: number) => {
        const art = await getArticleWeekData(y, w);
        if (!art) return { stuks: 0, gewicht: 0 };
        let s = 0, g = 0;
        art.articles.forEach(a => { if (a.isWeighed) g += a.totaalAantal; else s += a.totaalAantal; });
        return { stuks: s, gewicht: g };
      };
      const currArt = await getArtTotals(year, selectedWeek);
      const prevArt = await getArtTotals(year, selectedWeek - 1);

      // 3. Trends & Averages (dit is zwaar, doen we in één loop)
      const weeks = Math.max(52, getWeeksInYear(year));
      const trendData = [];
      const allYearData = [];
      const prevYearData = [];

      for (let w = 1; w <= weeks; w++) {
        const curr = await getWeekData(year, w);
        const prev = await getWeekData(year - 1, w);
        const cart = await getArtTotals(year, w);
        const ct_w = weekTotals(curr);
        const pt_w = weekTotals(prev);
        
        trendData.push({
          week: `W${w}`,
          currOmzet: ct_w.omzet > 0 ? ct_w.omzet : null,
          prevOmzet: pt_w.omzet > 0 ? pt_w.omzet : null,
          currKlanten: ct_w.klanten > 0 ? ct_w.klanten : null,
          prevKlanten: pt_w.klanten > 0 ? pt_w.klanten : null,
          currBesteding: ct_w.besteding > 0 ? ct_w.besteding : null,
          prevBesteding: pt_w.besteding > 0 ? pt_w.besteding : null,
          currDervingEuro: ct_w.dervingEuro > 0 ? ct_w.dervingEuro : null,
          prevDervingEuro: pt_w.dervingEuro > 0 ? pt_w.dervingEuro : null,
          currDervingPct: ct_w.dervingPercentage > 0 ? ct_w.dervingPercentage : null,
          prevDervingPct: pt_w.dervingPercentage > 0 ? pt_w.dervingPercentage : null,
        });

        if (w <= selectedWeek) {
          if (ct_w.omzet > 0) allYearData.push({...ct_w, stuks: cart.stuks, gewicht: cart.gewicht});
          if (pt_w.omzet > 0) prevYearData.push(pt_w); // we hebben geen prevArt hier maar dat is ok
        }
      }

      const calcAvg = (arr: any[]) => {
        if (arr.length === 0) return { omzet: 0, klanten: 0, besteding: 0, dervEuro: 0, dervPct: 0, stuks: 0, gewicht: 0 };
        const sum = (key: string) => arr.reduce((a, b) => a + (b[key] || 0), 0);
        const omzet = sum('omzet') / arr.length;
        const klanten = sum('klanten') / arr.length;
        return {
          omzet, klanten,
          besteding: klanten > 0 ? sum('omzet') / sum('klanten') : 0,
          dervEuro: sum('dervingEuro') / arr.length,
          dervPct: arr.filter(x => x.dervingPercentage > 0).length > 0 ? arr.reduce((a,b) => a + (b.dervingPercentage || 0), 0) / arr.filter(x => x.dervingPercentage > 0).length : 0,
          stuks: sum('stuks') / arr.length,
          gewicht: sum('gewicht') / arr.length
        };
      };

      // 4. Sparklines (laatste 8 weken)
      const sparkLines: Record<string, any[]> = {};
      const metrics = ['omzet', 'klanten', 'besteding', 'dervingEuro', 'dervingPercentage'];
      metrics.forEach(m => {
        sparkLines[m] = trendData
          .slice(Math.max(0, selectedWeek - 8), selectedWeek)
          .map(d => ({ value: d[`curr${m.charAt(0).toUpperCase() + m.slice(1)}`] || 0 }));
      });
      // Speciaal voor stuks/gewicht (die zitten niet in trendData direct)
      sparkLines['stuks'] = []; sparkLines['gewicht'] = [];
      for (let i = Math.max(1, selectedWeek - 7); i <= selectedWeek; i++) {
        const a = await getArtTotals(year, i);
        sparkLines['stuks'].push({ value: a.stuks });
        sparkLines['gewicht'].push({ value: a.gewicht });
      }

      setKpiData({
        ct, pt, currArt, prevArt, trendData, 
        currAvgs: calcAvg(allYearData),
        prevAvgs: calcAvg(prevYearData),
        sparkLines,
        dayChart: DAYS.map(day => ({ name: DAY_LABELS[day], value: cRaw.days[day].omzet }))
      });

      // Update domains
      setOmzetYearDomain(calcDomain(trendData, 'currOmzet'));
      setKlantenYearDomain(calcDomain(trendData, 'currKlanten'));
      setBestedingYearDomain(calcDomain(trendData, 'currBesteding'));
      setDervingEuroYearDomain(calcDomain(trendData, 'currDervingEuro'));
      setDervingPctYearDomain([1.2, calcDomain(trendData, 'currDervingPct')[1]]);

      setLoading(false);
    };

    loadDashboardData();
  }, [year, selectedWeek]);

  const calcWow = (curr: number, prev: number) => (prev <= 0 ? 0 : ((curr - prev) / prev) * 100);
  const formatEuro = (n: number) => `€ ${Math.round(n).toLocaleString('nl-NL')}`;
  const formatEuroDec = (n: number) => `€ ${n.toLocaleString('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;  
  const calcIndex = (curr: number, prev: number) => (prev <= 0 ? "100,0" : ((curr / prev) * 100).toFixed(1).replace('.', ','));
  const fmtDiff = (n: number, prefix: string = "", isDec: boolean = false) => {
    const val = isDec ? n.toFixed(2).replace('.', ',') : Math.round(n).toLocaleString('nl-NL');
    return `${n >= 0 ? '+' : ''}${prefix}${val}`;
  };

  if (loading || !kpiData) return <LoadingScreen message="Dashboard data inladen..." />;

  const { ct, pt, currArt, prevArt, trendData, currAvgs, prevAvgs, sparkLines, dayChart } = kpiData;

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
        <div className="flex items-center justify-between">
          <h1 className="text-lg font-extrabold tracking-tight text-black ml-4">Dashboard</h1>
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

        <div className="grid grid-cols-3 gap-2">
          <DashboardKpiCard 
            title="Omzet" icon={Euro} variant="green"
            value={formatEuro(ct.omzet)} 
            wowPercentage={calcWow(ct.omzet, pt.omzet)}
            sparkData={sparkLines.omzet}
            currentAvg={formatEuro(currAvgs.omzet)}
            prevAvg={formatEuro(prevAvgs.omzet)}
            index={calcIndex(currAvgs.omzet, prevAvgs.omzet)}
            selectedWeek={selectedWeek}
            prevWeekVal={formatEuro(pt.omzet)}
            diffVal={fmtDiff(ct.omzet - pt.omzet, "€ ")}
            isDiffPositive={ct.omzet >= pt.omzet}
          />
          <DashboardKpiCard 
            title="Klanten" icon={Users} variant="blue"
            value={Math.round(ct.klanten).toLocaleString('nl-NL')} 
            wowPercentage={calcWow(ct.klanten, pt.klanten)}
            sparkData={sparkLines.klanten}
            currentAvg={Math.round(currAvgs.klanten).toLocaleString('nl-NL')}
            prevAvg={Math.round(prevAvgs.klanten).toLocaleString('nl-NL')}
            index={calcIndex(currAvgs.klanten, prevAvgs.klanten)}
            selectedWeek={selectedWeek}
            prevWeekVal={Math.round(pt.klanten).toLocaleString('nl-NL')}
            diffVal={fmtDiff(ct.klanten - pt.klanten)}
            isDiffPositive={ct.klanten >= pt.klanten}
          />
          <DashboardKpiCard 
            title="Besteding" icon={ShoppingCart} variant="orange"
            value={formatEuroDec(ct.besteding)} 
            wowPercentage={calcWow(ct.besteding, pt.besteding)}
            sparkData={sparkLines.besteding}
            currentAvg={formatEuroDec(currAvgs.besteding)}
            prevAvg={formatEuroDec(prevAvgs.besteding)}
            index={calcIndex(currAvgs.besteding, prevAvgs.besteding)}
            selectedWeek={selectedWeek}
            prevWeekVal={formatEuroDec(pt.besteding)}
            diffVal={fmtDiff(ct.besteding - pt.besteding, "€ ", true)}
            isDiffPositive={ct.besteding >= pt.besteding}
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <DashboardKpiCard 
            title="Stuks" icon={Package} variant="blue"
            value={Math.round(currArt.stuks).toLocaleString('nl-NL')} 
            wowPercentage={calcWow(currArt.stuks, prevArt.stuks)}
            sparkData={sparkLines.stuks}
            currentAvg={Math.round(currAvgs.stuks).toLocaleString('nl-NL')}
            prevAvg={Math.round(prevAvgs.stuks).toLocaleString('nl-NL')}
            index={calcIndex(currAvgs.stuks, prevAvgs.stuks)}
            selectedWeek={selectedWeek}
            prevWeekVal={Math.round(prevArt.stuks).toLocaleString('nl-NL')}
            diffVal={fmtDiff(currArt.stuks - prevArt.stuks)}
            isDiffPositive={currArt.stuks >= prevArt.stuks}
          />
          <DashboardKpiCard 
            title="Gewicht" icon={Weight} variant="green"
            value={`${currArt.gewicht.toLocaleString('nl-NL', { maximumFractionDigits: 1 })} kg`} 
            wowPercentage={calcWow(currArt.gewicht, prevArt.gewicht)}
            sparkData={sparkLines.gewicht}
            currentAvg={`${currAvgs.gewicht.toLocaleString('nl-NL', { maximumFractionDigits: 1 })} kg`}
            prevAvg={`${prevAvgs.gewicht.toLocaleString('nl-NL', { maximumFractionDigits: 1 })} kg`}
            index={calcIndex(currAvgs.gewicht, prevAvgs.gewicht)}
            selectedWeek={selectedWeek}
            prevWeekVal={`${prevArt.gewicht.toLocaleString('nl-NL', { maximumFractionDigits: 1 })} kg`}
            diffVal={fmtDiff(currArt.gewicht - prevArt.gewicht, "", true)}
            isDiffPositive={currArt.gewicht >= prevArt.gewicht}
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <DashboardKpiCard 
            title="Derving €" icon={AlertTriangle} variant="red"
            value={formatEuro(ct.dervingEuro)} 
            wowPercentage={calcWow(ct.dervingEuro, pt.dervingEuro)}
            sparkData={sparkLines.dervingEuro}
            currentAvg={formatEuro(currAvgs.dervEuro)}
            prevAvg={formatEuro(prevAvgs.dervEuro)}
            index={calcIndex(currAvgs.dervEuro, prevAvgs.dervEuro)}
            selectedWeek={selectedWeek}
            inverseColors={true}
            prevWeekVal={formatEuro(pt.dervingEuro)}
            diffVal={fmtDiff(ct.dervingEuro - pt.dervingEuro, "€ ")}
            isDiffPositive={ct.dervingEuro >= pt.dervingEuro}
          />
          <DashboardKpiCard 
            title="Derving %" icon={Percent} variant="orange"
            value={`${ct.dervingPercentage.toFixed(2)}%`} 
            wowPercentage={calcWow(ct.dervingPercentage, pt.dervingPercentage)}
            sparkData={sparkLines.dervingPercentage}
            currentAvg={`${currAvgs.dervPct.toFixed(2)}%`}
            prevAvg={`${prevAvgs.dervPct.toFixed(2)}%`}
            index={calcIndex(currAvgs.dervPct, prevAvgs.dervPct)}
            selectedWeek={selectedWeek}
            inverseColors={true}
            targetValue={2.0}
            prevWeekVal={`${pt.dervingPercentage.toFixed(2)}%`}
            diffVal={fmtDiff(ct.dervingPercentage - pt.dervingPercentage, "", true)}
            isDiffPositive={ct.dervingPercentage >= pt.dervingPercentage}
          />
        </div>

        <Tabs defaultValue="dag" className="space-y-4">
          <TabsList className="bg-muted/50 p-1 h-9">
            <TabsTrigger value="dag" className="text-[10px] font-bold uppercase gap-1.5"><Layers className="h-3 w-3" /> Dag</TabsTrigger>
            <TabsTrigger value="week" className="text-[10px] font-bold uppercase gap-1.5"><LayoutGrid className="h-3 w-3" /> Week</TabsTrigger>
            <TabsTrigger value="grafiek" className="text-[10px] font-bold uppercase gap-1.5"><LineChartIcon className="h-3 w-3" /> Grafiek</TabsTrigger>
            <TabsTrigger value="jaar" className="text-[10px] font-bold uppercase gap-1.5"><BarChart3 className="h-3 w-3" /> Jaar grafiek</TabsTrigger>
          </TabsList>

          <TabsContent value="dag">
            <Card><CardHeader className="py-2 px-3 border-b"><CardTitle className="text-xs font-bold">Omzet per dag — Week {selectedWeek}</CardTitle></CardHeader>
            <CardContent className="h-80 pt-6"><ResponsiveContainer width="100%" height="100%"><BarChart data={dayChart}><CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.5} /><XAxis dataKey="name" fontSize={10} tickLine={false} axisLine={false} /><YAxis fontSize={10} tickLine={false} axisLine={false} tickFormatter={(v) => `€ ${Math.round(v)}`} /><Tooltip cursor={{fill: '#f1f5f9'}} formatter={(v: any) => formatEuro(v)} contentStyle={{fontSize: '11px', borderRadius: '8px'}} /><Bar dataKey="value" fill="#3b82f6" radius={[4, 4, 0, 0]} isAnimationActive={false} /></BarChart></ResponsiveContainer></CardContent></Card>
          </TabsContent>
          
          <TabsContent value="week" className="grid grid-cols-1 md:grid-cols-2 gap-4">
             <Card><CardHeader className="py-2 px-3 border-b"><CardTitle className="text-xs font-bold flex items-center gap-2"><Euro className="h-3.5 w-3.5" /> Omzet per week — {year}</CardTitle></CardHeader>
              <CardContent className="h-60 pt-4"><ResponsiveContainer><LineChart data={trendData.filter(d => d.currOmzet !== null)}><CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.5} /><XAxis dataKey="week" fontSize={9} interval={3} /><YAxis fontSize={9} /><Tooltip formatter={(v: any) => formatEuro(v)} /><Line type="monotone" dataKey="currOmzet" stroke="#3b82f6" strokeWidth={2} dot={{r:3}} isAnimationActive={false} /></LineChart></ResponsiveContainer></CardContent></Card>
            <Card><CardHeader className="py-2 px-3 border-b"><CardTitle className="text-xs font-bold flex items-center gap-2"><Users className="h-3.5 w-3.5" /> Klanten per week — {year}</CardTitle></CardHeader>
              <CardContent className="h-60 pt-4"><ResponsiveContainer><LineChart data={trendData.filter(d => d.currKlanten !== null)}><CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.5} /><XAxis dataKey="week" fontSize={9} interval={3} /><YAxis fontSize={9} /><Tooltip /><Line type="monotone" dataKey="currKlanten" stroke="#10b981" strokeWidth={2} dot={{r:3}} isAnimationActive={false} /></LineChart></ResponsiveContainer></CardContent></Card>
          </TabsContent>

          <TabsContent value="grafiek" className="grid grid-cols-1 md:grid-cols-2 gap-4">
             <Card>
              <CardHeader className="py-2 px-3 border-b"><CardTitle className="text-xs font-bold">Omzet per week — {year}</CardTitle></CardHeader>
              <CardContent className="h-64 pt-4">
                <ResponsiveContainer width="100%" height={180}>
                  <LineChart data={trendData.filter(d => d.currOmzet !== null)} margin={{ left: -10, right: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.5} /><XAxis dataKey="week" fontSize={9} interval={3} /><YAxis fontSize={9} domain={omzetYearDomain} allowDataOverflow={true} tickFormatter={(v) => `€${Math.round(v/1000)}k`} /><Tooltip formatter={(v: any) => formatEuro(v)} /><Line type="monotone" dataKey="currOmzet" stroke="#3b82f6" strokeWidth={2} dot={{r:3}} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
                <div className="px-4 mt-2 space-y-1"><div className="flex justify-between text-[8px] font-bold text-muted-foreground uppercase"><span>{formatEuro(omzetYearDomain[0])}</span><span>Y-as schaal</span><span>{formatEuro(omzetYearDomain[1])}</span></div><Slider min={0} max={100000} step={1000} value={[omzetYearDomain[0], omzetYearDomain[1]]} onValueChange={(val: any) => setOmzetYearDomain([val[0], val[1]])} /></div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="py-2 px-3 border-b"><CardTitle className="text-xs font-bold">Klanten per week — {year}</CardTitle></CardHeader>
              <CardContent className="h-64 pt-4">
                <ResponsiveContainer width="100%" height={180}>
                  <LineChart data={trendData.filter(d => d.currKlanten !== null)} margin={{ left: -10, right: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.5} /><XAxis dataKey="week" fontSize={9} interval={3} /><YAxis fontSize={9} domain={klantenYearDomain} allowDataOverflow={true} /><Tooltip /><Line type="monotone" dataKey="currKlanten" stroke="#10b981" strokeWidth={2} dot={{r:3}} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
                <div className="px-4 mt-2 space-y-1"><div className="flex justify-between text-[8px] font-bold text-muted-foreground uppercase"><span>{klantenYearDomain[0]}</span><span>Y-as schaal</span><span>{klantenYearDomain[1]}</span></div><Slider min={0} max={15000} step={100} value={[klantenYearDomain[0], klantenYearDomain[1]]} onValueChange={(val: any) => setKlantenYearDomain([val[0], val[1]])} /></div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="jaar" className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card><CardHeader className="py-2 px-3 border-b"><CardTitle className="text-xs font-bold">Omzet: {year} vs {year-1}</CardTitle></CardHeader>
              <CardContent className="p-1 h-[280px]">
                 <ResponsiveContainer width="100%" height="100%"><LineChart data={trendData} margin={{ top: 5, right: 5, left: -25, bottom: 0 }}><CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.3} /><XAxis dataKey="week" fontSize={9} interval={3} tickLine={false} axisLine={false} /><YAxis fontSize={9} tickLine={false} axisLine={false} domain={omzetYearDomain} allowDataOverflow={true} tickFormatter={(v) => `€ ${Math.round(v/1000)}k`} /><Tooltip formatter={(v: any) => formatEuro(v)} /><Line type="linear" dataKey="prevOmzet" name={String(year-1)} stroke="#cbd5e1" strokeWidth={1.5} dot={false} isAnimationActive={false} /><Line type="linear" dataKey="currOmzet" name={String(year)} stroke="#2563eb" strokeWidth={2} dot={{r:2}} isAnimationActive={false} /></LineChart></ResponsiveContainer>
                 <div className="px-2 pb-1 pt-1"><div className="flex justify-between text-[9px] font-bold text-muted-foreground uppercase tracking-widest"><span>€ {Math.round(omzetYearDomain[0]).toLocaleString()}</span><span>Y-as schaal</span><span>€ {Math.round(omzetYearDomain[1]).toLocaleString()}</span></div><Slider min={0} max={100000} step={1000} value={[omzetYearDomain[0], omzetYearDomain[1]]} onValueChange={(val: any) => setOmzetYearDomain([val[0], val[1]])} /></div>
              </CardContent></Card>
            <Card><CardHeader className="py-2 px-3 border-b"><CardTitle className="text-xs font-bold">Klanten: {year} vs {year-1}</CardTitle></CardHeader>
              <CardContent className="p-1 h-[280px]">
                 <ResponsiveContainer width="100%" height="100%"><LineChart data={trendData} margin={{ top: 5, right: 5, left: -25, bottom: 0 }}><CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.3} /><XAxis dataKey="week" fontSize={9} interval={3} tickLine={false} axisLine={false} /><YAxis fontSize={9} tickLine={false} axisLine={false} domain={klantenYearDomain} allowDataOverflow={true} /><Tooltip /><Legend verticalAlign="bottom" height={36} iconType="circle" wrapperStyle={{fontSize: '11px'}} /><Line type="linear" dataKey="prevKlanten" name={String(year-1)} stroke="#cbd5e1" strokeWidth={1.5} dot={false} isAnimationActive={false} /><Line type="linear" dataKey="currKlanten" name={String(year)} stroke="#059669" strokeWidth={2} dot={{r:2}} isAnimationActive={false} /></LineChart></ResponsiveContainer>
                 <div className="px-2 pb-1 pt-1"><div className="flex justify-between text-[9px] font-bold text-muted-foreground uppercase tracking-widest"><span>{klantenYearDomain[0].toLocaleString()}</span><span>Y-as schaal</span><span>{klantenYearDomain[1].toLocaleString()}</span></div><Slider min={0} max={15000} step={100} value={[klantenYearDomain[0], klantenYearDomain[1]]} onValueChange={(val: any) => setKlantenYearDomain([val[0], val[1]])} /></div>
              </CardContent></Card>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
};

export default Dashboard;