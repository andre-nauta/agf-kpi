"use client";

import { useState, useMemo, useEffect } from 'react';
import { NavBar } from '@/components/NavBar';
import { LogoBanner } from '@/components/LogoBanner';
import { AppMenu } from '@/components/AppMenu';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { 
  TrendingUp, TrendingDown, AlertTriangle, Info, ArrowRight, 
  Euro, Package, History, LayoutDashboard, LineChart, CheckCircle2 
} from 'lucide-react';
import { getAvailableDervingWeeks, getDervingWeek, enrichDervingArticles } from '@/lib/derving-storage';
import { getWeeksInYear } from '@/lib/kpi-types';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, AreaChart, Area } from 'recharts';
import { LoadingScreen } from '@/components/LoadingScreen';
import { ArticleFilterBar } from '@/components/ArticleFilterBar';
import { useArticleMetaFile, matchesArticleFilter } from '@/lib/use-article-meta';
import { cn } from '@/lib/utils';

type Range = 4 | 8 | 12;

interface ArticleTrend {
  artikelNr: string;
  omschrijving: string;
  inhoud: string;
  totalEuro: number;
  totalStuks: number;
  avgOmzetEuro: number;
  avgPerc: number;
  history: { week: number, euro: number }[];
  slope: number; // Positief = stijgende derving (slecht), Negatief = dalende derving (goed)
  trend: 'up' | 'down' | 'stable';
}

