"use client";

import { useState, useMemo, useEffect } from 'react';
import { Header } from '@/components/Header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DAYS, getWeeksInYear } from '@/lib/kpi-types';
import { getArticleWeekData } from '@/lib/article-storage';
import { getDateFromWeekAndDay } from '@/lib/weather-service';
import { getWeatherForDate } from '@/lib/weather-storage';
import { getTemperatureColor } from '@/lib/weather-colors-storage';
import { BESTELGROEPEN } from '@/lib/article-meta-types';
import { useArticleMetaFile, matchesArticleFilter } from '@/lib/use-article-meta';
import { ArticleFilterBar } from '@/components/ArticleFilterBar';
import { LoadingScreen } from '@/components/LoadingScreen';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Tooltip, Legend, PieChart, Pie, Cell, BarChart, Bar, LineChart, Line, ReferenceLine } from 'recharts';
import { LayoutList, TrendingUp, Euro, Package, Weight, Target, Info, Percent, Tag, BarChart3 } from 'lucide-react';
import { cn } from '@/lib/utils';
import React from 'react';

const GROUP_COLORS: Record<string, string> = {
  'AGF DC': 'hsl(220 70% 45%)',
  'Maaltijden DC': 'hsl(160 60% 42%)',
  'Heemskerk': 'hsl(35 90% 55%)',
  'Fruity Pack': 'hsl(350 65% 55%)',
  'Extern': 'hsl(280 55% 55%)',
  'Onbekend': 'hsl(220 10% 60%)',
};

type Mode = 'bestelgroep' | 'tag';

function WeatherBarcode({ year, week }: { year: number; week: number }) {
  const temperatures = DAYS.map(day => {
    const date = getDateFromWeekAndDay(year, week, day);
    const weather = getWeatherForDate(date);
    return weather && !Number.isNaN(weather.maxTemp) ? weather.maxTemp : null;
  });

  const label = temperatures.some(temp => temp !== null)
    ? temperatures.map(temp => temp === null ? 'Geen data' : `${temp.toLocaleString('nl-NL', { maximumFractionDigits: 1 })}°C`).join(' · ')
    : 'Geen weerdata beschikbaar';

  return (
    <div className="mt-1 flex h-2.5 w-full overflow-hidden" title={`Max. temperatuur per dag (ma-za): ${label}`} aria-label={`Temperaturen ma-za: ${label}`}>
      {temperatures.map((temp, index) => {
        const color = temp === null ? 'hsl(var(--muted))' : getTemperatureColor(temp);
        return <span key={DAYS[index]} className="min-w-0 flex-1" style={{ backgroundColor: color }} />;
      })}
    </div>
  );
}

