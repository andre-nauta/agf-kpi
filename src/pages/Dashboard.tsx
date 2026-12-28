"use client";

import { useState, useMemo, useEffect } from 'react';
import { DAYS, DAY_LABELS, WeekData, weekTotals, calcBesteding, getWeeksInYear, getISOWeek } from '@/lib/kpi-types';
import { getYearData, getWeekData } from '@/lib/kpi-storage';
import { getArticleWeekData } from '@/lib/article-storage';
import { Button } from '@/components/ui/button';
import WeekPicker from '@/components/WeekPicker';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Customized, Tooltip, ResponsiveContainer, Legend, ReferenceLine, PieChart, Pie, Cell } from 'recharts';
import { ChevronLeft, ChevronRight, Layers, LayoutGrid, TrendingUp, BarChart3, LineChart as LineChartIcon, Euro, Users, ShoppingCart, AlertTriangle, Percent, Package, Weight, Gauge } from 'lucide-react';
import { Slider } from '@/components/ui/slider';
import { Header } from '@/components/Header';
import DashboardKpiCard from '@/components/DashboardKpiCard';
import { DashboardDailyPerformanceCard } from '@/components/DashboardDailyPerformanceCard';
import { DashboardDayYearChart } from '@/components/DashboardDayYearChart';
import { DashboardWeekStackChart } from '@/components/DashboardWeekStackChart';
import { DashboardWeekShareChart } from '@/components/DashboardWeekShareChart';
import DervingSharePieChart from '@/components/DervingSharePieChart';
import DervingGroupSparkCards from '@/components/DervingGroupSparkCards';
import DashboardOmzetCalendar from '@/components/DashboardOmzetCalendar';
import { YAxisSliderPopover } from '@/components/YAxisSliderPopover';
import { WeekReferenceLines } from '@/components/WeekReferenceLines';

