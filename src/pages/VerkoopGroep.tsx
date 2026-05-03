"use client";

import { useState, useMemo, useEffect } from 'react';
import { NavBar } from '@/components/NavBar';
import { LogoBanner } from '@/components/LogoBanner';
import { AppMenu } from '@/components/AppMenu';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { getWeeksInYear } from '@/lib/kpi-types';
import { getArticleWeekData, getAvailableArticleWeeks } from '@/lib/article-storage';
import { BESTELGROEPEN, Bestelgroep } from '@/lib/article-meta-types';
import { useArticleMetaFile, matchesArticleFilter } from '@/lib/use-article-meta';
import { ArticleFilterBar } from '@/components/ArticleFilterBar';
import { LoadingScreen } from '@/components/LoadingScreen';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Tooltip, Legend, AreaChart, Area, Cell, PieChart, Pie } from 'recharts';
import { BarChart3, PieChart as PieIcon, LayoutList, TrendingUp, Euro, Package, Weight } from 'lucide-react';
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
  const [metric, setMode] = useState<'omzet' | 'stuks' | 'gewicht'>('omzet');
  const [isLoading, setIsLoading] = useState(true);
  const metaFile = useArticleMetaFile();

  const weeksInYear = useMemo(() => getWeeksInYear(year), [year]);

  // Aggregatie van data per week en per groep
  const yearlyData = useMemo(() => {
    const data = [];
    for (let w = 1; w <= weeksInYear; w++) {
      const weekArtData = getArticleWeekData(year, w);
      if (!weekArtData) continue;

      const groupTotals: Record<string, { omzet: number, stuks: number, gewicht: number }> = {};
      let weekTotal = { omzet: 0, stuks: 0, gewicht: 0 };

      // Initialiseer groepen
      [...BESTELGROEPEN, 'Onbekend'].forEach(g => {
        groupTotals[g] = { omzet: 0, stuks: 0, gewicht: 0 };
      });

      weekArtData.articles.forEach(art => {
        // Pas tag filter toe
        if (tagFilter && !metaFile.meta[art.artikelNr]?.tags?.includes(tagFilter)) return;

        const m = metaFile.meta[art.artikelNr];
        const group = m?.bestelgroep || 'Onbekend';
        
        const val = art.totaalAantal;
        const rev = art.totaalOmzet;

        if (art.isWeighed) {
          groupTotals[group].gewicht += val;
          weekTotal.gewicht += val;
        } else {
          groupTotals[group].stuks += val;
          weekTotal.stuks += val;
        }
        groupTotals[group].omzet += rev;
        weekTotal.omzet += rev;
      });

      const entry: any = { week: w, total: weekTotal };
      [...BESTELGROEPEN, 'Onbekend'].forEach(g => {
        const gData = groupTotals[g];
        entry[g] = gData[metric];
        entry[`${g}_pct`] = weekTotal[metric] > 0 ? (gData[metric] / weekTotal[metric]) * 100 : 0;
        entry[`${g}_all`] = gData; // bewaar alles voor overzicht
      });

      data.push(entry);
    }
    return data;
  }, [year, tagFilter, metric, metaFile, weeksInYear]);

  // Bereken jaar-totalen voor aandeel kaarten
  const yearTotals = useMemo(() => {
    const res: Record<string, { omzet: number, stuks: number, gewicht: number }> = {};
    let total = { omzet: 0, stuks: 0, gewicht: 0 };

    [...BESTELGROEPEN, 'Onbekend'].forEach(g => {
      res[g] = { omzet: 0, stuks: 0, gewicht: 0 };
    });

    yearlyData.forEach(w => {
      [...BESTELGROEPEN, 'Onbekend'].forEach(g => {
        res[g].omzet += w[`${g}_all`].omzet;
        res[g].stuks += w[`${g}_all`].stuks;
        res[g].gewicht += w[`${g}_all`].gewicht;
      });
      total.omzet += w.total.omzet;
      total.stuks += w.total.stuks;
      total.gewicht += w.total.gewicht;
    });

    return { groups: res, global: total };
  }, [yearlyData]);

  useEffect(() => {
    setIsLoading(true);
    const t = setTimeout(() => setIsLoading(false), 300);
    return () => clearTimeout(t);
  }, [year, tagFilter, metric]);

  const formatVal = (v: number) => {
    if (metric === 'omzet') return `€${v.toLocaleString('nl-NL', { maximumFractionDigits: 0 })}`;
    if (metric === 'gewicht') return `${v.toLocaleString('nl-NL', { maximumFractionDigits: 1 })} kg`;
    return `${v.toLocaleString('nl-NL')} st`;
  };

  const chartConfig = useMemo(() => {
    const config: any = {};
    [...BESTELGROEPEN, 'Onbekend'].forEach(g => {
      config[g] = { label: g, color: GROUP_COLORS[g] };
    });
    return config;
  }, []);

  const pieData = useMemo(() => {
    return [...BESTELGROEPEN, 'Onbekend']
      .map(g => ({ name: g, value: yearTotals.groups[g][metric] }))
      .filter(d => d.value > 0);
  }, [yearTotals, metric]);

  return (
    <div className="min-h-screen bg-background">
      {isLoading && <LoadingScreen message="Groepsdata wordt berekend..." />}
      
      <header className="border-b bg-card">
        <LogoBanner />
        <div className="container mx-auto px-4 py-2 flex items-center justify-between">
          <NavBar />
          <AppMenu />
        </div>
      </header>

      <main className="max-w-[1400px] mx-auto p-4 space-y-4">
        {/* Filter Section */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <LayoutList className="h-5 w-5 text-primary" />
            <h1 className="text-lg font-bold">Verkoop per Groep</h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
             <div className="flex bg-muted p-0.5 rounded-md mr-2">
              <Button 
                variant={metric === 'omzet' ? 'secondary' : 'ghost'} 
                size="sm" 
                className="h-7 px-3 text-xs gap-1.5" 
                onClick={() => setMode('omzet')}
              >
                <Euro className="h-3.5 w-3.5" /> Omzet
              </Button>
              <Button 
                variant={metric === 'stuks' ? 'secondary' : 'ghost'} 
                size="sm" 
                className="h-7 px-3 text-xs gap-1.5" 
                onClick={() => setMode('stuks')}
              >
                <Package className="h-3.5 w-3.5" /> Stuks
              </Button>
              <Button 
                variant={metric === 'gewicht' ? 'secondary' : 'ghost'} 
                size="sm" 
                className="h-7 px-3 text-xs gap-1.5" 
                onClick={() => setMode('gewicht')}
              >
                <Weight className="h-3.5 w-3.5" /> Kg
              </Button>
            </div>

            <ArticleFilterBar 
              bestelgroep="" 
              tag={tagFilter} 
              onChange={(c) => setTagFilter(c.tag || '')} 
            />
            
            <Select value={String(year)} onValueChange={v => setYear(Number(v))}>
              <SelectTrigger className="w-24 h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {[year - 1, year, year + 1].map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Overview Stats */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {[...BESTELGROEPEN, 'Onbekend'].map(g => {
            const val = yearTotals.groups[g][metric];
            const pct = yearTotals.global[metric] > 0 ? (val / yearTotals.global[metric]) * 100 : 0;
            if (val === 0) return null;
            return (
              <Card key={g} className="border-l-4" style={{ borderLeftColor: GROUP_COLORS[g] }}>
                <CardContent className="p-3">
                  <p className="text-[10px] font-bold text-muted-foreground uppercase truncate">{g}</p>
                  <p className="text-lg font-bold">{formatVal(val)}</p>
                  <div className="flex items-center gap-1.5 mt-1">
                    <div className="flex-1 h-1 bg-muted rounded-full overflow-hidden">
                      <div className="h-full" style={{ width: `${pct}%`, backgroundColor: GROUP_COLORS[g] }} />
                    </div>
                    <span className="text-[10px] font-bold">{pct.toFixed(1)}%</span>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Main Chart */}
          <Card className="lg:col-span-2">
            <CardHeader className="py-3 px-4">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-primary" />
                Trend {metric} aandeel per week
              </CardTitle>
            </CardHeader>
            <CardContent className="h-72 px-2">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={yearlyData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.3} />
                  <XAxis dataKey="week" fontSize={10} tickFormatter={v => `W${v}`} />
                  <YAxis fontSize={10} unit="%" domain={[0, 100]} />
                  <Tooltip 
                    formatter={(v: number) => [`${v.toFixed(1)}%`, 'Aandeel']}
                    contentStyle={{ fontSize: '11px', borderRadius: '8px' }}
                  />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: '10px', paddingTop: '10px' }} />
                  {[...BESTELGROEPEN, 'Onbekend'].reverse().map(g => (
                    <Area 
                      key={g} 
                      type="monotone" 
                      dataKey={`${g}_pct`} 
                      stackId="1" 
                      stroke={GROUP_COLORS[g]} 
                      fill={GROUP_COLORS[g]} 
                      name={g}
                    />
                  ))}
                </AreaChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* Share Chart */}
          <Card>
            <CardHeader className="py-3 px-4">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <PieIcon className="h-4 w-4 text-primary" />
                Mix Jaartotaal ({metric})
              </CardTitle>
            </CardHeader>
            <CardContent className="h-72 flex flex-col items-center">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={85}
                    paddingAngle={2}
                    dataKey="value"
                  >
                    {pieData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={GROUP_COLORS[entry.name]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v: number) => formatVal(v)} />
                </PieChart>
              </ResponsiveContainer>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1 w-full mt-2">
                {pieData.map(d => (
                  <div key={d.name} className="flex items-center gap-1.5">
                    <div className="w-2 h-2 rounded-full" style={{ backgroundColor: GROUP_COLORS[d.name] }} />
                    <span className="text-[10px] truncate">{d.name}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Insight Idea: Value vs Volume */}
        {metric === 'omzet' && (
          <Card>
            <CardHeader className="py-3">
              <CardTitle className="text-sm font-semibold">Inzicht: Waarde vs. Volume per Groep</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                {[...BESTELGROEPEN, 'Onbekend'].map(g => {
                  const rev = yearTotals.groups[g].omzet;
                  const vol = yearTotals.groups[g].stuks + (yearTotals.groups[g].gewicht * 2); // Simpele normalisatie
                  if (rev === 0) return null;
                  const revPct = (rev / yearTotals.global.omzet) * 100;
                  const volPct = ((yearTotals.groups[g].stuks + yearTotals.groups[g].gewicht) / (yearTotals.global.stuks + yearTotals.global.gewicht)) * 100;
                  
                  return (
                    <div key={g} className="space-y-2">
                      <div className="flex justify-between text-[10px] font-bold">
                        <span className="truncate">{g}</span>
                        <span className={cn(revPct > volPct ? "text-accent" : "text-muted-foreground")}>
                          {revPct > volPct ? 'High Value' : 'High Volume'}
                        </span>
                      </div>
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[8px] w-8 text-muted-foreground">Omzet</span>
                          <div className="flex-1 h-1.5 bg-muted rounded-full">
                            <div className="h-full bg-primary" style={{ width: `${revPct}%` }} />
                          </div>
                          <span className="text-[9px] w-8 text-right">{revPct.toFixed(0)}%</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[8px] w-8 text-muted-foreground">Volume</span>
                          <div className="flex-1 h-1.5 bg-muted rounded-full">
                            <div className="h-full bg-accent" style={{ width: `${volPct}%` }} />
                          </div>
                          <span className="text-[9px] w-8 text-right">{volPct.toFixed(0)}%</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Detailed Weekly Table */}
        <Card>
          <CardHeader className="py-2 px-4 border-b">
            <CardTitle className="text-sm font-semibold">Wekelijks overzicht aandeel ({metric})</CardTitle>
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
                        <div className="text-[8px] font-normal text-muted-foreground">bedrag | %</div>
                      </th>
                    ))}
                    <th className="px-2 py-2 text-right font-bold bg-muted/30">Totaal</th>
                  </tr>
                </thead>
                <tbody>
                  {yearlyData.map(w => (
                    <tr key={w.week} className="border-b hover:bg-muted/30 transition-colors">
                      <td className="px-2 py-1.5 border-r font-bold bg-muted/10">W{w.week}</td>
                      {BESTELGROEPEN.map(g => {
                        const val = w[g];
                        const pct = w[`${g}_pct`];
                        return (
                          <td key={g} className="px-2 py-1.5 text-right border-r tabular-nums">
                            <div className={cn("font-medium", val === 0 && "opacity-20")}>{val > 0 ? val.toLocaleString('nl-NL', { maximumFractionDigits: 0 }) : '-'}</div>
                            <div className={cn("text-[9px]", pct > 25 ? "text-accent font-bold" : "text-muted-foreground")}>
                              {pct > 0 ? `${pct.toFixed(1)}%` : ''}
                            </div>
                          </td>
                        );
                      })}
                      <td className="px-2 py-1.5 text-right font-bold bg-muted/5 tabular-nums">
                        {w.total[metric].toLocaleString('nl-NL', { maximumFractionDigits: 0 })}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="sticky bottom-0 bg-muted/90 backdrop-blur-sm border-t-2 font-bold">
                   <tr>
                    <td className="px-2 py-2 border-r">Totaal</td>
                    {BESTELGROEPEN.map(g => {
                      const val = yearTotals.groups[g][metric];
                      const pct = (val / yearTotals.global[metric]) * 100;
                      return (
                        <td key={g} className="px-2 py-2 text-right border-r">
                           <div>{val.toLocaleString('nl-NL', { maximumFractionDigits: 0 })}</div>
                           <div className="text-[9px] text-primary">{pct.toFixed(1)}%</div>
                        </td>
                      );
                    })}
                    <td className="px-2 py-2 text-right">{yearTotals.global[metric].toLocaleString('nl-NL', { maximumFractionDigits: 0 })}</td>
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