export default function VerkoopGroep() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [bestelgroepFilter, setBestelgroepFilter] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [mode, setMode] = useState<Mode>('bestelgroep');
  const [metric, setMetric] = useState<'omzet' | 'stuks' | 'gewicht'>('omzet');
  const [chartMetric, setChartMetric] = useState<'euro' | 'pct'>('euro');
  const [isLoading, setIsLoading] = useState(true);
  const [compareLY, setCompareLY] = useState(false);
  const [hiddenGroups, setHiddenGroups] = useState<Set<string>>(new Set());
  const metaFile = useArticleMetaFile();

  const weeksInYear = useMemo(() => getWeeksInYear(year), [year]);

  // Reset hidden groups on metric or filter switch
  useEffect(() => {
    setHiddenGroups(new Set());
  }, [metric, mode]);

  // Bouw wekelijks data op inclusief filters
  const buildWeekly = (y: number) => {
    const data = [];
    const nWeeks = getWeeksInYear(y);
    for (let w = 1; w <= nWeeks; w++) {
      const weekArtData = getArticleWeekData(y, w);
      if (!weekArtData) continue;

      const groups: Record<string, { omzet: number, stuks: number, gewicht: number, articleIds: Set<string> }> = {};
      const tagGroups: Record<string, { omzet: number, stuks: number, gewicht: number, articleIds: Set<string> }> = {};
      let weekTotal = { omzet: 0, stuks: 0, gewicht: 0 };

      // Filter artikelen eerst
      const filteredArticles = weekArtData.articles.filter(a => 
        matchesArticleFilter(a.artikelNr, metaFile.meta, bestelgroepFilter, tagFilter)
      );

      for (const art of filteredArticles) {
        const m = metaFile.meta[art.artikelNr];
        const val = art.totaalAantal;
        const rev = art.totaalOmzet;

        // Update week totalen (voor de noemer in %-berekening)
        weekTotal.omzet += rev;
        if (art.isWeighed) weekTotal.gewicht += val;
        else weekTotal.stuks += val;

        // Bestelgroep aggregatie
        const group = m?.bestelgroep || 'Onbekend';
          if (!groups[group]) groups[group] = { omzet: 0, stuks: 0, gewicht: 0, articleIds: new Set() };
        groups[group].articleIds.add(art.artikelNr);
        groups[group].omzet += rev;
        if (art.isWeighed) groups[group].gewicht += val;
        else groups[group].stuks += val;

        // Tag aggregatie (artikel kan meerdere tags hebben)
        const tags = m?.tags && m.tags.length > 0 ? m.tags : ['(geen tag)'];
        for (const t of tags) {
          if (!tagGroups[t]) tagGroups[t] = { omzet: 0, stuks: 0, gewicht: 0, articleIds: new Set() };
          tagGroups[t].articleIds.add(art.artikelNr);
          tagGroups[t].omzet += rev;
          if (art.isWeighed) tagGroups[t].gewicht += val;
          else tagGroups[t].stuks += val;
        }
      }

      data.push({ week: w, groups, tagGroups, weekTotal });
    }
    return data;
  };
  const weeklyDataRaw = useMemo(() => buildWeekly(year),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [year, metaFile, bestelgroepFilter, tagFilter, weeksInYear]);
  const prevWeeklyRaw = useMemo(() => compareLY ? buildWeekly(year - 1) : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [compareLY, year, metaFile, bestelgroepFilter, tagFilter]);

  // Bepaal welke groepsnamen we tonen op basis van de mode
  const groupNames = useMemo(() => {
    if (mode === 'bestelgroep') {
      // Altijd alle bekende bestelgroepen tonen als er data is
      const set = new Set<string>([...BESTELGROEPEN, 'Onbekend']);
      return Array.from(set);
    } else {
      const set = new Set<string>();
      weeklyDataRaw.forEach(w => Object.keys(w.tagGroups).forEach(t => set.add(t)));
      return Array.from(set).sort();
    }
  }, [mode, weeklyDataRaw]);

  const colorFor = (name: string) => {
    if (mode === 'bestelgroep') return GROUP_COLORS[name] || GROUP_COLORS['Onbekend'];
    // tags: hash to hue
    let h = 0;
    for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
    return `hsl(${h} 60% 50%)`;
  };

  const prevByWeek = useMemo(() => new Map(prevWeeklyRaw.map(w => [w.week, w])), [prevWeeklyRaw]);

  // Final data for charts & tables
  const yearlyData = useMemo(() => {
    return weeklyDataRaw.map(({ week, groups, tagGroups, weekTotal }) => {
      const entry: any = { week, weekTotal };
      groupNames.forEach(g => {
        const src = mode === 'bestelgroep' ? groups : tagGroups;
        const v = src[g] || { omzet: 0, stuks: 0, gewicht: 0, articleIds: new Set<string>() };
        const val = v[metric];
        const tot = weekTotal[metric];
        
        entry[g] = val;
        entry[`${g}_val`] = val;
        entry[`${g}_pct`] = tot > 0 ? (val / tot) * 100 : 0;
        const pw = prevByWeek.get(week);
        const psrc = pw ? (mode === 'bestelgroep' ? pw.groups : pw.tagGroups) : null;
        const pv = psrc?.[g]?.[metric] ?? 0;
        const ptot = pw?.weekTotal[metric] ?? 0;
        entry[`${g}_ly`] = pv;
        entry[`${g}_lypct`] = ptot > 0 ? (pv / ptot) * 100 : 0;
      });
      entry.lyTotal = prevByWeek.get(week)?.weekTotal[metric] ?? 0;
      return entry;
    });
  }, [weeklyDataRaw, prevByWeek, mode, metric, groupNames]);

  const articleWeeklyData = useMemo(() => {
    if (!tagFilter) return [];

    const articles = new Map<string, { artikelNr: string; omschrijving: string; isWeighed: boolean; weeks: Record<number, number>; total: number }>();
    weeklyDataRaw.forEach(({ week }) => {
      const weekArtData = getArticleWeekData(year, week);
      weekArtData?.articles
        .filter(a => matchesArticleFilter(a.artikelNr, metaFile.meta, bestelgroepFilter, tagFilter))
        .forEach(a => {
          const existing = articles.get(a.artikelNr) ?? {
            artikelNr: a.artikelNr,
            omschrijving: a.omschrijving || '',
            isWeighed: a.isWeighed,
            weeks: {},
            total: 0,
          };
          const value = metric === 'omzet'
            ? a.totaalOmzet
            : a.isWeighed === (metric === 'gewicht') ? a.totaalAantal : 0;
          existing.weeks[week] = value;
          existing.total += value;
          articles.set(a.artikelNr, existing);
        });
    });

    return Array.from(articles.values()).sort((a, b) => a.artikelNr.localeCompare(b.artikelNr));
  }, [mode, tagFilter, year, weeklyDataRaw, metaFile, bestelgroepFilter, metric]);

  const yearTotals = useMemo(() => {
    const res: Record<string, number> = {};
    const articleCounts: Record<string, number> = {};
    let globalTotal = 0;
    groupNames.forEach(g => { res[g] = 0; articleCounts[g] = 0; });

    const articleIdsByGroup: Record<string, Set<string>> = {};
    groupNames.forEach(g => { articleIdsByGroup[g] = new Set(); });

    yearlyData.forEach(w => {
      groupNames.forEach(g => {
        res[g] += w[`${g}_val`];
        const source = mode === 'bestelgroep' ? weeklyDataRaw.find(raw => raw.week === w.week)?.groups : weeklyDataRaw.find(raw => raw.week === w.week)?.tagGroups;
        source?.[g]?.articleIds.forEach(id => articleIdsByGroup[g].add(id));
      });
      globalTotal += w.weekTotal[metric];
    });

    groupNames.forEach(g => { articleCounts[g] = articleIdsByGroup[g].size; });
    return { groups: res, articleCounts, globalTotal };
  }, [yearlyData, weeklyDataRaw, groupNames, metric, mode]);

  const percentageAxisMax = useMemo(() => {
    const maxPercentage = yearlyData.reduce((max, week) => {
      return Math.max(max, ...groupNames.map(g => week[`${g}_pct`] || 0));
    }, 0);

    if (maxPercentage === 0) return 100;
    return Math.min(100, Math.max(10, Math.ceil(maxPercentage / 10) * 10));
  }, [yearlyData, groupNames]);

  useEffect(() => {
    setIsLoading(true);
    const t = setTimeout(() => setIsLoading(false), 200);
    return () => clearTimeout(t);
  }, [year, bestelgroepFilter, tagFilter, metric, chartMetric, mode]);

  const formatVal = (v: number) => {
    if (metric === 'omzet') return `€${v.toLocaleString('nl-NL', { maximumFractionDigits: 0 })}`;
    if (metric === 'gewicht') return `${v.toLocaleString('nl-NL', { maximumFractionDigits: 1 })} kg`;
    return `${v.toLocaleString('nl-NL')} st`;
  };

  const formatAxisVal = (v: number) => {
    if (metric === 'omzet') return `€${v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v}`;
    return `${v.toLocaleString('nl-NL', { maximumFractionDigits: metric === 'gewicht' ? 1 : 0 })} ${metric === 'gewicht' ? 'kg' : 'st'}`;
  };

  const formatTableValue = (v: number) => {
    if (metric === 'omzet') return `€${v.toLocaleString('nl-NL', { maximumFractionDigits: 0 })}`;
    if (metric === 'gewicht') return v.toLocaleString('nl-NL', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    return Math.round(v).toLocaleString('nl-NL');
  };

  const pieData = useMemo(() => {
    return groupNames.map(g => ({
      name: g,
      value: yearTotals.groups[g]
    })).filter(d => d.value > 0);
  }, [yearTotals, groupNames]);

  // Index (jaar vs vorig jaar, 100 = gelijk): waarde in de grafiek is index - 100,
  // zodat de nul-lijn op 100 ligt en staven omhoog (groen) of omlaag (rood) wijzen.
  const indexData = useMemo(() => {
    if (!compareLY) return [];
    return yearlyData.map(w => {
      const row: Record<string, number | string | null> = { week: w.week };
      for (const g of groupNames) {
        const ly = w[`${g}_ly`] || 0;
        const cur = w[`${g}_val`] || 0;
        const idx = ly > 0 ? (cur / ly) * 100 : null;
        row[`${g}_idx`] = idx;
        row[`${g}_dev`] = idx === null ? 0 : idx - 100;
      }
      return row;
    });
  }, [compareLY, yearlyData, groupNames]);

  const indexDomain = useMemo(() => {
    let min = 0, max = 0, any = false;
    for (const r of indexData) {
      for (const g of groupNames) {
        if (r[`${g}_idx`] === null) continue;
        const dev = r[`${g}_dev`] as number;
        any = true;
        min = Math.min(min, dev);
        max = Math.max(max, dev);
      }
    }
    if (!any) return [-25, 25];
    const m = Math.max(Math.abs(min), Math.abs(max));
    const nice = Math.max(25, Math.ceil(m / 25) * 25);
    return [-nice, nice];
  }, [indexData, groupNames]);

  const handleLegendClick = (props: any) => {
    const { dataKey } = props;
    if (typeof dataKey === 'string') {
      const cleanKey = dataKey.replace('_pct', '').replace('_val', '');
      setHiddenGroups(prev => {
        const next = new Set(prev);
        if (next.has(cleanKey)) next.delete(cleanKey);
        else next.add(cleanKey);
        return next;
      });
    }
  };

  const legendFormatter = (value: string) => {
    const isHidden = hiddenGroups.has(value);
    return (
      <span className={cn(
        "cursor-pointer select-none",
        isHidden ? "text-muted-foreground/45 line-through" : "text-foreground font-semibold"
      )}>
        {value}
      </span>
    );
  };

  return (
      <div className="min-h-screen bg-background text-foreground">
        {isLoading && <LoadingScreen />}
        
        <Header />

      <main className="max-w-[1400px] mx-auto p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <LayoutList className="h-5 w-5 text-primary" />
            <h1 className="text-lg font-bold">Verkoop per Groep</h1>
          </div>

          <Card className="w-full border-border/70 bg-card/80 shadow-sm lg:w-auto">
            <CardContent className="flex flex-wrap items-center gap-2 p-2">
            <div className="flex bg-muted p-0.5 rounded-md">
              <Button variant={mode === 'bestelgroep' ? 'default' : 'ghost'} size="sm"
                className={cn('h-7 px-3 text-xs', mode === 'bestelgroep' && 'bg-primary text-primary-foreground shadow-sm')}
                onClick={() => setMode('bestelgroep')}>
                <LayoutList className="mr-2 h-4 w-4" />Bestelgroep
              </Button>
              <Button variant={mode === 'tag' ? 'default' : 'ghost'} size="sm"
                              className={cn('h-7 px-3 text-xs', mode === 'tag' && 'bg-primary text-primary-foreground shadow-sm')}
                              onClick={() => setMode('tag')}>
                              <Tag className="mr-2 h-4 w-4" />Tag
                            </Button>
            </div>

             <div className="flex bg-muted p-0.5 rounded-md">
              <Button 
                variant={metric === 'omzet' ? 'default' : 'ghost'} 
                size="sm" 
                className={cn("h-7 px-3 text-xs gap-1.5", metric === 'omzet' && "bg-primary text-primary-foreground shadow-sm")} 
                onClick={() => setMetric('omzet')}
              >
                <Euro className="h-3.5 w-3.5" /> Omzet
              </Button>
              <Button 
                variant={metric === 'stuks' ? 'default' : 'ghost'} 
                size="sm" 
                className={cn("h-7 px-3 text-xs gap-1.5", metric === 'stuks' && "bg-primary text-primary-foreground shadow-sm")} 
                onClick={() => setMetric('stuks')}
              >
                <Package className="h-3.5 w-3.5" /> Stuks
              </Button>
              <Button 
                variant={metric === 'gewicht' ? 'default' : 'ghost'} 
                size="sm" 
                className={cn("h-7 px-3 text-xs gap-1.5", metric === 'gewicht' && "bg-primary text-primary-foreground shadow-sm")} 
                onClick={() => setMetric('gewicht')}
              >
                <Weight className="h-3.5 w-3.5" /> Kg
              </Button>
            </div>
            
            <ArticleFilterBar 
              bestelgroep={bestelgroepFilter} 
              tag={tagFilter} 
              onChange={(c) => {
                if (c.bestelgroep !== undefined) setBestelgroepFilter(c.bestelgroep);
                if (c.tag !== undefined) setTagFilter(c.tag);
              }} 
            />
            
            <Select value={String(year)} onValueChange={v => setYear(Number(v))}>
              <SelectTrigger className="w-24 h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>{[year - 1, year, year + 1].map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}</SelectContent>
            </Select>
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
              <Switch checked={compareLY} onCheckedChange={setCompareLY} />
              Vergelijk met {year - 1}
            </label>
            </CardContent>
          </Card>
        </div>

        {/* KPI Summary */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {groupNames.map(g => {
            const val = yearTotals.groups[g] || 0;
            if (val === 0 && mode === 'tag') return null;
            const pct = yearTotals.globalTotal > 0 ? (val / yearTotals.globalTotal) * 100 : 0;

            return (
              <Card key={g} className="border-l-4" style={{ borderLeftColor: colorFor(g) }}>
                <CardContent className="p-3">
                  <p className="text-[10px] font-bold text-muted-foreground uppercase truncate mb-1">{g}</p>
                  <p className="text-lg font-bold">{formatVal(val)}</p>
                  <p className="text-[10px] text-muted-foreground">{yearTotals.articleCounts[g]} artikelen</p>
                  <div className="flex items-center gap-1.5 mt-1">
                    <div className="flex-1 h-1 bg-muted rounded-full overflow-hidden">
                      <div className="h-full" style={{ width: `${pct}%`, backgroundColor: colorFor(g) }} />
                    </div>
                    <span className="text-[10px] font-bold">{pct.toFixed(1)}%</span>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Card className="lg:col-span-2">
            <CardHeader className="py-2 px-4 flex flex-row items-center justify-between space-y-0">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-primary" />
                Wekelijkse Trend per {mode === 'bestelgroep' ? 'Bestelgroep' : 'Tag'}
              </CardTitle>
              <div className="flex bg-muted p-0.5 rounded-md">
                <Button size="sm" variant={chartMetric === 'euro' ? 'default' : 'ghost'}
                  className={cn('h-6 px-2.5 text-[10px]', chartMetric === 'euro' && 'bg-primary text-primary-foreground shadow-sm')}
                  onClick={() => setChartMetric('euro')}>Waarde</Button>
                <Button size="sm" variant={chartMetric === 'pct' ? 'default' : 'ghost'}
                  className={cn('h-6 px-2.5 text-[10px]', chartMetric === 'pct' && 'bg-primary text-primary-foreground shadow-sm')}
                  onClick={() => setChartMetric('pct')}>Percentage</Button>
              </div>
            </CardHeader>
            <CardContent className="h-80 px-2 pb-6">
              <ResponsiveContainer width="100%" height="100%">
                {chartMetric === 'euro' ? (
                  <BarChart data={yearlyData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.3} />
                    <XAxis dataKey="week" fontSize={10} tickFormatter={v => `W${v}`} />
                    <YAxis fontSize={10} tickFormatter={formatAxisVal} />
                    <Tooltip formatter={(v: number) => formatVal(v)} contentStyle={{ fontSize: '11px', borderRadius: '8px' }} />
                    <Legend onClick={handleLegendClick} formatter={legendFormatter} wrapperStyle={{ fontSize: '10px', paddingTop: '10px' }} />
                    {groupNames.map(g => (
                      <Bar key={g} dataKey={`${g}_val`} stackId="1" fill={colorFor(g)} name={g} hide={hiddenGroups.has(g)} />
                    ))}
                    {compareLY && groupNames.map(g => (
                      <Bar key={`${g}_ly`} dataKey={`${g}_ly`} stackId="ly" fill={colorFor(g)} fillOpacity={0.35} name={`${g} (${year - 1})`} hide={hiddenGroups.has(g)} legendType="none" />
                    ))}
                  </BarChart>
                ) : (
                  <LineChart data={yearlyData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.3} />
                    <XAxis dataKey="week" fontSize={10} tickFormatter={v => `W${v}`} />
                    <YAxis fontSize={10} unit="%" domain={[0, percentageAxisMax]} />
                    <Tooltip formatter={(v: number) => [`${v.toFixed(1)}%`, 'Aandeel']} contentStyle={{ fontSize: '11px', borderRadius: '8px' }} />
                    <Legend onClick={handleLegendClick} formatter={legendFormatter} wrapperStyle={{ fontSize: '10px', paddingTop: '10px' }} />
                    {groupNames.map(g => (
                      <Line key={g} type="monotone" dataKey={`${g}_pct`} stroke={colorFor(g)} strokeWidth={2} dot={false} name={g} hide={hiddenGroups.has(g)} isAnimationActive={false} />
                    ))}
                    {compareLY && groupNames.map(g => (
                      <Line key={`${g}_ly`} type="monotone" dataKey={`${g}_lypct`} stroke={colorFor(g)} strokeOpacity={0.4} strokeWidth={1.5} dot={false} name={`${g} (${year - 1})`} hide={hiddenGroups.has(g)} isAnimationActive={false} legendType="none" />
                    ))}
                  </LineChart>
                )}
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="py-3 px-4">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Info className="h-4 w-4 text-primary" />
                Verdeling Totaal
              </CardTitle>
            </CardHeader>
            <CardContent className="h-80 flex items-center pr-4">
              <div className="flex-1 h-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={pieData} cx="50%" cy="50%" outerRadius={80} dataKey="value" stroke="none">
                      {pieData.map((d, index) => (
                        <Cell key={index} fill={colorFor(d.name)} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v: number) => formatVal(v)} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="flex flex-col gap-2 w-32 border-l pl-4 py-2 overflow-auto max-h-full">
                {pieData.map(d => (
                  <div key={d.name} className="flex flex-col">
                    <div className="flex items-center gap-1.5">
                      <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: colorFor(d.name) }} />
                      <span className="text-[10px] font-bold truncate leading-tight">{d.name}</span>
                    </div>
                    <span className="text-[9px] text-muted-foreground ml-3">
                      {(yearTotals.globalTotal > 0 ? (d.value / yearTotals.globalTotal * 100) : 0).toFixed(1)}%
                    </span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Indexgrafiek t.o.v. vorig jaar */}
        <Card>
          <CardHeader className="py-2 px-4 border-b flex-row items-center justify-between space-y-0">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-primary" />
              Index t.o.v. {year - 1} (100 = gelijk)
            </CardTitle>
            <span className="text-[10px] text-muted-foreground hidden sm:block text-right">
              As = verschil in indexpunten per groep · <span className="text-green-600 font-semibold">groen</span> = hoger dan vorig jaar · <span className="text-destructive font-semibold">rood</span> = lager
            </span>
          </CardHeader>
          <CardContent className="h-72 px-2 pb-4">
            {compareLY ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={indexData} stackOffset="sign" margin={{ top: 10, right: 10, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.3} />
                  <XAxis dataKey="week" fontSize={10} tickFormatter={v => `W${v}`} />
                  <YAxis
                    fontSize={10}
                    tickFormatter={(v: number) => `${v > 0 ? '+' : ''}${Math.round(v)}`}
                  />
                  <ReferenceLine y={0} stroke="hsl(var(--foreground))" strokeOpacity={0.6} strokeDasharray="4 3" label={{ value: '100', position: 'left', fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} />
                  <Tooltip
                    cursor={{ fill: 'hsl(var(--muted))', fillOpacity: 0.4 }}
                    formatter={(v: number, name: string) => [(100 + v).toFixed(1), name]}
                    labelFormatter={w => `Week ${w}`}
                    contentStyle={{ fontSize: '11px', borderRadius: '8px' }}
                  />
                  <Legend onClick={handleLegendClick} formatter={legendFormatter} wrapperStyle={{ fontSize: '10px', paddingTop: '6px' }} />
                  {groupNames.map(g => (
                    <Bar key={g} dataKey={`${g}_dev`} stackId="idx" name={g} fill={colorFor(g)} hide={hiddenGroups.has(g)} isAnimationActive={false}>
                      {indexData.map((d, i) => {
                        const idx = d[`${g}_idx`];
                        const hasIdx = idx !== null && idx !== undefined;
                        const color = !hasIdx ? 'transparent' : (idx as number) >= 100 ? '#16a34a' : 'hsl(var(--destructive))';
                        return <Cell key={i} fill={color} stroke={color} strokeWidth={1} />;
                      })}
                    </Bar>
                  ))}
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
                Zet &quot;Vergelijk met {year - 1}&quot; aan om de indexgrafiek te zien.
              </div>
            )}
          </CardContent>
        </Card>

        {/* Detail Tabel */}
        <Card>
          <CardHeader className="py-2 px-4 border-b">
            <CardTitle className="text-sm font-semibold">Wekelijkse Waarden per {mode === 'bestelgroep' ? 'Groep' : 'Tag'}</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-auto max-h-[500px]">
              <table className="w-full text-[10px] border-collapse">
                <thead>
                  <tr className="bg-muted/50 sticky top-0 z-10 border-b">
                    <th className="px-2 py-2 text-left border-r font-bold">{mode === 'bestelgroep' ? 'Groep' : 'Tag'}</th>
                    {yearlyData.map(w => (
                      <th key={w.week} className="px-2 py-2 text-center border-r font-bold">
                        <div>Week {w.week}</div>
                        <WeatherBarcode year={year} week={w.week} />
                      </th>
                    ))}
                    <th className="px-2 py-2 text-center font-bold bg-muted/30">Totaal</th>
                  </tr>
                </thead>
                <tbody>
                  {groupNames.map(g => (
                    <tr key={g} className="border-b hover:bg-muted/30 transition-colors">
                      <td className="px-2 py-1.5 border-r font-bold bg-muted/10" style={{ borderLeft: `2px solid ${colorFor(g)}` }}>
                        <div className="leading-tight">{g}</div>
                        <div className="text-[8px] font-normal text-muted-foreground">{yearTotals.articleCounts[g]} artikelen</div>
                        <div className="text-[8px] font-normal text-muted-foreground">waarde | %</div>
                      </td>
                      {yearlyData.map(w => {
                        const val = w[`${g}_val`] || 0;
                        const pct = w[`${g}_pct`] || 0;
                        return (
                          <td key={w.week} className={cn("px-2 py-1.5 text-center border-r tabular-nums", val === 0 && "opacity-20")}>
                            <div className="font-medium">{val > 0 ? formatTableValue(val) : '-'}</div>
                            <div className={cn("text-[9px]", pct > 20 ? "text-primary font-bold" : "text-muted-foreground")}>
                              {pct > 0 ? `${pct.toFixed(1)}%` : ''}
                            </div>
                            {compareLY && (() => {
                              const ly = w[`${g}_ly`] || 0;
                              if (ly <= 0) return <div className="text-[9px] text-muted-foreground">{year - 1}: -</div>;
                              const idx = (val / ly) * 100;
                              return (
                                <div className="text-[9px] border-t mt-0.5 pt-0.5">
                                  <div className="text-muted-foreground">{year - 1}: {formatTableValue(ly)}</div>
                                  {val > 0 && <div className={cn("font-bold", idx >= 100 ? "text-green-600" : "text-destructive")}>idx {idx.toFixed(1)}</div>}
                                </div>
                              );
                            })()}
                          </td>
                        );
                      })}
                      <td className="px-2 py-1.5 text-center font-bold bg-muted/5 tabular-nums">
                        {formatVal(yearTotals.groups[g])}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="sticky bottom-0 bg-muted/90 backdrop-blur-sm border-t-2 font-bold">
                  <tr>
                    <td className="px-2 py-2 border-r">Totaal</td>
                    {yearlyData.map(w => (
                      <td key={w.week} className="px-2 py-2 text-center border-r tabular-nums">
                        {formatVal(w.weekTotal[metric])}
                        {compareLY && w.lyTotal > 0 && (
                          <div className="text-[9px] font-normal text-muted-foreground">{year - 1}: {formatVal(w.lyTotal)}</div>
                        )}
                      </td>
                    ))}
                    <td className="px-2 py-2 text-center">
                      {formatVal(yearTotals.globalTotal)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </CardContent>
        </Card>

        {tagFilter && (
          <Card>
            <CardHeader className="py-2 px-4 border-b">
              <CardTitle className="text-sm font-semibold">Wekelijkse Verkoop per Artikel in tag &quot;{tagFilter}&quot;</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-auto max-h-[500px]">
                <table className="w-full text-[10px] border-collapse">
                  <thead>
                    <tr className="bg-muted/50 sticky top-0 z-10 border-b">
                      <th className="sticky left-0 z-20 px-2 py-2 text-left border-r font-bold bg-muted">Artikel</th>
                      {yearlyData.map(w => (
                        <th key={w.week} className="px-2 py-2 text-center border-r font-bold">
                          <div>{w.week}</div>
                          <WeatherBarcode year={year} week={w.week} />
                        </th>
                      ))}
                      <th className="px-2 py-2 text-center font-bold bg-muted/30">Totaal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {articleWeeklyData.map(article => (
                      <tr key={article.artikelNr} className="border-b hover:bg-muted/30 transition-colors">
                        <td className="sticky left-0 z-10 px-2 py-1.5 border-r bg-background">
                          <div className="font-bold">{article.artikelNr}</div>
                          {article.omschrijving && <div className="text-[8px] text-muted-foreground max-w-48 truncate">{article.omschrijving}</div>}
                        </td>
                        {yearlyData.map(w => {
                          const value = article.weeks[w.week] || 0;
                          return (
                            <td key={w.week} className={cn("px-2 py-1.5 text-center border-r tabular-nums", value === 0 && "opacity-20")}>
                              {value > 0 ? formatTableValue(value) : '-'}
                            </td>
                          );
                        })}
                        <td className="px-2 py-1.5 text-center font-bold bg-muted/5 tabular-nums">
                          {formatTableValue(article.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
}