// Weather utilities
import { getDateFromWeekAndDay } from '@/lib/weather-service';
import { getWeatherForDate } from '@/lib/weather-storage';
import { getTemperatureColor, getContrastColor } from '@/lib/weather-colors-storage';
import { getWmoDetails } from '@/lib/weather-wmo-storage';
import { getEventsForDay } from '@/lib/events-storage';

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
  
  const [omzetYearDomain, setOmzetYearDomain] = useState<[number, number]>([0, 1]);
    const [klantenYearDomain, setKlantenYearDomain] = useState<[number, number]>([0, 1]);
    const [bestedingYearDomain, setBestedingYearDomain] = useState<[number, number]>([0, 1]);
    const [dervingEuroYearDomain, setDervingEuroYearDomain] = useState<[number, number]>([0, 1]);
    const [dervingPctYearDomain, setDervingPctYearDomain] = useState<[number, number]>([1.2, 5]);
  
    const [omzetYearTicks, setOmzetYearTicks] = useState<number[] | undefined>(undefined);
    const [klantenYearTicks, setKlantenYearTicks] = useState<number[] | undefined>(undefined);
    const [bestedingYearTicks, setBestedingYearTicks] = useState<number[] | undefined>(undefined);
    const [dervingEuroYearTicks, setDervingEuroYearTicks] = useState<number[] | undefined>(undefined);
    const [dervingPctYearTicks, setDervingPctYearTicks] = useState<number[] | undefined>(undefined);

  // Determine the correct "previous week" handling year boundaries
  const prevWeekInfo = useMemo(() => {
    if (selectedWeek > 1) return { year, week: selectedWeek - 1 };
    const prevYear = year - 1;
    return { year: prevYear, week: getWeeksInYear(prevYear) };
  }, [year, selectedWeek]);

  const currentWeekData = getWeekData(year, selectedWeek);
  const previousWeekData = getWeekData(prevWeekInfo.year, prevWeekInfo.week);

  const ct = weekTotals(currentWeekData);
  const pt = weekTotals(previousWeekData);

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
  const prevArt = useMemo(() => getArticleTotals(prevWeekInfo.year, prevWeekInfo.week), [prevWeekInfo]);

  // Helper to get historical weeks crossing year boundaries
  const weekHistory = useMemo(() => {
    const history = [];
    let curY = year;
    let curW = selectedWeek;

    for (let i = 0; i < 8; i++) {
      const basic = weekTotals(getWeekData(curY, curW));
      const art = getArticleTotals(curY, curW);
      const fullWeekData = getWeekData(curY, curW);
      
      history.unshift({ 
        year: curY, 
        week: curW, 
        basic, 
        art,
        days: fullWeekData.days
      });
      
      curW--;
      if (curW < 1) {
        curY--;
        curW = getWeeksInYear(curY);
      }
    }
    return history;
  }, [year, selectedWeek]);
  
  const calcWow = (curr: number, prev: number) => {
    if (prev <= 0) return 0;
    return ((curr - prev) / prev) * 100;
  };

  const formatEuro = (n: number) => `€ ${Math.round(n).toLocaleString('nl-NL')}`;
  const formatEuroDec = (n: number) => `€ ${n.toLocaleString('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`; 
  
  const fmtDiff = (n: number, prefix: string = "", isDec: boolean = false) => {
    const val = isDec ? n.toFixed(2).replace('.', ',') : Math.round(n).toLocaleString('nl-NL');
    return `${n >= 0 ? '+' : ''}${prefix}${val}`;
  };

  const getSparkData = (key: 'omzet' | 'klanten' | 'besteding' | 'dervingEuro' | 'dervingPercentage' | 'stuks' | 'gewicht') => {
    return weekHistory.map(h => {
      if (key === 'stuks' || key === 'gewicht') {
        return { value: h.art[key] };
      }
      return { value: (h.basic as any)[key] };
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

  useEffect(() => {
    setOmzetYearDomain(calcDomain(trendData, 'currOmzet'));
    setKlantenYearDomain(calcDomain(trendData, 'currKlanten'));
    setBestedingYearDomain(calcDomain(trendData, 'currBesteding'));
    setDervingEuroYearDomain(calcDomain(trendData, 'currDervingEuro'));
    setDervingPctYearDomain(prev => {
      const newDomain = calcDomain(trendData, 'currDervingPct');
      return [Math.max(newDomain[0], 1.2), newDomain[1]];
    });
  }, [trendData]);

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

  // Retrieve weather & detailed metrics for the 6 daily rows
  const dailyKpiDataList = useMemo(() => {
    return DAYS.map(day => {
      const curDay = currentWeekData.days[day] || { omzet: 0, klanten: 0 };
      const prevDay = previousWeekData.days[day] || { omzet: 0, klanten: 0 };

      const curBesteding = calcBesteding(curDay.omzet, curDay.klanten);
      const prevBesteding = calcBesteding(prevDay.omzet, prevDay.klanten);

      const date = getDateFromWeekAndDay(year, selectedWeek, day);
      const weather = getWeatherForDate(date);
      let weatherInfo = null;

      if (weather) {
        const details = getWmoDetails(weather.wmoCode);
        const bgColor = getTemperatureColor(weather.maxTemp);
        const textColor = getContrastColor(bgColor);
        weatherInfo = {
          maxTemp: weather.maxTemp,
          icon: details.icon,
          bgColor,
          textColor,
          description: details.description
        };
      }

      // Format date in Dutch (e.g. "maandag 15 jun")
      let dateLabel = "—";
      if (date) {
        const parsedDate = new Date(date);
        if (!isNaN(parsedDate.getTime())) {
          dateLabel = parsedDate.toLocaleDateString('nl-NL', { day: 'numeric', month: 'short' });
        }
      }

      // Generate sparkData for this day specifically across year boundaries
      const sparkData = weekHistory.map(h => {
        const d = h.days[day] || { omzet: 0, klanten: 0 };
        return {
          omzet: d.omzet || 0,
          klanten: d.klanten || 0,
          besteding: calcBesteding(d.omzet, d.klanten) || 0
        };
      });

      return {
        day,
        dayLabel: day.charAt(0).toUpperCase() + day.slice(1),
        dateLabel,
        current: {
          omzet: curDay.omzet,
          klanten: curDay.klanten,
          besteding: curBesteding
        },
        previous: {
          omzet: prevDay.omzet,
          klanten: prevDay.klanten,
          besteding: prevBesteding
        },
        sparkData,
        weather: weatherInfo,
        events: date ? getEventsForDay(date) : []
      };
    });
  }, [year, selectedWeek, currentWeekData, previousWeekData, weekHistory]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />

      <main className="container mx-auto max-w-6xl px-2 py-4 space-y-3 lg:px-4">
        <div className="flex items-center justify-between">
          <h1 className="text-lg font-extrabold tracking-tight text-black ml-4 flex items-center"><Gauge className="mr-2 h-5 w-5" />Dashboard</h1>
          <div className="flex items-center gap-0.5">
                      <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => { if (selectedWeek > 1) setSelectedWeek(w => w - 1); else { setYear(y => y - 1); setSelectedWeek(getWeeksInYear(year - 1)); } }}>
                        <ChevronLeft className="h-4 w-4" />
                      </Button>
                      <WeekPicker
                        year={year}
                        week={selectedWeek}
                        onYearChange={setYear}
                        onWeekChange={setSelectedWeek}
                      />
                      <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => { const max = getWeeksInYear(year); if (selectedWeek < max) setSelectedWeek(w => w + 1); else { setYear(y => y + 1); setSelectedWeek(1); } }}>
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
        </div>

        {/* Omzetkalender */}
        <DashboardOmzetCalendar year={year} selectedWeek={selectedWeek} onWeekChange={setSelectedWeek} />

        {/* 3 Main KPI Cards */}
        <div className="grid grid-cols-3 gap-2">
          <DashboardKpiCard 
            title="Omzet" icon={Euro} variant="green"
            value={formatEuro(ct.omzet)} 
            wowPercentage={calcWow(ct.omzet, pt.omzet)}
            sparkData={getSparkData('omzet')}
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
            sparkData={getSparkData('klanten')}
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
            sparkData={getSparkData('besteding')}
            currentAvg={formatEuroDec(currAvgs.besteding)}
            prevAvg={formatEuroDec(prevAvgs.besteding)}
            index={calcIndex(currAvgs.besteding, prevAvgs.besteding)}
            selectedWeek={selectedWeek}
            prevWeekVal={formatEuroDec(pt.besteding)}
            diffVal={fmtDiff(ct.besteding - pt.besteding, "€ ", true)}
            isDiffPositive={ct.besteding >= pt.besteding}
          />
        </div>

        {/* Elegant Unified Row Card instead of 6 separate duplicated ones */}
        <DashboardDailyPerformanceCard daysData={dailyKpiDataList} />

        <div className="grid grid-cols-2 gap-2">
          <DashboardKpiCard 
            title="Stuks" icon={Package} variant="blue"
            value={Math.round(currArt.stuks).toLocaleString('nl-NL')} 
            wowPercentage={calcWow(currArt.stuks, prevArt.stuks)}
            sparkData={getSparkData('stuks')}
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
            sparkData={getSparkData('gewicht')}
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
            sparkData={getSparkData('dervingEuro')}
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
            sparkData={getSparkData('dervingPercentage')}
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

        <div className="space-y-3 lg:grid lg:grid-cols-2 lg:items-start lg:gap-3 lg:space-y-0">
          {/* Dervingsaandeel per bestelgroep (pie chart) */}
          <DervingSharePieChart year={year} week={selectedWeek} />
          {/* Derving per bestelgroep incl. top 5 derving van de week */}
          <DervingGroupSparkCards year={year} week={selectedWeek} />
        </div>
       
                
        <Tabs defaultValue="dag" className="space-y-4">
          <TabsList className="bg-muted/50 p-1 h-9">
            <TabsTrigger value="dag" className="text-[10px] font-bold uppercase gap-1.5"><Layers className="h-3 w-3" /> Dag</TabsTrigger>
            <TabsTrigger value="week" className="text-[10px] font-bold uppercase gap-1.5"><LayoutGrid className="h-3 w-3" /> Week</TabsTrigger>
            <TabsTrigger value="grafiek" className="text-[10px] font-bold uppercase gap-1.5"><LineChartIcon className="h-3 w-3" /> Grafiek</TabsTrigger>
            <TabsTrigger value="jaar" className="text-[10px] font-bold uppercase gap-1.5"><BarChart3 className="h-3 w-3" /> Jaar grafiek</TabsTrigger>
          </TabsList>

          <TabsContent value="dag" className="space-y-4 animate-in fade-in duration-300">
            <Card>
              <CardHeader className="py-2 px-3 border-b"><CardTitle className="text-xs font-bold">Omzet per dag — Week {selectedWeek}</CardTitle></CardHeader>
              <CardContent className="h-80 pt-6">
                 <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={dayChartData}>
                       <CartesianGrid stroke="hsl(var(--border))" strokeOpacity={0.7} strokeDasharray="3 3" vertical={false} />
                       <XAxis dataKey="name" fontSize={10} tickLine={false} axisLine={false} />
                       <YAxis fontSize={10} tickLine={false} axisLine={false} tickFormatter={(v) => `€ ${Math.round(v)}`} />
                       <Tooltip cursor={{fill: '#f1f5f9'}} formatter={(v: any) => formatEuro(v)} contentStyle={{fontSize: '11px', borderRadius: '8px'}} />
                       <Bar dataKey="value" fill="#3b82f6" radius={[4, 4, 0, 0]}  isAnimationActive={false} />
                    </BarChart>
                 </ResponsiveContainer>
              </CardContent>
            </Card>
            <DashboardDayYearChart year={year} />
          </TabsContent>

          <TabsContent value="week" className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-in fade-in">
             <Card>
              <CardHeader className="py-2 px-3 border-b"><CardTitle className="text-xs font-bold flex items-center gap-2"><Euro className="h-3.5 w-3.5" /> Omzet per week — {year}</CardTitle></CardHeader>
              <CardContent className="h-60 pt-4"><ResponsiveContainer><LineChart data={trendData.filter(d => d.currOmzet !== null)}><CartesianGrid stroke="hsl(var(--border))" strokeOpacity={0.7} strokeDasharray="3 3" vertical={false} /><Customized component={WeekReferenceLines} labelFormat="W" /><XAxis dataKey="week" fontSize={9} interval={3} /><YAxis fontSize={9} /><Tooltip formatter={(v: any) => formatEuro(v)} /><Line type="linear" dataKey="currOmzet" stroke="#3b82f6" strokeWidth={2} dot={{ r: 2 }}  isAnimationActive={false} /></LineChart></ResponsiveContainer></CardContent>
            </Card>
            <Card>
              <CardHeader className="py-2 px-3 border-b"><CardTitle className="text-xs font-bold flex items-center gap-2"><Users className="h-3.5 w-3.5" /> Klanten per week — {year}</CardTitle></CardHeader>
              <CardContent className="h-60 pt-4"><ResponsiveContainer><LineChart data={trendData.filter(d => d.currKlanten !== null)}><CartesianGrid stroke="hsl(var(--border))" strokeOpacity={0.7} strokeDasharray="3 3" vertical={false} /><Customized component={WeekReferenceLines} labelFormat="W" /><XAxis dataKey="week" fontSize={9} interval={3} /><YAxis fontSize={9} /><Tooltip /><Line type="linear" dataKey="currKlanten" stroke="#10b981" strokeWidth={2} dot={{ r: 2 }}  isAnimationActive={false} /></LineChart></ResponsiveContainer></CardContent>
             </Card>
             <DashboardWeekStackChart year={year} className="md:col-span-2" />
             <DashboardWeekStackChart year={year} metric="klanten" className="md:col-span-2" />
             <DashboardWeekShareChart year={year} className="md:col-span-2" />
             <DashboardWeekShareChart year={year} metric="klanten" className="md:col-span-2" />
           </TabsContent>

          <TabsContent value="grafiek" className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-in fade-in">
             <Card>
                                       <CardHeader className="py-2 px-3 border-b flex flex-row items-center justify-between">
                                         <CardTitle className="text-xs font-bold">Omzet per week — {year}</CardTitle>
                                          <YAxisSliderPopover
                                                                                      domain={omzetYearDomain}
                                                                                      onDomainChange={setOmzetYearDomain}
                                                                                      onNiceTicksChange={(ticks, niceDomain) => {
                                                                                        setOmzetYearTicks(ticks);
                                                                                        if (niceDomain) setOmzetYearDomain(niceDomain);
                                                                                      }}
                                                                                      min={0}
                                                                                      max={100000}
                                                                                      step={1000}
                                                                                      formatValue={(v) => `€${Math.round(v/1000)}k`}
                                                                                      autoDomain={calcDomain(trendData, 'currOmzet')}
                                                                                    />
                                                                                 </CardHeader>
                                                                     <CardContent className="h-64 pt-0 pb-0 px-0">
                                                                       <ResponsiveContainer width="100%" height="100%">
                                                                         <LineChart data={trendData.filter(d => d.currOmzet !== null)} margin={{ left: -20, right: 10, top: 5, bottom: 0 }}>
                                                                           <CartesianGrid stroke="hsl(var(--border))" strokeOpacity={0.7} strokeDasharray="3 3" vertical={false} />
                                                                           <Customized component={WeekReferenceLines} labelFormat="W" />
                                                                           <XAxis dataKey="week" fontSize={9} interval={3} />
                                                                           <YAxis fontSize={9} domain={omzetYearDomain} allowDataOverflow={true} tickFormatter={(v) => `€${Math.round(v/1000)}k`} ticks={omzetYearTicks} />
                                                                           <Tooltip formatter={(v: any) => formatEuro(v)} />
                                                                           <Line type="linear" dataKey="currOmzet" stroke="#3b82f6" strokeWidth={2} dot={{ r: 2 }}  isAnimationActive={false} />
                                                                         </LineChart>
                                                                       </ResponsiveContainer>
                                                                     </CardContent>
                                                                   </Card>
                                          
                                                      <Card>
                                                                                <CardHeader className="py-2 px-3 border-b flex flex-row items-center justify-between">
                                                                                  <CardTitle className="text-xs font-bold">Klanten per week — {year}</CardTitle>
                                                                                  <YAxisSliderPopover
                                                                                    domain={klantenYearDomain}
                                                                                    onDomainChange={setKlantenYearDomain}
                                                                                    onNiceTicksChange={(ticks, niceDomain) => {
                                                                                      setKlantenYearTicks(ticks);
                                                                                      if (niceDomain) setKlantenYearDomain(niceDomain);
                                                                                    }}
                                                                                    min={0}
                                                                                    max={15000}
                                                                                    step={100}
                                                                                    formatValue={(v) => v.toString()}
                                                                                    autoDomain={calcDomain(trendData, 'currKlanten')}
                                                                                  />
                                                                                </CardHeader>
                          <CardContent className="h-64 pt-0 pb-0 px-0">
                            <ResponsiveContainer width="100%" height="100%">
                              <LineChart data={trendData.filter(d => d.currKlanten !== null)} margin={{ left: -20, right: 10, top: 5, bottom: 0 }}>
                                <CartesianGrid stroke="hsl(var(--border))" strokeOpacity={0.7} strokeDasharray="3 3" vertical={false} />
                                <Customized component={WeekReferenceLines} labelFormat="W" />
                                <XAxis dataKey="week" fontSize={9} interval={3} />
                                <YAxis fontSize={9} domain={klantenYearDomain} allowDataOverflow={true} ticks={klantenYearTicks} />
                                <Tooltip /><Line type="linear" dataKey="currKlanten" stroke="#10b981" strokeWidth={2} dot={{ r: 2 }}  isAnimationActive={false} />
                              </LineChart>
                            </ResponsiveContainer>
                          </CardContent>
                        </Card>

            <Card>
                                      <CardHeader className="py-2 px-3 border-b flex flex-row items-center justify-between">
                                        <CardTitle className="text-xs font-bold">Gem. Besteding per week — {year}</CardTitle>
                                                                                <YAxisSliderPopover
                                                                                  domain={bestedingYearDomain}
                                                                                  onDomainChange={setBestedingYearDomain}
                                                                                  onNiceTicksChange={(ticks, niceDomain) => {
                                                                                    setBestedingYearTicks(ticks);
                                                                                    if (niceDomain) setBestedingYearDomain(niceDomain);
                                                                                  }}
                                                                                  min={0}
                                                                                  max={20}
                                                                                  step={0.1}
                                                                                  formatValue={(v) => `€${v.toFixed(2)}`}
                                                                                  autoDomain={calcDomain(trendData, 'currBesteding')}
                                                                                />
                                                                              </CardHeader>
                                                                  <CardContent className="h-64 pt-0 pb-0 px-0">
                                                                    <ResponsiveContainer width="100%" height="100%">
                                                                      <LineChart data={trendData.filter(d => d.currBesteding! > 0)} margin={{ left: -20, right: 10, top: 5, bottom: 0 }}>
                                                                        <CartesianGrid stroke="hsl(var(--border))" strokeOpacity={0.7} strokeDasharray="3 3" vertical={false} />
                                                                        <Customized component={WeekReferenceLines} labelFormat="W" />
                                                                        <XAxis dataKey="week" fontSize={9} interval={3} />
                                                                        <YAxis fontSize={9} domain={bestedingYearDomain} allowDataOverflow={true} tickFormatter={(v) => `€${v.toFixed(2)}`} ticks={bestedingYearTicks} />
                                                                        <Tooltip formatter={(v: any) => formatEuroDec(v)} /><Line type="linear" dataKey="currBesteding" stroke="#f59e0b" strokeWidth={2} dot={{ r: 2 }}  isAnimationActive={false} />
                                                                      </LineChart>
                                                                    </ResponsiveContainer>
                                                                  </CardContent>
                                                                </Card>

            <Card>
                          <CardHeader className="py-2 px-3 border-b flex flex-row items-center justify-between">
                            <CardTitle className="text-xs font-bold">Derving € per week — {year}</CardTitle>
                                                        <YAxisSliderPopover
                                                          domain={dervingEuroYearDomain}
                                                          onDomainChange={setDervingEuroYearDomain}
                                                          onNiceTicksChange={(ticks, niceDomain) => {
                                                            setDervingEuroYearTicks(ticks);
                                                            if (niceDomain) setDervingEuroYearDomain(niceDomain);
                                                          }}
                                                          min={0}
                                                          max={5000}
                                                          step={100}
                                                          formatValue={(v) => formatEuro(v)}
                                                          autoDomain={calcDomain(trendData, 'currDervingEuro')}
                                                        />
                          </CardHeader>
                          <CardContent className="h-64 pt-0 pb-0 px-0">
                            <ResponsiveContainer width="100%" height="100%">
                              <LineChart data={trendData.filter(d => d.currDervingEuro! > 0)} margin={{ left: -20, right: 10, top: 5, bottom: 0 }}>
                                <CartesianGrid stroke="hsl(var(--border))" strokeOpacity={0.7} strokeDasharray="3 3" vertical={false} />
                                <Customized component={WeekReferenceLines} labelFormat="W" />
                                <XAxis dataKey="week" fontSize={9} interval={3} />
                                <YAxis fontSize={9} domain={dervingEuroYearDomain} allowDataOverflow={true} tickFormatter={(v) => `€ ${Math.round(v)}`} ticks={dervingEuroYearTicks} />
                                <Tooltip formatter={(v: any) => formatEuro(v)} />
                                <Line type="linear" dataKey="currDervingEuro" stroke="#ef4444" strokeWidth={2} dot={{ r: 2 }}  isAnimationActive={false} />
                              </LineChart>
                            </ResponsiveContainer>
                          </CardContent>
                        </Card>
            
                        <Card>
                          <CardHeader className="py-2 px-3 border-b flex flex-row items-center justify-between">
                            <CardTitle className="text-xs font-bold">Derving % per week — {year}</CardTitle>
                                                        <YAxisSliderPopover
                                                          domain={dervingPctYearDomain}
                                                          onDomainChange={setDervingPctYearDomain}
                                                          onNiceTicksChange={(ticks, niceDomain) => {
                                                            setDervingPctYearTicks(ticks);
                                                            if (niceDomain) setDervingPctYearDomain(niceDomain);
                                                          }}
                                                          min={0}
                                                          max={10}
                                                          step={0.1}
                                                          formatValue={(v) => `${v.toFixed(1)}%`}
                                                          autoDomain={calcDomain(trendData, 'currDervingPct')}
                                                        />
                          </CardHeader>
                          <CardContent className="h-64 pt-0 pb-0 px-0">
                            <ResponsiveContainer width="100%" height="100%">
                              <LineChart data={trendData.filter(d => d.currDervingPct! > 0)} margin={{ left: -20, right: 10, top: 5, bottom: 0 }}>
                                <CartesianGrid stroke="hsl(var(--border))" strokeOpacity={0.7} strokeDasharray="3 3" vertical={false} />
                                <Customized component={WeekReferenceLines} labelFormat="W" />
                                <XAxis dataKey="week" fontSize={9} interval={3} />
                                <YAxis fontSize={9} domain={dervingPctYearDomain} allowDataOverflow={true} tickFormatter={(v) => `${v.toFixed(1)}%`} ticks={dervingPctYearTicks} />
                                <Tooltip formatter={(v: any) => `${parseFloat(v).toFixed(2)}%`} />
                                <ReferenceLine y={2} stroke="#94a3b8" strokeDasharray="3 3" label={{ position: 'right', value: 'Norm (2%)', fontSize: 8, fill: '#64748b' }} />
                                <Line type="linear" dataKey="currDervingPct" stroke="#ea580c" strokeWidth={2} dot={{ r: 2 }}  isAnimationActive={false} />
                              </LineChart>
                            </ResponsiveContainer>
                          </CardContent>
                        </Card>
          </TabsContent>

          <TabsContent value="jaar" className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-in fade-in">
            <Card>
                          <CardHeader className="py-2 px-3 border-b flex flex-row items-center justify-between">
                            <CardTitle className="text-xs font-bold">Omzet: {year} vs {year-1}</CardTitle>
                                                        <YAxisSliderPopover
                                                          domain={omzetYearDomain}
                                                          onDomainChange={setOmzetYearDomain}
                                                          onNiceTicksChange={(ticks, niceDomain) => {
                                                            setOmzetYearTicks(ticks);
                                                            if (niceDomain) setOmzetYearDomain(niceDomain);
                                                          }}
                                                          min={0}
                                                          max={100000}
                                                          step={1000}
                                                          formatValue={(v) => `€ ${Math.round(v/1000)}k`}
                                                          autoDomain={calcDomain(trendData, 'currOmzet')}
                                                        />
                          </CardHeader>
                          <CardContent className="h-64 pt-0 pb-0 px-0">
                             <ResponsiveContainer width="100%" height="100%">
                                <LineChart data={trendData} margin={{ left: -20, right: 10, top: 5, bottom: 0 }}>
                                   <CartesianGrid stroke="hsl(var(--border))" strokeOpacity={0.7} strokeDasharray="3 3" vertical={false} />
                                   <Customized component={WeekReferenceLines} labelFormat="W" />
                                   <XAxis dataKey="week" fontSize={9} interval={3} />
                                   <YAxis fontSize={9} domain={omzetYearDomain} allowDataOverflow={true} tickFormatter={(v) => `€ ${Math.round(v/1000)}k`} ticks={omzetYearTicks} />
                                   <Tooltip formatter={(v: any) => formatEuro(v)} />
                                   <Line type="linear" dataKey="prevOmzet" name={String(year-1)} stroke="#cbd5e1" strokeWidth={1.5} dot={false}  isAnimationActive={false} />
                                   <Line type="linear" dataKey="currOmzet" name={String(year)} stroke="#2563eb" strokeWidth={2} dot={{ r: 2 }}  isAnimationActive={false} />
                                </LineChart>
                             </ResponsiveContainer>
                          </CardContent>
                        </Card>

            <Card>
                          <CardHeader className="py-2 px-3 border-b flex flex-row items-center justify-between">
                            <CardTitle className="text-xs font-bold">Klanten: {year} vs {year-1}</CardTitle>
                                                        <YAxisSliderPopover
                                                          domain={klantenYearDomain}
                                                          onDomainChange={setKlantenYearDomain}
                                                          onNiceTicksChange={(ticks, niceDomain) => {
                                                            setKlantenYearTicks(ticks);
                                                            if (niceDomain) setKlantenYearDomain(niceDomain);
                                                          }}
                                                          min={0}
                                                          max={15000}
                                                          step={100}
                                                          formatValue={(v) => v.toString()}
                                                          autoDomain={calcDomain(trendData, 'currKlanten')}
                                                        />
                          </CardHeader>
                          <CardContent className="h-64 pt-0 pb-0 px-0">
                             <ResponsiveContainer width="100%" height="100%">
                                <LineChart data={trendData} margin={{ left: -20, right: 10, top: 5, bottom: 0 }}>
                                   <CartesianGrid stroke="hsl(var(--border))" strokeOpacity={0.7} strokeDasharray="3 3" vertical={false} />
                                   <Customized component={WeekReferenceLines} labelFormat="W" />
                                   <XAxis dataKey="week" fontSize={9} interval={3} />
                                   <YAxis fontSize={9} domain={klantenYearDomain} allowDataOverflow={true} ticks={klantenYearTicks} />
                                   <Tooltip />
                                   <Line type="linear" dataKey="prevKlanten" name={String(year-1)} stroke="#cbd5e1" strokeWidth={1.5} dot={false}  isAnimationActive={false} />
                                   <Line type="linear" dataKey="currKlanten" name={String(year)} stroke="#059669" strokeWidth={2} dot={{ r: 2 }}  isAnimationActive={false} />
                                </LineChart>
                             </ResponsiveContainer>
                          </CardContent>
                        </Card>

            <Card>
                          <CardHeader className="py-2 px-3 border-b flex flex-row items-center justify-between">
                            <CardTitle className="text-xs font-bold">Besteding: {year} vs {year-1}</CardTitle>
                                                        <YAxisSliderPopover
                                                          domain={bestedingYearDomain}
                                                          onDomainChange={setBestedingYearDomain}
                                                          onNiceTicksChange={(ticks, niceDomain) => {
                                                            setBestedingYearTicks(ticks);
                                                            if (niceDomain) setBestedingYearDomain(niceDomain);
                                                          }}
                                                          min={0}
                                                          max={20}
                                                          step={0.1}
                                                          formatValue={(v) => `€${v.toFixed(2)}`}
                                                          autoDomain={calcDomain(trendData, 'currBesteding')}
                                                        />
                          </CardHeader>
                          <CardContent className="h-64 pt-0 pb-0 px-0">
                             <ResponsiveContainer width="100%" height="100%">
                                <LineChart data={trendData} margin={{ left: -20, right: 10, top: 5, bottom: 0 }}>
                                   <CartesianGrid stroke="hsl(var(--border))" strokeOpacity={0.7} strokeDasharray="3 3" vertical={false} />
                                   <Customized component={WeekReferenceLines} labelFormat="W" />
                                   <XAxis dataKey="week" fontSize={9} interval={3} />
                                   <YAxis fontSize={9} domain={bestedingYearDomain} allowDataOverflow={true} tickFormatter={(v) => `€${v.toFixed(2)}`} ticks={bestedingYearTicks} />
                                   <Tooltip formatter={(v: any) => formatEuroDec(v)} />
                                   <Line type="linear" dataKey="prevBesteding" name={String(year-1)} stroke="#cbd5e1" strokeWidth={1.5} dot={false}  isAnimationActive={false} />
                                   <Line type="linear" dataKey="currBesteding" name={String(year)} stroke="#f59e0b" strokeWidth={2} dot={{ r: 2 }}  isAnimationActive={false} />
                                </LineChart>
                             </ResponsiveContainer>
                          </CardContent>
                        </Card>

            <Card>
              <CardHeader className="py-2 px-3 border-b flex flex-row items-center justify-between">
                <CardTitle className="text-xs font-bold">Derving €: {year} vs {year-1}</CardTitle>
                                <YAxisSliderPopover
                                  domain={dervingEuroYearDomain}
                                  onDomainChange={setDervingEuroYearDomain}
                                  onNiceTicksChange={(ticks, niceDomain) => {
                                    setDervingEuroYearTicks(ticks);
                                    if (niceDomain) setDervingEuroYearDomain(niceDomain);
                                  }}
                                  min={0}
                                  max={5000}
                                  step={100}
                                  formatValue={(v) => `€ ${Math.round(v)}`}
                                  autoDomain={calcDomain(trendData, 'currDervingEuro')}
                                />
              </CardHeader>
              <CardContent className="h-64 pt-0 pb-0 px-0">
                 <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={trendData} margin={{ left: -20, right: 10, top: 5, bottom: 0 }}>
                       <CartesianGrid stroke="hsl(var(--border))" strokeOpacity={0.7} strokeDasharray="3 3" vertical={false} />
                       <Customized component={WeekReferenceLines} labelFormat="W" />
                       <XAxis dataKey="week" fontSize={9} interval={3} />
                       <YAxis fontSize={9} domain={dervingEuroYearDomain} allowDataOverflow={true} tickFormatter={(v) => `€ ${Math.round(v)}`} ticks={dervingEuroYearTicks} />
                       <Tooltip formatter={(v: any) => formatEuro(v)} />
                       <Line type="linear" dataKey="prevDervingEuro" name={String(year-1)} stroke="#cbd5e1" strokeWidth={1.5} dot={false}  isAnimationActive={false} />
                       <Line type="linear" dataKey="currDervingEuro" name={String(year)} stroke="#ef4444" strokeWidth={2} dot={{ r: 2 }}  isAnimationActive={false} />
                    </LineChart>
                 </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="py-2 px-3 border-b flex flex-row items-center justify-between">
                <CardTitle className="text-xs font-bold">Derving %: {year} vs {year-1}</CardTitle>
                                <YAxisSliderPopover
                                  domain={dervingPctYearDomain}
                                  onDomainChange={setDervingPctYearDomain}
                                  onNiceTicksChange={(ticks, niceDomain) => {
                                    setDervingPctYearTicks(ticks);
                                    if (niceDomain) setDervingPctYearDomain(niceDomain);
                                  }}
                                  min={0}
                                  max={10}
                                  step={0.1}
                                  formatValue={(v) => `${v.toFixed(1)}%`}
                                  autoDomain={calcDomain(trendData, 'currDervingPct')}
                                />
              </CardHeader>
              <CardContent className="h-64 pt-0 pb-0 px-0">
                 <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={trendData} margin={{ left: -20, right: 10, top: 5, bottom: 0 }}>
                       <CartesianGrid stroke="hsl(var(--border))" strokeOpacity={0.7} strokeDasharray="3 3" vertical={false} />
                       <Customized component={WeekReferenceLines} labelFormat="W" />
                       <XAxis dataKey="week" fontSize={9} interval={3} />
                       <YAxis fontSize={9} domain={dervingPctYearDomain} allowDataOverflow={true} tickFormatter={(v) => `${v.toFixed(1)}%`} ticks={dervingPctYearTicks} />
                       <Tooltip formatter={(v: any) => `${parseFloat(v).toFixed(2)}%`} />
                       <ReferenceLine y={2} stroke="#94a3b8" strokeDasharray="3 3" label={{ position: 'right', value: 'Norm (2%)', fontSize: 8, fill: '#64748b' }} />
                       <Line type="linear" dataKey="prevDervingPct" name={String(year-1)} stroke="#cbd5e1" strokeWidth={1.5} dot={false}  isAnimationActive={false} />
                       <Line type="linear" dataKey="currDervingPct" name={String(year)} stroke="#ea580c" strokeWidth={2} dot={{ r: 2 }}  isAnimationActive={false} />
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
