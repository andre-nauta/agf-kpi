"use client";

import { useState, useMemo, useEffect } from 'react';
import { NavBar } from '@/components/NavBar';
import { LogoBanner } from '@/components/LogoBanner';
import { AppMenu } from '@/components/AppMenu';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { getWeeksInYear } from '@/lib/kpi-types';
import { getArticleWeekData } from '@/lib/article-storage';
import { BESTELGROEPEN } from '@/lib/article-meta-types';
import { useArticleMetaFile } from '@/lib/use-article-meta';
import { ArticleFilterBar } from '@/components/ArticleFilterBar';
import { LoadingScreen } from '@/components/LoadingScreen';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Tooltip, Legend, PieChart, Pie, Cell, BarChart, Bar, LineChart, Line } from 'recharts';
import { LayoutList, TrendingUp, Euro, Package, Weight, Target, Info, Percent } from 'lucide-react';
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

export default function VerkoopGroep() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [tagFilter, setTagFilter] = useState('');
  const [metric, setMetric] = useState<'omzet' | 'stuks' | 'gewicht'>('omzet');
  const [chartMetric, setChartMetric] = useState<'euro' | 'pct'>('euro');
  const [isLoading, setIsLoading] = useState(true);
  const [hiddenGroups, setHiddenGroups] = useState<Set<string>>(new Set());
  const metaFile = useArticleMetaFile();

  const weeksInYear = useMemo(() => getWeeksInYear(year), [year]);

  // Reset hidden groups on metric or chartMetric switch
  useEffect(() => {
    setHiddenGroups(new Set());
  }, [metric, tagFilter]);

  // Bouw één keer per jaar/tag de zware groepsdata op (alle metrics tegelijk),
  // zodat metric-wisselen geen herberekening triggert.
  const yearlyRaw = useMemo(() => {
    const data = [];
    for (let w = 1; w <= weeksInYear; w++) {
      const weekArtData = getArticleWeekData(year, w);
      if (!weekArtData) continue;

      const groupBase: Record<string, { omzet: number, stuks: number, gewicht: number }> = {};
      const groupTag: Record<string, { omzet: number, stuks: number, gewicht: number }> = {};
      let weekTotalBase = { omzet: 0, klanten: 0, stuks: 0, gewicht: 0 };
      let weekTotalTag = { omzet: 0, klanten: 0, stuks: 0, gewicht: 0 };

      [...BESTELGROEPEN, 'Onbekend'].forEach(g => { 
        groupBase[g] = { omzet: 0, stuks: 0, gewicht: 0 };
        groupTag[g] = { omzet: 0, stuks: 0, gewicht: 0 };
      });

      for (const art of weekArtData.articles) {
        const m = metaFile.meta[art.artikelNr];
        const group = m?.bestelgroep || 'Onbekend';
        const hasTag = tagFilter ? m?.tags?.includes(tagFilter) : true;
        
        const val = art.totaalAantal;
        const rev = art.totaalOmzet;

        if (art.isWeighed) {
          groupBase[group].gewicht += val;
          weekTotalBase.gewicht += val;
          if (hasTag) { 
            groupTag[group].gewicht += val; 
            weekTotalTag.gewicht += val; 
          }
        } else {
          groupBase[group].stuks += val;
          weekTotalBase.stuks += val;
          if (hasTag) { 
            groupTag[group].stuks += val; 
            weekTotalTag.stuks += val; 
          }
        }
        groupBase[group].omzet += rev;
        weekTotalBase.omzet += rev;
        if (hasTag) { 
          groupTag[group].omzet += rev; 
          weekTotalTag.omzet += rev; 
        }
      }

      data.push({ week: w, groupBase, groupTag, totalBase: weekTotalBase, totalTag: weekTotalTag });
    }
    return data;
  }, [year, tagFilter, metaFile, weeksInYear]);

  const yearlyData = useMemo(() => {
    return yearlyRaw.map(({ week, groupBase, groupTag, totalBase, totalTag }) => {
      const entry: any = { week, totalBase, totalTag };
      [...BESTELGROEPEN, 'Onbekend'].forEach(g => {
        entry[`${g}_base`] = groupBase[g][metric];
        entry[`${g}_tag`] = groupTag[g][metric];
        entry[`${g}_share_total`] = totalBase[metric] > 0 ? (groupBase[g][metric] / totalBase[metric]) * 100 : 0;
        entry[`${g}_share_tag`] = totalBase[metric] > 0 ? (groupTag[g][metric] / totalBase[metric]) * 100 : 0;
        entry[`${g}_tag_pct`] = groupBase[g][metric] > 0 ? (groupTag[g][metric] / groupBase[g][metric]) * 100 : 0;
      });
      return entry;
    });
  }, [yearlyRaw, metric]);

  const yearTotals = useMemo(() => {
    const groups: Record<string, { base: number, tag: number }> = {};
    let globalBase = 0;
    let globalTag = 0;

    [...BESTELGROEPEN, 'Onbekend'].forEach(g => {
      groups[g] = { base: 0, tag: 0 };
    });

    yearlyData.forEach(w => {
      [...BESTELGROEPEN, 'Onbekend'].forEach(g => {
        groups[g].base += w[`${g}_base`];
        groups[g].tag += w[`${g}_tag`];
      });
      globalBase += w.totalBase[metric];
      globalTag += w.totalTag[metric];
    });

    return { groups, globalBase, globalTag };
  }, [yearlyData, metric]);

  useEffect(() => {
    setIsLoading(true);
    const t = setTimeout(() => setIsLoading(false), 200);
    return () => clearTimeout(t);
  }, [year, tagFilter, metric, chartMetric]);

  const formatVal = (v: number) => {
    if (metric === 'omzet') return `€${v.toLocaleString('nl-NL', { maximumFractionDigits: 0 })}`;
    if (metric === 'gewicht') return `${v.toLocaleString('nl-NL', { maximumFractionDigits: 1 })} kg`;
    return `${v.toLocaleString('nl-NL')} st`;
  };

  const getWeekLabel = (wNum: number) => {
    return `${String(year).slice(-2)}-${String(wNum).padStart(2, '0')}`;
  };

  const pieData = useMemo(() => {
    return [...BESTELGROEPEN, 'Onbekend'].map(g => ({
      name: g,
      value: tagFilter ? yearTotals.groups[g].tag : yearTotals.groups[g].base
    })).filter(d => d.value > 0);
  }, [yearTotals, tagFilter]);

  const getGroupDataKey = (g: string) => {
    if (chartMetric === 'euro') {
      return tagFilter ? `${g}_tag` : `${g}_base`;
    } else {
      return tagFilter ? `${g}_share_tag` : `${g}_share_total`;
    }
  };

  // Legenda klik-handler om weergave in grafiek in/uit te schakelen
  const handleLegendClick = (props: any) => {
    const { dataKey } = props;
    if (typeof dataKey === 'string') {
      const cleanKey = dataKey.replace('_tag', '').replace('_base', '').replace('_share_tag', '').replace('_share_total', '');
      setHiddenGroups(prev => {
        const next = new Set(prev);
        if (next.has(cleanKey)) {
          next.delete(cleanKey);
        } else {
          next.add(cleanKey);
        }
        return next;
      });
    }
  };

  // Legenda formatter om inactieve/uitgeschakelde reeksen door te strepen
  const legendFormatter = (value: string) => {
    const isHidden = hiddenGroups.has(value);
    return (
      <span className={cn(
        "cursor-pointer select-none",
        isHidden ? "text-muted-foreground/45 line-through decoration-1" : "text-foreground font-semibold"
      )}>
        {value}
      </span>
    );
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      {isLoading && <LoadingScreen />}
      
      <header className="border-b bg-card">
        <LogoBanner />
        <div className="container mx-auto px-4 py-2 flex items-center justify-between">
          <NavBar />
          <AppMenu />
        </div>
      </header>

      <main className="max-w-[1400px] mx-auto p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <LayoutList className="h-5 w-5 text-primary" />
            <h1 className="text-lg font-bold">Verkoop per Groep</h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
             <div className="flex bg-muted p-0.5 rounded-md mr-2">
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
            <ArticleFilterBar bestelgroep="" tag={tagFilter} onChange={(c) => setTagFilter(c.tag || '')} />
            <Select value={String(year)} onValueChange={v => setYear(Number(v))}>
              <SelectTrigger className="w-24 h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>{[year - 1, year, year + 1].map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </div>

        {tagFilter && (
          <Card className="bg-primary/5 border-primary/20 border-l-4 border-l-primary animate-in fade-in slide-in-from-top-2">
            <CardContent className="p-4 flex flex-col md:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-primary rounded-full text-white"><Target className="h-5 w-5" /></div>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-primary">Tag Impact Analyse: {tagFilter}</p>
                  <p className="text-sm text-muted-foreground">Cijfers tonen de bijdrage van {tagFilter} artikelen aan je totale resultaat.</p>
                </div>
              </div>
              <div className="flex gap-6">
                <div className="text-center">
                  <p className="text-[10px] uppercase font-bold text-muted-foreground">Totaal {metric}</p>
                  <p className="text-xl font-bold">{formatVal(yearTotals.globalTag)}</p>
                </div>
                <div className="text-center">
                  <p className="text-[10px] uppercase font-bold text-muted-foreground">Aandeel Totaal</p>
                  <p className="text-xl font-bold text-primary">{(yearTotals.globalBase > 0 ? (yearTotals.globalTag / yearTotals.globalBase * 100) : 0).toFixed(1)}%</p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {[...BESTELGROEPEN, 'Onbekend'].map(g => {
            const data = yearTotals.groups[g];
            if (data.base === 0) return null;
            const groupTagPct = (data.tag / data.base) * 100;

            return (
              <Card key={g} className="border-l-4" style={{ borderLeftColor: GROUP_COLORS[g] }}>
                <CardContent className="p-3">
                  <p className="text-[10px] font-bold text-muted-foreground uppercase truncate mb-1">{g}</p>
                  <p className="text-lg font-bold">{formatVal(tagFilter ? data.tag : data.base)}</p>
                  
                  {tagFilter ? (
                    <div className="mt-2 space-y-1">
                      <div className="flex justify-between text-[9px] font-medium">
                        <span>% van groep</span>
                        <span className="text-primary font-bold">{groupTagPct.toFixed(1)}%</span>
                      </div>
                      <div className="w-full h-1 bg-muted rounded-full overflow-hidden">
                        <div className="h-full bg-primary" style={{ width: `${groupTagPct}%` }} />
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 mt-1">
                      <div className="flex-1 h-1 bg-muted rounded-full overflow-hidden">
                        <div className="h-full" style={{ width: `${(data.base / yearTotals.globalBase) * 100}%`, backgroundColor: GROUP_COLORS[g] }} />
                      </div>
                      <span className="text-[10px] font-bold">{(data.base / yearTotals.globalBase * 100).toFixed(1)}%</span>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Card className="lg:col-span-2">
            <CardHeader className="py-2 px-4 flex flex-row items-center justify-between space-y-0">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-primary" />
                Wekelijkse Trend: {tagFilter ? `Aandeel ${tagFilter} per groep` : `Verdeling per groep`}
              </CardTitle>
              <div className="flex bg-muted p-0.5 rounded-md">
                <Button 
                  size="sm" 
                  variant={chartMetric === 'euro' ? 'default' : 'ghost'}
                  className={cn('h-6 px-2.5 text-[10px] gap-1', chartMetric === 'euro' && 'bg-primary text-primary-foreground shadow-sm')}
                  onClick={() => setChartMetric('euro')}
                >
                  {metric === 'omzet' ? <Euro className="h-3 w-3" /> : <Package className="h-3 w-3" />}
                  {metric === 'omzet' ? 'Euro' : metric === 'gewicht' ? 'Kg' : 'Stuks'}
                </Button>
                <Button 
                  size="sm" 
                  variant={chartMetric === 'pct' ? 'default' : 'ghost'}
                  className={cn('h-6 px-2.5 text-[10px] gap-1', chartMetric === 'pct' && 'bg-primary text-primary-foreground shadow-sm')}
                  onClick={() => setChartMetric('pct')}
                >
                  <Percent className="h-3 w-3" /> Percentage
                </Button>
              </div>
            </CardHeader>
            <CardContent className="h-80 px-2 pb-6">
              <ResponsiveContainer width="100%" height="100%">
                {chartMetric === 'euro' ? (
                  <BarChart data={yearlyData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.3} />
                    <XAxis dataKey="week" fontSize={10} tickFormatter={v => `W${v}`} />
                    <YAxis 
                      fontSize={10} 
                      tickFormatter={v => {
                        if (metric === 'omzet') return `€${v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v}`;
                        if (metric === 'gewicht') return `${v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v} kg`;
                        return v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v;
                      }}
                    />
                    <Tooltip 
                      formatter={(v: number) => [formatVal(v), 'Waarde']}
                      contentStyle={{ fontSize: '11px', borderRadius: '8px' }}
                    />
                    <Legend iconType="circle" onClick={handleLegendClick} formatter={legendFormatter} wrapperStyle={{ fontSize: '10px', paddingTop: '10px' }} />
                    {[...BESTELGROEPEN, 'Onbekend'].map(g => (
                      <Bar 
                        key={g} 
                        dataKey={getGroupDataKey(g)} 
                        stackId="1" 
                        fill={GROUP_COLORS[g]} 
                        name={g}
                        hide={hiddenGroups.has(g)}
                      />
                    ))}
                  </BarChart>
                ) : (
                  <LineChart data={yearlyData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.3} />
                    <XAxis dataKey="week" fontSize={10} tickFormatter={v => `W${v}`} />
                    <YAxis fontSize={10} unit="%" domain={['auto', 'auto']} />
                    <Tooltip 
                      formatter={(v: number) => [`${v.toFixed(1)}%`, 'Aandeel']}
                      contentStyle={{ fontSize: '11px', borderRadius: '8px' }}
                    />
                    <Legend iconType="circle" onClick={handleLegendClick} formatter={legendFormatter} wrapperStyle={{ fontSize: '10px', paddingTop: '10px' }} />
                    {[...BESTELGROEPEN, 'Onbekend'].map(g => (
                      <Line 
                        key={g} 
                        type="monotone"
                        dataKey={getGroupDataKey(g)} 
                        stroke={GROUP_COLORS[g]} 
                        strokeWidth={2}
                        dot={false}
                        name={g}
                        hide={hiddenGroups.has(g)}
                        isAnimationActive={false}
                      />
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
                Verdeling totale verkoop ({tagFilter || 'Totaal'})
              </CardTitle>
            </CardHeader>
            <CardContent className="h-80 flex items-center pr-4">
              <div className="flex-1 h-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieData}
                      cx="50%" cy="50%" outerRadius={80} paddingAngle={0} dataKey="value" stroke="none"
                    >
                      {pieData.map((d, index) => (
                        <Cell key={index} fill={GROUP_COLORS[d.name] || 'hsl(220 10% 60%)'} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v: number) => formatVal(v)} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              {/* Legenda aan de rechterkant */}
              <div className="flex flex-col gap-2 w-32 border-l pl-4 py-2">
                {pieData.map(d => (
                  <div key={d.name} className="flex flex-col">
                    <div className="flex items-center gap-1.5">
                      <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: GROUP_COLORS[d.name] || 'hsl(220 10% 60%)' }} />
                      <span className="text-[10px] font-bold truncate leading-tight">{d.name}</span>
                    </div>
                    <span className="text-[9px] text-muted-foreground ml-3">
                      {((d.value / (tagFilter ? yearTotals.globalTag : yearTotals.globalBase)) * 100).toFixed(1)}%
                    </span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader className="py-2 px-4 border-b">
            <CardTitle className="text-sm font-semibold">
              Wekelijkse waarden per {tagFilter ? `Impact van ${tagFilter}` : `bijdrage per groep`}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-auto max-h-[500px]">
              <table className="w-full text-[10px] border-collapse">
                <thead>
                  <tr className="bg-muted/50 sticky top-0 z-10 border-b">
                    <th className="px-2 py-2 text-left border-r font-bold">Week</th>
                    {BESTELGROEPEN.map(g => (
                      <th key={g} className="px-2 py-2 text-right border-r" style={{ borderBottom: `2px solid ${GROUP_COLORS[g]}` }}>
                        <div className="leading-tight">{g}</div>
                        <div className="text-[8px] font-normal text-muted-foreground">{tagFilter ? `${tagFilter} | %` : `waarde | %`}</div>
                      </th>
                    ))}
                    <th className="px-2 py-2 text-right font-bold bg-muted/30">Totaal {tagFilter ? tagFilter : ''}</th>
                  </tr>
                </thead>
                <tbody>
                  {yearlyData.map(w => (
                    <tr key={w.week} className="border-b hover:bg-muted/30 transition-colors">
                      <td className="px-2 py-1.5 border-r font-bold bg-muted/10">{getWeekLabel(w.week)}</td>
                      {BESTELGROEPEN.map(g => {
                        const val = tagFilter ? w[`${g}_tag`] : w[`${g}_base`];
                        const pct = tagFilter ? w[`${g}_tag_pct`] : (w.totalBase[metric] > 0 ? (w[`${g}_base`] / w.totalBase[metric]) * 100 : 0);
                        return (
                          <td key={g} className={cn("px-2 py-1.5 text-right border-r tabular-nums", val === 0 && "opacity-20")}>
                            <div className="font-medium">{val > 0 ? val.toLocaleString('nl-NL', { maximumFractionDigits: 0 }) : '-'}</div>
                            <div className={cn("text-[9px]", pct > 20 ? "text-primary font-bold" : "text-muted-foreground")}>
                              {pct > 0 ? `${pct.toFixed(1)}%` : ''}
                            </div>
                          </td>
                        );
                      })}
                      <td className="px-2 py-1.5 text-right font-bold bg-muted/5 tabular-nums">
                        <div className="leading-tight">
                          {formatVal(tagFilter ? w.totalTag[metric] : w.totalBase[metric])}
                          {tagFilter && (
                            <div className="text-[9px] text-primary font-bold">
                              {(w.totalBase[metric] > 0 ? (w.totalTag[metric] / w.totalBase[metric] * 100) : 0).toFixed(1)}% van wk
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="sticky bottom-0 bg-muted/90 backdrop-blur-sm border-t-2 font-bold">
                   <tr>
                    <td className="px-2 py-2 border-r">Jaar Totaal</td>
                    {BESTELGROEPEN.map(g => {
                      const val = tagFilter ? yearTotals.groups[g].tag : yearTotals.groups[g].base;
                      const pct = tagFilter ? (yearTotals.groups[g].base > 0 ? (val / yearTotals.groups[g].base * 100) : 0) : (val / yearTotals.globalBase * 100);
                      return (
                        <td key={g} className="px-2 py-2 text-right border-r">
                           <div>{val.toLocaleString('nl-NL', { maximumFractionDigits: 0 })}</div>
                           <div className="text-[9px] text-primary">{pct.toFixed(1)}%</div>
                        </td>
                      );
                    })}
                    <td className="px-2 py-2 text-right">
                      {formatVal(tagFilter ? yearTotals.globalTag : yearTotals.globalBase)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}