"use client";

import { useState, useMemo, useEffect } from 'react';
import { NavBar } from '@/components/NavBar';
import { LogoBanner } from '@/components/LogoBanner';
import { AppMenu } from '@/components/AppMenu';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { getWeeksInYear } from '@/lib/kpi-types';
import { getDervingWeek } from '@/lib/derving-storage';
import { getArticleWeekData } from '@/lib/article-storage';
import { Search, AlertTriangle, Calendar, BarChart3, Euro, Percent, Package } from 'lucide-react';
import { cn } from '@/lib/utils';
import { DervingHistoryGrid } from '@/components/DervingHistoryGrid';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, LabelList } from 'recharts';
import { LoadingScreen } from '@/components/LoadingScreen';

interface AggregatedDerving {
  artikelNr: string;
  omschrijving: string;
  inhoud: string;
  weeks: Record<number, { stuks: number, euro: number, pct: number }>;
}

export default function DervingJaar() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [searchTerm, setSearchTerm] = useState('');
  const [mode, setMode] = useState<'euro' | 'pct' | 'stuks'>('euro');
  const [selectedArticleNr, setSelectedArticleNr] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [dervingData, setDervingData] = useState<AggregatedDerving[]>([]);

  const weeksInYear = useMemo(() => getWeeksInYear(year), [year]);
  
  useEffect(() => {
    setIsLoading(true);
    const timer = setTimeout(() => {
      const map = new Map<string, AggregatedDerving>();

      for (let w = 1; w <= weeksInYear; w++) {
        const dervData = getDervingWeek(year, w);
        if (!dervData) continue;

        // Voor inhoud-verrijking
        const artData = getArticleWeekData(year, w);
        const artMap = artData ? new Map(artData.articles.map(a => [a.artikelNr, a])) : new Map();

        for (const art of dervData.articles) {
          if (!map.has(art.artikelNr)) {
            const matching = artMap.get(art.artikelNr);
            map.set(art.artikelNr, {
              artikelNr: art.artikelNr,
              omschrijving: art.omschrijving,
              inhoud: matching?.inhoud || '',
              weeks: {}
            });
          }
          
          const entry = map.get(art.artikelNr)!;
          entry.weeks[w] = {
            stuks: art.dervingStuks,
            euro: art.totaalDervingExclBtw,
            pct: art.dervingPercentage
          };
          if (!entry.inhoud && artMap.has(art.artikelNr)) {
            entry.inhoud = artMap.get(art.artikelNr)!.inhoud;
          }
        }
      }
      
      const sorted = Array.from(map.values()).sort((a, b) => a.omschrijving.localeCompare(b.omschrijving));
      setDervingData(sorted);
      setIsLoading(false);
    }, 100);

    return () => clearTimeout(timer);
  }, [year, weeksInYear]);

  const filteredArticles = useMemo(() => {
    if (!searchTerm) return dervingData;
    const term = searchTerm.toLowerCase();
    return dervingData.filter(a => 
      a.omschrijving.toLowerCase().includes(term) || 
      a.artikelNr.toLowerCase().includes(term)
    );
  }, [dervingData, searchTerm]);

  const selectedArticle = useMemo(() => {
    return dervingData.find(a => a.artikelNr === selectedArticleNr) || null;
  }, [dervingData, selectedArticleNr]);

  const chartData = useMemo(() => {
    if (!selectedArticle) return [];
    return Object.entries(selectedArticle.weeks)
      .map(([week, data]) => ({
        week: `W${week}`,
        euro: data.euro,
        pct: data.pct,
        stuks: data.stuks
      }))
      .sort((a, b) => parseInt(a.week.slice(1)) - parseInt(b.week.slice(1)));
  }, [selectedArticle]);

  const fmtCell = (val: number | undefined) => {
    if (val === undefined || val === 0) return '-';
    if (mode === 'euro') return val.toFixed(2);
    if (mode === 'pct') return `${val.toFixed(1)}%`;
    return Math.round(val).toString();
  };

  const chartConfig = {
    euro: { label: "Derving (€)", color: "hsl(var(--destructive))" },
    pct: { label: "Derving (%)", color: "hsl(var(--primary))" },
    stuks: { label: "Derving (st)", color: "hsl(var(--destructive))" }
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      {isLoading && <LoadingScreen message="Dervingsdata wordt geanalyseerd..." />}
      
      <header className="border-b bg-card">
        <LogoBanner />
        <div className="container mx-auto px-4 py-2 flex items-center justify-between">
          <NavBar />
          <AppMenu />
        </div>
      </header>

      <main className="max-w-[100vw] overflow-x-hidden p-4 space-y-4">
        {selectedArticle && (
          <DervingHistoryGrid 
            article={selectedArticle} 
            weeksInYear={weeksInYear} 
            year={year} 
            mode={mode}
            onClose={() => setSelectedArticleNr(null)} 
          />
        )}

        {selectedArticle && chartData.length > 0 && (
          <Card className="animate-in fade-in slide-in-from-bottom-2 duration-500">
            <CardHeader className="py-3 px-4 flex flex-row items-center justify-between">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-destructive" />
                Trend: {selectedArticle.omschrijving}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ChartContainer config={chartConfig} className="h-[300px] w-full">
                <ComposedChart data={chartData} margin={{ top: 20, right: 30, left: 10, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.5} />
                  <XAxis dataKey="week" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                  <YAxis yAxisId="left" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                  <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} tickFormatter={(v) => `${v}%`} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Bar yAxisId="left" dataKey={mode === 'pct' ? 'stuks' : mode} fill="hsl(var(--destructive))" radius={[4, 4, 0, 0]} opacity={0.7} />
                  <Line yAxisId="right" type="monotone" dataKey="pct" stroke="hsl(var(--primary))" strokeWidth={2} dot={{ r: 3 }} />
                </ComposedChart>
              </ChartContainer>
            </CardContent>
          </Card>
        )}

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-destructive" />
            <h1 className="text-lg font-semibold">Derving Jaaroverzicht</h1>
          </div>
          
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex bg-muted p-1 rounded-md">
              <Button 
                variant={mode === 'euro' ? 'secondary' : 'ghost'} 
                size="sm" 
                className="h-8 px-3 text-xs gap-1.5" 
                onClick={() => setMode('euro')}
              >
                <Euro className="h-3.5 w-3.5" /> €
              </Button>
              <Button 
                variant={mode === 'pct' ? 'secondary' : 'ghost'} 
                size="sm" 
                className="h-8 px-3 text-xs gap-1.5" 
                onClick={() => setMode('pct')}
              >
                <Percent className="h-3.5 w-3.5" /> %
              </Button>
              <Button 
                variant={mode === 'stuks' ? 'secondary' : 'ghost'} 
                size="sm" 
                className="h-8 px-3 text-xs gap-1.5" 
                onClick={() => setMode('stuks')}
              >
                <Package className="h-3.5 w-3.5" /> Stuks
              </Button>
            </div>

            <div className="relative w-full md:w-64">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Zoek artikel..."
                className="pl-9 h-9 text-xs"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <Select value={String(year)} onValueChange={v => setYear(Number(v))}>
              <SelectTrigger className="w-28 h-9 text-xs">
                <Calendar className="h-3.5 w-3.5 mr-2" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[year - 1, year, year + 1].map(y => (
                  <SelectItem key={y} value={String(y)}>{y}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <Card>
          <CardContent className="p-0">
            <div className="overflow-auto max-h-[75vh] border rounded-md">
              <table className="w-full text-[10px] border-separate border-spacing-0">
                <thead>
                  <tr className="bg-muted">
                    <th className="sticky top-0 left-0 z-50 bg-muted border-b border-r px-2 py-2 text-left font-bold w-[60px]">Nr.</th>
                    <th className="sticky top-0 left-[60px] z-50 bg-muted border-b border-r px-2 py-2 text-left font-bold min-w-[180px]">Product</th>
                    <th className="sticky top-0 left-[240px] z-50 bg-muted border-b border-r px-2 py-2 text-center font-bold min-w-[65px]">
                      {mode === 'pct' ? 'Gem.' : 'Totaal'}
                    </th>
                    {Array.from({ length: weeksInYear }, (_, i) => (
                      <th key={i + 1} className="sticky top-0 z-40 bg-muted border-b border-r px-1 py-2 text-center font-bold min-w-[45px] tabular-nums">W{i + 1}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filteredArticles.map((art) => {
                    const weekValues = Object.values(art.weeks).map(w => mode === 'euro' ? w.euro : (mode === 'pct' ? w.pct : w.stuks)).filter(v => v > 0);
                    let displayTotal = 0;
                    if (mode === 'pct') {
                      displayTotal = weekValues.length > 0 ? weekValues.reduce((a, b) => a + b, 0) / weekValues.length : 0;
                    } else {
                      displayTotal = weekValues.reduce((a, b) => a + b, 0);
                    }

                    return (
                      <tr 
                        key={art.artikelNr} 
                        className={cn(
                          "hover:bg-muted/30 cursor-pointer transition-colors",
                          selectedArticleNr === art.artikelNr && "bg-destructive/5 ring-1 ring-destructive/20 ring-inset"
                        )}
                        onClick={() => setSelectedArticleNr(art.artikelNr === selectedArticleNr ? null : art.artikelNr)}
                      >
                        <td className="sticky left-0 z-30 bg-card border-b border-r px-2 py-2 font-mono text-[9px] text-muted-foreground">{art.artikelNr}</td>
                        <td className="sticky left-[60px] z-30 bg-card border-b border-r px-2 py-2 font-medium min-w-[180px] text-[11px]">
                          {art.omschrijving} <span className="text-[9px] text-muted-foreground ml-1">{art.inhoud}</span>
                        </td>
                        <td className="sticky left-[240px] z-30 bg-card border-b border-r px-2 py-2 font-bold text-center min-w-[65px] tabular-nums">
                          {fmtCell(displayTotal)}
                        </td>
                        {Array.from({ length: weeksInYear }, (_, i) => {
                          const w = i + 1;
                          const data = art.weeks[w];
                          const val = data ? (mode === 'euro' ? data.euro : (mode === 'pct' ? data.pct : data.stuks)) : 0;
                          return (
                            <td key={w} className={cn(
                              "text-center px-1 py-2 border-b border-r tabular-nums min-w-[45px]",
                              val > 0 ? "font-semibold text-foreground" : "text-muted-foreground/20"
                            )}>
                              {fmtCell(data ? val : undefined)}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}