export default function DervingAnalyse() {
  const [range, setRange] = useState<Range>(8);
  const [bgFilter, setBgFilter] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const metaFile = useArticleMetaFile();

  // Haal de meest recente weken op
  const availableWeeks = useMemo(() => getAvailableDervingWeeks().reverse(), []);

  const analyzedData = useMemo(() => {
    if (availableWeeks.length === 0) return null;

    const weeksToAnalyze = availableWeeks.slice(0, range).reverse();
    const articleMap = new Map<string, ArticleTrend>();

    weeksToAnalyze.forEach((w, index) => {
      const data = getDervingWeek(w.year, w.week);
      if (!data) return;

      const enriched = enrichDervingArticles(w.year, w.week, data.articles);
      
      enriched.forEach(art => {
        if (!articleMap.has(art.artikelNr)) {
          articleMap.set(art.artikelNr, {
            artikelNr: art.artikelNr,
            omschrijving: metaFile.meta[art.artikelNr]?.naamOverride || art.omschrijving,
            inhoud: art.inhoud,
            totalEuro: 0,
            totalStuks: 0,
            avgOmzetEuro: 0,
            avgPerc: 0,
            history: weeksToAnalyze.map(wk => ({ week: wk.week, euro: 0 })),
            slope: 0,
            trend: 'stable'
          });
        }

        const entry = articleMap.get(art.artikelNr)!;
        entry.totalEuro += art.totaalDervingExclBtw;
        entry.totalStuks += art.dervingStuks;
        entry.avgOmzetEuro += art.omzetEuro;
        entry.history[index].euro = art.totaalDervingExclBtw;
      });
    });

    // Bereken trends en gemiddeldes
    const result = Array.from(articleMap.values())
      .filter(a => matchesArticleFilter(a.artikelNr, metaFile.meta, bgFilter, tagFilter))
      .map(a => {
        const count = weeksToAnalyze.length;
        a.avgOmzetEuro = a.avgOmzetEuro / count;
        a.avgPerc = a.avgOmzetEuro > 0 ? (a.totalEuro / (a.avgOmzetEuro * count)) * 100 : (a.totalEuro > 0 ? 100 : 0);

        // Simpele trend berekening: laatste helft vs eerste helft
        const mid = Math.floor(count / 2);
        const firstHalf = a.history.slice(0, mid).reduce((sum, h) => sum + h.euro, 0) / mid;
        const secondHalf = a.history.slice(mid).reduce((sum, h) => sum + h.euro, 0) / (count - mid);
        
        a.slope = secondHalf - firstHalf;
        if (a.slope > 1) a.trend = 'up';
        else if (a.slope < -1) a.trend = 'down';
        else a.trend = 'stable';

        return a;
      });

    return {
      articles: result.sort((a, b) => b.totalEuro - a.totalEuro),
      totalWaste: result.reduce((sum, a) => sum + a.totalEuro, 0),
      risers: result.filter(a => a.trend === 'up').length,
      fallers: result.filter(a => a.trend === 'down').length,
      weeks: weeksToAnalyze
    };
  }, [range, availableWeeks, bgFilter, tagFilter, metaFile]);

  useEffect(() => {
    setIsLoading(true);
    const t = setTimeout(() => setIsLoading(false), 300);
    return () => clearTimeout(t);
  }, [range, bgFilter, tagFilter]);

  if (!analyzedData && !isLoading) {
    return <div className="p-8 text-center">Geen dervingsgegevens beschikbaar om te analyseren.</div>;
  }

  const topOffenders = analyzedData?.articles.slice(0, 10) || [];
  const urgentArticles = analyzedData?.articles.filter(a => a.trend === 'up' && a.totalEuro > range * 5).slice(0, 5) || [];
  const improvingArticles = analyzedData?.articles.filter(a => a.trend === 'down' && a.totalEuro > range * 2).slice(0, 5) || [];

  return (
    <div className="min-h-screen bg-background">
      {isLoading && <LoadingScreen message="Lange-termijn trends worden berekend..." />}
      
      <header className="border-b bg-card">
        <LogoBanner />
        <div className="container mx-auto px-4 py-2 flex items-center justify-between">
          <NavBar />
          <AppMenu />
        </div>
      </header>

      <main className="max-w-[1400px] mx-auto p-4 space-y-6">
        {/* Header & Controls */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <History className="h-6 w-6 text-primary" />
              Derving Trend Analyse
            </h1>
            <p className="text-muted-foreground text-sm">Analyse van structurele derving over de afgelopen {range} weken.</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex bg-muted p-1 rounded-lg">
              {[4, 8, 12].map((r) => (
                <Button 
                  key={r}
                  variant={range === r ? "default" : "ghost"}
                  size="sm"
                  className="h-8 text-xs px-4"
                  onClick={() => setRange(r as Range)}
                >
                  {r} wkn
                </Button>
              ))}
            </div>
            <ArticleFilterBar 
              bestelgroep={bgFilter} 
              tag={tagFilter} 
              onChange={c => {
                if (c.bestelgroep !== undefined) setBgFilter(c.bestelgroep);
                if (c.tag !== undefined) setTagFilter(c.tag);
              }} 
            />
          </div>
        </div>

        {/* Summary Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card className="bg-primary/5 border-primary/20">
            <CardContent className="p-4 flex items-center gap-4">
              <div className="p-3 bg-primary/10 rounded-full"><Euro className="h-6 w-6 text-primary" /></div>
              <div>
                <p className="text-xs font-bold text-muted-foreground uppercase">Totale Derving ({range} wk)</p>
                <p className="text-2xl font-black">€{analyzedData?.totalWaste.toLocaleString('nl-NL', { maximumFractionDigits: 0 })}</p>
              </div>
            </CardContent>
          </Card>
          <Card className="bg-destructive/5 border-destructive/20">
            <CardContent className="p-4 flex items-center gap-4">
              <div className="p-3 bg-destructive/10 rounded-full"><TrendingUp className="h-6 w-6 text-destructive" /></div>
              <div>
                <p className="text-xs font-bold text-muted-foreground uppercase">Stijgende Trend</p>
                <p className="text-2xl font-black text-destructive">{analyzedData?.risers} artikelen</p>
              </div>
            </CardContent>
          </Card>
          <Card className="bg-emerald-50 border-emerald-200">
            <CardContent className="p-4 flex items-center gap-4">
              <div className="p-3 bg-emerald-100 rounded-full"><TrendingDown className="h-6 w-6 text-emerald-600" /></div>
              <div>
                <p className="text-xs font-bold text-muted-foreground uppercase">Dalende Trend</p>
                <p className="text-2xl font-black text-emerald-600">{analyzedData?.fallers} artikelen</p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Advice & Charts Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Actionable Advice */}
          <Card className="lg:col-span-1 border-l-4 border-l-primary">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-bold flex items-center gap-2">
                <Info className="h-4 w-4 text-primary" />
                Derving Advies & Actie
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {urgentArticles.length > 0 ? (
                <div className="space-y-3">
                  <p className="text-[11px] font-bold uppercase text-destructive flex items-center gap-1">
                    <AlertTriangle className="h-3 w-3" /> Directe Aandacht Nodig
                  </p>
                  {urgentArticles.map(a => (
                    <div key={a.artikelNr} className="bg-destructive/5 p-2 rounded border border-destructive/10 text-xs">
                      <div className="flex justify-between font-bold mb-1">
                        <span>{a.omschrijving}</span>
                        <span className="text-destructive">+€{a.slope.toFixed(0)}/wk</span>
                      </div>
                      <p className="text-muted-foreground leading-snug">
                        Derving stijgt structureel. Controleer bestelvolume en houdbaarheid in het schap.
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-8 text-center">
                  <CheckCircle2 className="h-8 w-8 text-emerald-500 mb-2" />
                  <p className="text-xs font-medium">Geen artikelen met kritieke stijgende trends gevonden.</p>
                </div>
              )}

              {improvingArticles.length > 0 && (
                <div className="pt-2 space-y-3 border-t">
                  <p className="text-[11px] font-bold uppercase text-emerald-600">Goed Bezig (Verbetering)</p>
                  {improvingArticles.map(a => (
                    <div key={a.artikelNr} className="bg-emerald-50 p-2 rounded border border-emerald-100 text-xs">
                      <div className="flex justify-between font-bold mb-1">
                        <span>{a.omschrijving}</span>
                        <span className="text-emerald-600">-{Math.abs(a.slope).toFixed(0)}/wk</span>
                      </div>
                      <p className="text-muted-foreground">Maatregelen lijken te werken voor dit artikel.</p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Top Offenders Chart */}
          <Card className="lg:col-span-2">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-bold">Top 10 Derving Posten (Totaal € over {range} wk)</CardTitle>
              <CardDescription className="text-[10px]">De artikelen die over de hele periode de hoogste kostenpost vormen.</CardDescription>
            </CardHeader>
            <CardContent className="h-80 pt-4">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topOffenders} layout="vertical" margin={{ left: 40, right: 30 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} />
                  <XAxis type="number" fontSize={10} axisLine={false} tickLine={false} tickFormatter={(v) => `€${v}`} />
                  <YAxis 
                    dataKey="omschrijving" 
                    type="category" 
                    fontSize={9} 
                    width={100} 
                    axisLine={false} 
                    tickLine={false} 
                  />
                  <Tooltip 
                    cursor={{fill: 'rgba(0,0,0,0.05)'}}
                    contentStyle={{ fontSize: '11px', borderRadius: '8px' }}
                    formatter={(v: number) => [`€${v.toFixed(2)}`, 'Totaal Derving']}
                  />
                  <Bar dataKey="totalEuro" radius={[0, 4, 4, 0]} barSize={20}>
                    {topOffenders.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.trend === 'up' ? 'hsl(var(--destructive))' : 'hsl(var(--primary))'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>

        {/* Detailed Table with Sparklines */}
        <Card>
          <CardHeader className="py-3 px-4 border-b">
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              <LayoutDashboard className="h-4 w-4" />
              Gedetailleerde Trend Lijst
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-[11px] border-collapse">
                <thead>
                  <tr className="bg-muted/50 border-b">
                    <th className="px-4 py-2 text-left font-bold w-16">Art.nr</th>
                    <th className="px-4 py-2 text-left font-bold">Artikelomschrijving</th>
                    <th className="px-4 py-2 text-center font-bold">Trend</th>
                    <th className="px-4 py-2 text-right font-bold w-28">Afgelopen {range} wk</th>
                    <th className="px-4 py-2 text-right font-bold">Gem. Perc.</th>
                    <th className="px-4 py-2 text-center font-bold w-40">Verloop (€)</th>
                  </tr>
                </thead>
                <tbody>
                  {analyzedData?.articles.map(a => (
                    <tr key={a.artikelNr} className="border-b hover:bg-muted/20 transition-colors">
                      <td className="px-4 py-2 font-mono text-muted-foreground">{a.artikelNr}</td>
                      <td className="px-4 py-2">
                        <div className="font-bold">{a.omschrijving}</div>
                        <div className="text-[9px] text-muted-foreground">{a.inhoud}</div>
                      </td>
                      <td className="px-4 py-2 text-center">
                        {a.trend === 'up' && <Badge variant="destructive" className="h-5 text-[9px] gap-1 px-1.5"><TrendingUp className="h-3 w-3" /> Stijgend</Badge>}
                        {a.trend === 'down' && <Badge variant="secondary" className="h-5 text-[9px] gap-1 px-1.5 bg-emerald-100 text-emerald-700 hover:bg-emerald-100"><TrendingDown className="h-3 w-3" /> Dalend</Badge>}
                        {a.trend === 'stable' && <Badge variant="outline" className="h-5 text-[9px] gap-1 px-1.5 text-muted-foreground"><ArrowRight className="h-3 w-3" /> Stabiel</Badge>}
                      </td>
                      <td className="px-4 py-2 text-right tabular-nums">
                        <div className="font-bold text-sm">€{a.totalEuro.toFixed(2)}</div>
                        <div className="text-[9px] text-muted-foreground">{Math.round(a.totalStuks)} stuks totaal</div>
                      </td>
                      <td className="px-4 py-2 text-right tabular-nums font-medium">
                        <span className={cn(a.avgPerc > 5 ? "text-destructive" : (a.avgPerc > 2 ? "text-orange-600" : "text-emerald-600"))}>
                          {a.avgPerc.toFixed(2)}%
                        </span>
                      </td>
                      <td className="px-4 py-2">
                        <div className="h-10 w-full">
                          <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={a.history}>
                              <Area 
                                type="monotone" 
                                dataKey="euro" 
                                stroke={a.trend === 'up' ? 'hsl(var(--destructive))' : (a.trend === 'down' ? '#10b981' : '#94a3b8')} 
                                fill={a.trend === 'up' ? 'hsl(var(--destructive)/0.1)' : (a.trend === 'down' ? '#10b98120' : '#94a3b810')} 
                                strokeWidth={1.5}
                                isAnimationActive={false}
                              />
                            </AreaChart>
                          </ResponsiveContainer>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}