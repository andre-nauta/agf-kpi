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
import { Search, Package, Calendar, BarChart3, ArrowUpDown, ArrowUp, ArrowDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { WeeklyHistoryGrid } from '@/components/WeeklyHistoryGrid';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Line, ComposedChart } from 'recharts';
import { LoadingScreen } from '@/components/LoadingScreen';
import { ArticleFilterBar } from '@/components/ArticleFilterBar';
import { useArticleMetaFile, matchesArticleFilter } from '@/lib/use-article-meta';

interface AggregatedArticle {
  artikelNr: string;
  omschrijving: string;
  inhoud: string;
  isWeighed: boolean;
  basePrice: number;
  weeks: Record<number, { aantal: number, avgPrice: number }>;
}

type SortField = 'artikelNr' | 'omschrijving' | 'totalYear' | 'activeWeeks' | 'avgWeek' | `week_${number}`;
type SortDir = 'asc' | 'desc';

export default function ArtikelenJaar() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedArticleNr, setSelectedArticleNr] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [articleData, setArticleData] = useState<AggregatedArticle[]>([]);
  const [sortField, setSortField] = useState<SortField>('omschrijving');
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [bgFilter, setBgFilter] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const metaFile = useArticleMetaFile();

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
      
      const result = Array.from(map.values());
      setArticleData(result);
      setIsLoading(false);
    }, 100);

    return () => clearTimeout(timer);
  }, [year, weeksInYear]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else {
      setSortField(field);
      // Standaard: tekst A-Z, getallen Hoog-Laag
      setSortDir(field === 'omschrijving' || field === 'artikelNr' ? 'asc' : 'desc');
    }
  };

  const SortIcon = ({ field }: { field: SortField }) => {
    if (sortField !== field) return <ArrowUpDown className="h-2.5 w-2.5 opacity-30" />;
    return sortDir === 'asc' ? <ArrowUp className="h-2.5 w-2.5" /> : <ArrowDown className="h-2.5 w-2.5" />;
  };

  const processedArticles = useMemo(() => {
    let result = articleData.map(art => {
      const weekEntries = Object.values(art.weeks).filter(w => w.aantal > 0);
      const totalYear = weekEntries.reduce((sum, w) => sum + w.aantal, 0);
      const activeWeeks = weekEntries.length;
      const avgWeek = activeWeeks > 0 ? totalYear / activeWeeks : 0;
      const ov = metaFile.meta[art.artikelNr]?.naamOverride;
      return { ...art, omschrijving: ov || art.omschrijving, totalYear, activeWeeks, avgWeek };
    });

    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      result = result.filter(a => 
        a.omschrijving.toLowerCase().includes(term) || 
        a.artikelNr.toLowerCase().includes(term)
      );
    }

    if (bgFilter || tagFilter) {
      result = result.filter(a => matchesArticleFilter(a.artikelNr, metaFile.meta, bgFilter, tagFilter));
    }

    result.sort((a, b) => {
      let va: any, vb: any;
      
      if (sortField.startsWith('week_')) {
        const wNum = parseInt(sortField.split('_')[1]);
        va = a.weeks[wNum]?.aantal ?? 0;
        vb = b.weeks[wNum]?.aantal ?? 0;
      } else {
        va = (a as any)[sortField];
        vb = (b as any)[sortField];
      }

      if (typeof va === 'string') {
        const cmp = va.localeCompare(vb);
        return sortDir === 'asc' ? cmp : -cmp;
      }
      return sortDir === 'asc' ? va - vb : vb - va;
    });

    return result;
  }, [articleData, searchTerm, sortField, sortDir, bgFilter, tagFilter, metaFile]);

  // Bereken totalen voor de footer (stuks en gewicht apart)
  const totals = useMemo(() => {
    const res = {
      totalYear: { st: 0, kg: 0 },
      avgWeek: { st: 0, kg: 0 },
      weeks: {} as Record<number, { st: 0, kg: 0 }>
    };

    processedArticles.forEach(art => {
      const type = art.isWeighed ? 'kg' : 'st';
      res.totalYear[type] += art.totalYear;
      res.avgWeek[type] += art.avgWeek;

      for (let w = 1; w <= weeksInYear; w++) {
        if (!res.weeks[w]) res.weeks[w] = { st: 0, kg: 0 };
        const val = art.weeks[w]?.aantal || 0;
        res.weeks[w][type] += val;
      }
    });

    return res;
  }, [processedArticles, weeksInYear]);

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

      <main className="max-w-[100vw] overflow-x-hidden p-3 space-y-3">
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
            <CardHeader className="py-2 px-3 flex flex-row items-center justify-between">
              <CardTitle className="text-xs font-semibold flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-primary" />
                Trends: {selectedArticle.omschrijving}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-3">
              <ChartContainer config={chartConfig} className="h-[250px] w-full">
                <ComposedChart data={chartData} margin={{ top: 10, right: 30, left: 10, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.5} />
                  <XAxis dataKey="week" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                  <YAxis yAxisId="left" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                  <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} tickFormatter={(v) => `€${v.toFixed(2)}`} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Bar yAxisId="left" dataKey="aantal" fill="hsl(var(--primary))" radius={[3, 3, 0, 0]} opacity={0.8} />
                  <Line yAxisId="right" type="monotone" dataKey="avgPrice" stroke="hsl(var(--accent))" strokeWidth={2} dot={{ r: 3 }} connectNulls />
                </ComposedChart>
              </ChartContainer>
            </CardContent>
          </Card>
        )}

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Package className="h-4 w-4 text-primary" />
            <h1 className="text-sm font-semibold">Artikelen Jaaroverzicht</h1>
          </div>
          
          <div className="flex items-center gap-2">
            <div className="relative w-full md:w-56">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="Zoek artikel..."
                className="pl-8 h-7 text-[10px]"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <Select value={String(year)} onValueChange={v => setYear(Number(v))}>
              <SelectTrigger className="w-24 h-7 text-[10px]">
                <Calendar className="h-3 w-3 mr-1.5" />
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
        <ArticleFilterBar
          bestelgroep={bgFilter}
          tag={tagFilter}
          onChange={c => {
            if (c.bestelgroep !== undefined) setBgFilter(c.bestelgroep);
            if (c.tag !== undefined) setTagFilter(c.tag);
          }} />

        <Card>
          <CardContent className="p-0">
            <div className="overflow-auto max-h-[78vh] border rounded-md">
              <table className="w-full text-[10px] border-separate border-spacing-0">
                <thead>
                  <tr className="bg-muted/50">
                    <th 
                      className="sticky top-0 left-0 z-50 bg-card border-b border-r px-1.5 py-1 text-left font-semibold w-[60px] cursor-pointer hover:bg-muted/80 transition-colors"
                      onClick={() => toggleSort('artikelNr')}
                    >
                      <span className="flex items-center gap-0.5">Nr. <SortIcon field="artikelNr" /></span>
                    </th>
                    <th 
                      className="sticky top-0 left-[60px] z-50 bg-card border-b border-r px-1.5 py-1 text-left font-semibold min-w-[160px] cursor-pointer hover:bg-muted/80 transition-colors"
                      onClick={() => toggleSort('omschrijving')}
                    >
                      <span className="flex items-center gap-0.5">Product <SortIcon field="omschrijving" /></span>
                    </th>
                    <th 
                      className="sticky top-0 left-[220px] z-50 bg-card border-b border-r px-1 py-1 text-center font-bold min-w-[50px] cursor-pointer hover:bg-muted/80 transition-colors"
                      onClick={() => toggleSort('totalYear')}
                    >
                      <span className="flex flex-col items-center leading-none">
                        <span>Totaal</span>
                        <SortIcon field="totalYear" />
                      </span>
                    </th>
                    <th 
                      className="sticky top-0 left-[270px] z-50 bg-card border-b border-r px-1 py-1 text-center font-semibold min-w-[35px] cursor-pointer hover:bg-muted/80 transition-colors"
                      onClick={() => toggleSort('activeWeeks')}
                    >
                      <span className="flex flex-col items-center leading-none">
                        <span>Wkn</span>
                        <SortIcon field="activeWeeks" />
                      </span>
                    </th>
                    <th 
                      className="sticky top-0 left-[305px] z-50 bg-card border-b border-r px-1 py-1 text-center font-semibold min-w-[45px] cursor-pointer hover:bg-muted/80 transition-colors"
                      onClick={() => toggleSort('avgWeek')}
                    >
                      <span className="flex flex-col items-center leading-none">
                        <span>Gem.</span>
                        <SortIcon field="avgWeek" />
                      </span>
                    </th>
                    {Array.from({ length: weeksInYear }, (_, i) => {
                      const wNum = i + 1;
                      const fKey = `week_${wNum}` as SortField;
                      return (
                        <th 
                          key={wNum} 
                          className="sticky top-0 z-40 bg-card border-b border-r px-0.5 py-1 text-center font-semibold min-w-[42px] cursor-pointer hover:bg-muted/80 transition-colors tabular-nums"
                          onClick={() => toggleSort(fKey)}
                        >
                          <span className="flex flex-col items-center leading-none">
                            <span>W{wNum}</span>
                            <SortIcon field={fKey} />
                          </span>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {processedArticles.map((art) => (
                    <tr 
                      key={art.artikelNr} 
                      className={cn(
                        "hover:bg-muted/30 cursor-pointer transition-colors border-b",
                        selectedArticleNr === art.artikelNr && "bg-primary/5 ring-1 ring-primary/20 ring-inset"
                      )}
                      onClick={() => setSelectedArticleNr(art.artikelNr === selectedArticleNr ? null : art.artikelNr)}
                    >
                      <td className="sticky left-0 z-30 bg-card border-b border-r px-1.5 py-0.5 font-normal text-muted-foreground whitespace-nowrap">
                        {art.artikelNr}
                      </td>
                      <td className="sticky left-[60px] z-30 bg-card border-b border-r px-1.5 py-0.5 font-medium min-w-[160px] leading-tight">
                        <div className="flex flex-col">
                          <span>{art.omschrijving}</span>
                          <span className="text-[8px] text-muted-foreground font-normal">{art.inhoud}</span>
                        </div>
                      </td>
                      <td className="sticky left-[220px] z-30 bg-card border-b border-r px-1 py-0.5 font-bold text-center tabular-nums">
                        {fmtNum(art.totalYear, art.isWeighed)}
                      </td>
                      <td className="sticky left-[270px] z-30 bg-card border-b border-r px-1 py-0.5 text-center tabular-nums text-muted-foreground">
                        {art.activeWeeks > 0 ? art.activeWeeks : '-'}
                      </td>
                      <td className="sticky left-[305px] z-30 bg-card border-b border-r px-1 py-0.5 text-center tabular-nums font-medium text-primary">
                        {fmtNum(art.avgWeek, art.isWeighed)}
                      </td>
                      {Array.from({ length: weeksInYear }, (_, i) => {
                        const w = i + 1;
                        const data = art.weeks[w];
                        const val = data?.aantal;
                        const isPromo = art.basePrice > 0 && data?.avgPrice > 0 && (art.basePrice - data.avgPrice) > 0.20;
                        
                        return (
                          <td key={w} className={cn(
                            "text-center px-0.5 py-1 border-b border-r tabular-nums min-w-[42px]",
                            val > 0 ? "font-semibold text-foreground" : "text-muted-foreground/20 font-normal",
                            isPromo && "bg-destructive/15 text-destructive"
                          )}>
                            {fmtNum(val, art.isWeighed)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-muted/50 font-bold border-t-2 border-muted-foreground/20">
                    <td colSpan={2} className="sticky left-0 z-50 bg-muted/90 border-r px-1.5 py-1 text-left">
                      TOTAAL (st / kg)
                    </td>
                    <td className="sticky left-[220px] z-50 bg-muted/90 border-r px-1 py-1 text-center tabular-nums leading-tight">
                      <div>{Math.round(totals.totalYear.st)}</div>
                      <div className="text-primary">{totals.totalYear.kg.toFixed(1)}</div>
                    </td>
                    <td className="sticky left-[270px] z-50 bg-muted/90 border-r px-1 py-1 text-center text-muted-foreground">
                      —
                    </td>
                    <td className="sticky left-[305px] z-50 bg-muted/90 border-r px-1 py-1 text-center tabular-nums leading-tight">
                      <div>{Math.round(totals.avgWeek.st)}</div>
                      <div className="text-primary">{totals.avgWeek.kg.toFixed(1)}</div>
                    </td>
                    {Array.from({ length: weeksInYear }, (_, i) => {
                      const w = i + 1;
                      const val = totals.weeks[w];
                      return (
                        <td key={w} className="text-center px-0.5 py-1 border-r tabular-nums leading-tight">
                          <div className={val?.st > 0 ? "text-foreground" : "text-muted-foreground/20"}>
                            {val?.st > 0 ? Math.round(val.st) : '-'}
                          </div>
                          <div className={val?.kg > 0 ? "text-primary" : "text-muted-foreground/20"}>
                            {val?.kg > 0 ? val.kg.toFixed(1) : '-'}
                          </div>
                        </td>
                      );
                    })}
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