"use client";

import { useState, useMemo, useEffect } from 'react';
import { NavBar } from '@/components/NavBar';
import { LogoBanner } from '@/components/LogoBanner';
import { AppMenu } from '@/components/AppMenu';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { getWeeksInYear } from '@/lib/kpi-types';
import { getArticleWeekData } from '@/lib/article-storage';
import { Search, Package, Calendar, BarChart3, TrendingUp } from 'lucide-react';
import { cn } from '@/lib/utils';
import { WeeklyHistoryGrid } from '@/components/WeeklyHistoryGrid';
import { ChartContainer, ChartTooltip, ChartTooltipContent, ChartLegend, ChartLegendContent } from '@/components/ui/chart';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Line, ComposedChart, LabelList, Legend } from 'recharts';
import { LoadingScreen } from '@/components/LoadingScreen';

interface AggregatedArticle {
  artikelNr: string;
  omschrijving: string;
  inhoud: string;
  isWeighed: boolean;
  basePrice: number;
  weeks: Record<number, { aantal: number, avgPrice: number }>;
}

export default function ArtikelenJaar() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedArticleNr, setSelectedArticleNr] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [articleData, setArticleData] = useState<AggregatedArticle[]>([]);

  const weeksInYear = useMemo(() => getWeeksInYear(year), [year]);
  
  useEffect(() => {
    setIsLoading(true);
    const timer = setTimeout(() => {
      const map = new Map<string, AggregatedArticle>();

      for (let w = 1; w <= weeksInYear; w++) {
        const data = getArticleWeekData(year, w);
        if (!data) continue;

        for (const art of data.articles) {
          if (!map.has(art.artikelNr)) {
            map.set(art.artikelNr, {
              artikelNr: art.artikelNr,
              omschrijving: art.omschrijving,
              inhoud: art.inhoud,
              isWeighed: art.isWeighed,
              basePrice: art.prijs,
              weeks: {}
            });
          }
          
          const entry = map.get(art.artikelNr)!;
          entry.weeks[w] = {
            aantal: art.totaalAantal,
            avgPrice: art.totaalAantal > 0 ? art.totaalOmzet / art.totaalAantal : 0
          };
          if (art.prijs > 0) entry.basePrice = art.prijs;
        }
      }
      
      const sorted = Array.from(map.values()).sort((a, b) => a.omschrijving.localeCompare(b.omschrijving));
      setArticleData(sorted);
      setIsLoading(false);
    }, 100);

    return () => clearTimeout(timer);
  }, [year, weeksInYear]);

  const filteredArticles = useMemo(() => {
    if (!searchTerm) return articleData;
    const term = searchTerm.toLowerCase();
    return articleData.filter(a => 
      a.omschrijving.toLowerCase().includes(term) || 
      a.artikelNr.toLowerCase().includes(term)
    );
  }, [articleData, searchTerm]);

  const selectedArticle = useMemo(() => {
    return articleData.find(a => a.artikelNr === selectedArticleNr) || null;
  }, [articleData, selectedArticleNr]);

  const chartData = useMemo(() => {
    if (!selectedArticle) return [];
    return Object.entries(selectedArticle.weeks)
      .map(([week, data]) => ({
        week: `W${week}`,
        aantal: data.aantal,
        avgPrice: data.avgPrice > 0 ? parseFloat(data.avgPrice.toFixed(2)) : null,
      }))
      .sort((a, b) => parseInt(a.week.slice(1)) - parseInt(b.week.slice(1)));
  }, [selectedArticle]);

  const fmtNum = (n: number | undefined, isWeighed: boolean) => {
    if (n === undefined || n === 0) return '-';
    return isWeighed ? n.toFixed(1) : Math.round(n).toString();
  };

  const chartConfig = {
    aantal: { label: selectedArticle?.isWeighed ? "Gewicht (kg)" : "Aantal (st)", color: "hsl(var(--primary))" },
    avgPrice: { label: "Gem. Prijs (€)", color: "hsl(var(--accent))" }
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

      <main className="max-w-[100vw] overflow-x-hidden p-4 space-y-4">
        {selectedArticle && (
          <WeeklyHistoryGrid 
            article={selectedArticle} 
            weeksInYear={weeksInYear} 
            year={year} 
            onClose={() => setSelectedArticleNr(null)} 
          />
        )}

        {selectedArticle && chartData.length > 0 && (
          <Card className="animate-in fade-in slide-in-from-bottom-2 duration-500">
            <CardHeader className="py-3 px-4 flex flex-row items-center justify-between">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-primary" />
                Trends: {selectedArticle.omschrijving}
              </CardTitle>
              <div className="flex items-center gap-4 text-[10px] text-muted-foreground">
                <div className="flex items-center gap-1">
                  <div className="w-2 h-2 bg-primary rounded-full"></div> Verkoop
                </div>
                <div className="flex items-center gap-1">
                  <div className="w-2 h-0.5 bg-accent"></div> Gem. Prijs
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <ChartContainer config={chartConfig} className="h-[350px] w-full">
                <ComposedChart data={chartData} margin={{ top: 20, right: 30, left: 10, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.5} />
                  <XAxis dataKey="week" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                  
                  {/* Linker Y-as: Volume */}
                  <YAxis 
                    yAxisId="left"
                    tick={{ fontSize: 10 }} 
                    tickLine={false} 
                    axisLine={false} 
                    tickFormatter={(v) => selectedArticle.isWeighed ? `${v}` : `${Math.round(v)}`}
                  />
                  
                  {/* Rechter Y-as: Prijs */}
                  <YAxis 
                    yAxisId="right"
                    orientation="right"
                    tick={{ fontSize: 10, fill: 'hsl(var(--accent))' }} 
                    tickLine={false} 
                    axisLine={false} 
                    tickFormatter={(v) => `€${v.toFixed(2)}`}
                  />

                  <ChartTooltip 
                    content={<ChartTooltipContent 
                      formatter={(value, name) => {
                        if (name === 'avgPrice') return `€${Number(value).toFixed(2)}`;
                        return fmtNum(Number(value), selectedArticle.isWeighed);
                      }} 
                    />} 
                  />
                  
                  <Bar yAxisId="left" dataKey="aantal" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} opacity={0.8}>
                    <LabelList 
                      dataKey="aantal" 
                      position="insideBottom" 
                      offset={10} 
                      style={{ fontSize: '9px', fontWeight: 'bold', fill: 'white' }}
                      formatter={(v) => fmtNum(Number(v), selectedArticle.isWeighed)}
                    />
                  </Bar>
                  
                  <Line 
                    yAxisId="right"
                    type="monotone" 
                    dataKey="avgPrice" 
                    stroke="hsl(var(--accent))" 
                    strokeWidth={2} 
                    dot={{ r: 3, fill: 'hsl(var(--accent))', strokeWidth: 0 }} 
                    activeDot={{ r: 5 }}
                    name="avgPrice"
                    connectNulls
                  />
                </ComposedChart>
              </ChartContainer>
            </CardContent>
          </Card>
        )}

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Package className="h-5 w-5 text-primary" />
            <h1 className="text-lg font-semibold">Artikelen Jaaroverzicht</h1>
          </div>
          
          <div className="flex items-center gap-3">
            <div className="relative w-full md:w-64">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Zoek artikel of nummer..."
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
                {[year - 2, year - 1, year, year + 1].map(y => (
                  <SelectItem key={y} value={String(y)}>{y}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <Card>
          <CardHeader className="py-3 px-4">
            <CardTitle className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Jaaroverzicht {year} · {filteredArticles.length} Artikelen
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-auto max-h-[75vh] border rounded-md">
              <table className="w-full text-[10px] border-separate border-spacing-0">
                <thead>
                  <tr className="bg-muted">
                    <th className="sticky top-0 left-0 z-50 bg-muted border-b border-r px-2 py-2 text-left font-bold w-[60px] min-w-[60px]">
                      Nr.
                    </th>
                    <th className="sticky top-0 left-[60px] z-50 bg-muted border-b border-r px-2 py-2 text-left font-bold min-w-[180px]">
                      Product
                    </th>
                    {Array.from({ length: weeksInYear }, (_, i) => (
                      <th key={i + 1} className="sticky top-0 z-40 bg-muted border-b border-r px-1 py-2 text-center font-bold min-w-[45px] tabular-nums">
                        W{i + 1}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filteredArticles.map((art) => (
                    <tr 
                      key={art.artikelNr} 
                      className={cn(
                        "hover:bg-muted/30 cursor-pointer transition-colors",
                        selectedArticleNr === art.artikelNr && "bg-primary/5 ring-1 ring-primary/30 ring-inset"
                      )}
                      onClick={() => setSelectedArticleNr(art.artikelNr === selectedArticleNr ? null : art.artikelNr)}
                    >
                      <td className="sticky left-0 z-30 bg-card border-b border-r px-2 py-2 font-mono text-[9px] text-muted-foreground whitespace-nowrap">
                        {art.artikelNr}
                      </td>
                      <td className="sticky left-[60px] z-30 bg-card border-b border-r px-2 py-2 font-medium min-w-[180px] text-[11px] leading-tight">
                        <div>
                          <span>{art.omschrijving}</span>
                          <span className="text-[9px] text-muted-foreground ml-1 font-normal">{art.inhoud}</span>
                        </div>
                      </td>
                      {Array.from({ length: weeksInYear }, (_, i) => {
                        const w = i + 1;
                        const val = art.weeks[w]?.aantal;
                        return (
                          <td key={w} className={cn(
                            "text-center px-1 py-2 border-b border-r tabular-nums min-w-[45px]",
                            val ? "font-semibold text-foreground" : "text-muted-foreground/30 font-normal"
                          )}>
                            {fmtNum(val, art.isWeighed)}
                          </td>
                        );
                      })}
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