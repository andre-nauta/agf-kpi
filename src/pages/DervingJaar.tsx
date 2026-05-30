"use client";

import { useState, useMemo, useEffect } from 'react';
import { NavBar } from '@/components/NavBar';
import { LogoBanner } from '@/components/LogoBanner';
import { AppMenu } from '@/components/AppMenu';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { getWeeksInYear } from '@/lib/kpi-types';
import { getDervingWeek, enrichDervingArticles } from '@/lib/derving-storage';
import { getArticleWeekData } from '@/lib/article-storage';
import { Search, AlertTriangle, Calendar, BarChart3, Euro, Percent, Package, ArrowUpDown, ArrowUp, ArrowDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { DervingHistoryGrid } from '@/components/DervingHistoryGrid';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid } from 'recharts';
import { LoadingScreen } from '@/components/LoadingScreen';
import { ArticleFilterBar } from '@/components/ArticleFilterBar';
import { useArticleMetaFile, matchesArticleFilter } from '@/lib/use-article-meta';

type SortField = 'artikelNr' | 'omschrijving' | 'displayTotal' | `week_${number}`;
type SortDir = 'asc' | 'desc';

interface AggregatedDerving {
  artikelNr: string;
  omschrijving: string;
  inhoud: string;
  isWeighed: boolean;
  displayTotal: number;
  weeks: Record<number, { stuks: number, euro: number, pct: number, salesQty: number }>;
}

export default function DervingJaar() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [searchTerm, setSearchTerm] = useState('');
  const [mode, setMode] = useState<'euro' | 'pct' | 'stuks'>('euro');
  const [showSales, setShowSales] = useState<boolean>(false);
  const [selectedArticleNr, setSelectedArticleNr] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [articleData, setArticleData] = useState<AggregatedDerving[]>([]);
  const [sortField, setSortField] = useState<SortField>('displayTotal');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [bgFilter, setBgFilter] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const metaFile = useArticleMetaFile();

  const weeksInYear = useMemo(() => getWeeksInYear(year), [year]);
  
  useEffect(() => {
    setIsLoading(true);
    const timer = setTimeout(() => {
      const map = new Map<string, AggregatedDerving>();
      const dervingArticleNrs = new Set<string>();

      // Stap 1: Verzamel alle artikelen die dit jaar minstens één keer derving hebben gehad
      for (let w = 1; w <= weeksInYear; w++) {
        const dervData = getDervingWeek(year, w);
        if (dervData) {
          dervData.articles.forEach(art => {
            dervingArticleNrs.add(art.artikelNr);
          });
        }
      }

      // Stap 2: Verzamel dervings- én verkoopgegevens voor alle weken voor deze geselecteerde artikelen
      for (let w = 1; w <= weeksInYear; w++) {
        const dervData = getDervingWeek(year, w);
        const salesData = getArticleWeekData(year, w);

        // Bouw een verkoop-map voor snelle lookup deze week
        const salesMap = new Map<string, { totaalAantal: number, isWeighed: boolean, omschrijving: string, inhoud: string }>();
        if (salesData) {
          salesData.articles.forEach(sa => {
            salesMap.set(sa.artikelNr, { 
              totaalAantal: sa.totaalAantal, 
              isWeighed: sa.isWeighed,
              omschrijving: sa.omschrijving,
              inhoud: sa.inhoud
            });
          });
        }

        // Bouw een verrijkte derving-map voor snelle lookup deze week
        const dervMap = new Map<string, any>();
        if (dervData) {
          const enriched = enrichDervingArticles(year, w, dervData.articles);
          enriched.forEach(art => {
            dervMap.set(art.artikelNr, art);
          });
        }

        // Vul voor elk dervingsartikel de data in voor deze week
        dervingArticleNrs.forEach(artNr => {
          if (!map.has(artNr)) {
            map.set(artNr, {
              artikelNr: artNr,
              omschrijving: '',
              inhoud: '',
              isWeighed: false,
              displayTotal: 0,
              weeks: {}
            });
          }

          const entry = map.get(artNr)!;
          const dervArt = dervMap.get(artNr);
          const salesInfo = salesMap.get(artNr);

          // Update omschrijving, inhoud en isWeighed indien beschikbaar
          if (dervArt) {
            if (!entry.omschrijving && dervArt.omschrijving) entry.omschrijving = dervArt.omschrijving;
            if (!entry.inhoud && dervArt.inhoud) entry.inhoud = dervArt.inhoud;
          }
          if (salesInfo) {
            if (!entry.omschrijving && salesInfo.omschrijving) entry.omschrijving = salesInfo.omschrijving;
            if (!entry.inhoud && salesInfo.inhoud) entry.inhoud = salesInfo.inhoud;
            entry.isWeighed = salesInfo.isWeighed;
          } else if (dervArt && !entry.isWeighed) {
            entry.isWeighed = /gr|kg/i.test(dervArt.inhoud || '');
          }

          // Sla wekelijkse gegevens op
          entry.weeks[w] = {
            stuks: dervArt ? dervArt.dervingStuks : 0,
            euro: dervArt ? dervArt.totaalDervingExclBtw : 0,
            pct: dervArt ? dervArt.dervingPercentage : 0,
            salesQty: salesInfo ? salesInfo.totaalAantal : 0
          };
        });
      }
      
      const result = Array.from(map.values());
      setArticleData(result);
      setIsLoading(false);
    }, 100);

    return () => clearTimeout(timer);
  }, [year, weeksInYear]);

  const processedData = useMemo(() => {
    let arr = articleData.map(art => {
      const weekValues = Object.values(art.weeks).map(w => 
        mode === 'euro' ? w.euro : (mode === 'pct' ? w.pct : w.stuks)
      ).filter(v => v > 0);
      
      let displayTotal = 0;
      if (mode === 'pct') {
        displayTotal = weekValues.length > 0 ? weekValues.reduce((a, b) => a + b, 0) / weekValues.length : 0;
      } else {
        displayTotal = weekValues.reduce((a, b) => a + b, 0);
      }
      
      const salesValues = Object.values(art.weeks).map(w => w.salesQty).filter(v => v > 0);
      const totalSalesQty = salesValues.reduce((a, b) => a + b, 0);

      const ov = metaFile.meta[art.artikelNr]?.naamOverride;
      return { ...art, omschrijving: ov || art.omschrijving, displayTotal, totalSalesQty };
    });

    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      arr = arr.filter(a => 
        a.omschrijving.toLowerCase().includes(term) || 
        a.artikelNr.toLowerCase().includes(term)
      );
    }

    if (bgFilter || tagFilter) {
      arr = arr.filter(a => matchesArticleFilter(a.artikelNr, metaFile.meta, bgFilter, tagFilter));
    }

    arr.sort((a, b) => {
      let va: any;
      let vb: any;
      if (sortField.startsWith('week_')) {
        const wNum = parseInt(sortField.split('_')[1]);
        const wa = a.weeks[wNum];
        const wb = b.weeks[wNum];
        va = wa ? (mode === 'euro' ? wa.euro : (mode === 'pct' ? wa.pct : wa.stuks)) : 0;
        vb = wb ? (mode === 'euro' ? wb.euro : (mode === 'pct' ? wb.pct : wb.stuks)) : 0;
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

    return arr;
  }, [articleData, searchTerm, mode, sortField, sortDir, bgFilter, tagFilter, metaFile]);

  const selectedArticle = useMemo(() => {
    return articleData.find(a => a.artikelNr === selectedArticleNr) || null;
  }, [articleData, selectedArticleNr]);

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

  const toggleSort = (field: SortField) => {
    if (sortField === field) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else {
      setSortField(field);
      setSortDir(field === 'omschrijving' || field === 'artikelNr' ? 'asc' : 'desc');
    }
  };

  const SortIcon = ({ field }: { field: SortField }) => {
    if (sortField !== field) return <ArrowUpDown className="h-2.5 w-2.5 opacity-30" />;
    return sortDir === 'asc' ? <ArrowUp className="h-2.5 w-2.5" /> : <ArrowDown className="h-2.5 w-2.5" />;
  };

  const fmtCell = (val: number | undefined) => {
    if (val === undefined || val === 0) return '-';
    if (mode === 'euro') return val.toFixed(2);
    if (mode === 'pct') return `${val.toFixed(2)}%`;
    return Math.round(val).toString();
  };

  const fmtSales = (val: number | undefined, isWeighed: boolean) => {
    if (val === undefined || val === 0) return '-';
    return isWeighed ? val.toFixed(1).replace('.', ',') : Math.round(val).toString();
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

      <main className="max-w-[100vw] overflow-x-hidden p-3 space-y-3">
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
            <CardHeader className="py-2 px-3 flex flex-row items-center justify-between">
              <CardTitle className="text-xs font-semibold flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-destructive" />
                Trend: {selectedArticle.omschrijving}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-3">
              <ChartContainer config={chartConfig} className="h-[250px] w-full">
                <ComposedChart data={chartData} margin={{ top: 10, right: 30, left: 10, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.5} />
                  <XAxis dataKey="week" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                  <YAxis yAxisId="left" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                  <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} tickFormatter={(v) => `${v}%`} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Bar yAxisId="left" dataKey={mode === 'pct' ? 'stuks' : mode} fill="hsl(var(--destructive))" radius={[3, 3, 0, 0]} opacity={0.7} />
                  <Line yAxisId="right" type="monotone" dataKey="pct" stroke="hsl(var(--primary))" strokeWidth={1.5} dot={{ r: 2 }} />
                </ComposedChart>
              </ChartContainer>
            </CardContent>
          </Card>
        )}

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <AlertTriangle className="h-4 w-4 text-destructive" />
            <h1 className="text-sm font-semibold">Derving Jaaroverzicht</h1>
            {showSales && (
              <span className="text-[9px] text-primary font-bold bg-primary/10 px-2 py-0.5 rounded animate-in fade-in duration-300">
                Blauwe getallen tonen wekelijkse verkoopafzet (st of kg)
              </span>
            )}
          </div>
          
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex bg-muted p-0.5 rounded-md">
              <Button 
                variant={mode === 'euro' ? 'secondary' : 'ghost'} 
                size="sm" 
                className="h-7 px-2.5 text-[10px] gap-1" 
                onClick={() => setMode('euro')}
              >
                <Euro className="h-3 w-3" /> €
              </Button>
              <Button 
                variant={mode === 'pct' ? 'secondary' : 'ghost'} 
                size="sm" 
                className="h-7 px-2.5 text-[10px] gap-1" 
                onClick={() => setMode('pct')}
              >
                <Percent className="h-3 w-3" /> %
              </Button>
              <Button 
                variant={mode === 'stuks' ? 'secondary' : 'ghost'} 
                size="sm" 
                className="h-7 px-2.5 text-[10px] gap-1" 
                onClick={() => setMode('stuks')}
              >
                <Package className="h-3 w-3" /> Stuks
              </Button>
            </div>

            <div className="flex items-center space-x-2 bg-card px-2.5 h-7 rounded-md border text-[10px] font-semibold">
              <Checkbox 
                id="showSales" 
                checked={showSales} 
                onCheckedChange={(checked) => setShowSales(!!checked)} 
              />
              <Label htmlFor="showSales" className="text-[10px] font-semibold cursor-pointer select-none text-muted-foreground hover:text-foreground transition-colors">
                Toon verkoopafzet
              </Label>
            </div>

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
                {[year - 1, year, year + 1].map(y => (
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
                      className="sticky top-0 left-[220px] z-50 bg-card border-b border-r px-1.5 py-1 text-center font-bold min-w-[55px] cursor-pointer hover:bg-muted/80 transition-colors"
                      onClick={() => toggleSort('displayTotal')}
                    >
                      <span className="flex flex-col items-center leading-none">
                        <span>{mode === 'pct' ? 'Gem.' : 'Totaal'}</span>
                        <SortIcon field="displayTotal" />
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
                  {processedData.map((art) => (
                    <tr 
                      key={art.artikelNr} 
                      className={cn(
                        "hover:bg-muted/30 cursor-pointer transition-colors border-b",
                        selectedArticleNr === art.artikelNr && "bg-destructive/5 ring-1 ring-destructive/20 ring-inset"
                      )}
                      onClick={() => setSelectedArticleNr(art.artikelNr === selectedArticleNr ? null : art.artikelNr)}
                    >
                      <td className="sticky left-0 z-30 bg-card border-b border-r px-1.5 py-1 font-mono text-[9px] text-muted-foreground whitespace-nowrap">
                        {art.artikelNr}
                      </td>
                      <td className="sticky left-[60px] z-30 bg-card border-b border-r px-1.5 py-1 font-medium min-w-[160px] leading-tight">
                        <div className="flex flex-col">
                          <span>{art.omschrijving}</span>
                          <span className="text-[8px] text-muted-foreground font-normal">{art.inhoud}</span>
                        </div>
                      </td>
                      <td className="sticky left-[220px] z-30 bg-card border-b border-r px-1 py-1 font-bold text-center min-w-[55px] tabular-nums">
                        <div className="leading-tight">{fmtCell(art.displayTotal)}</div>
                        {showSales && (
                          <div className="text-[8px] text-primary/80 font-normal leading-tight mt-0.5">
                            {fmtSales(art.totalSalesQty, art.isWeighed)}
                          </div>
                        )}
                      </td>
                      {Array.from({ length: weeksInYear }, (_, i) => {
                        const w = i + 1;
                        const data = art.weeks[w];
                        const val = data ? (mode === 'euro' ? data.euro : (mode === 'pct' ? data.pct : data.stuks)) : 0;
                        const salesVal = data?.salesQty ?? 0;
                        return (
                          <td key={w} className={cn(
                            "text-center px-0.5 py-1 border-b border-r tabular-nums min-w-[42px]",
                            val > 0 ? "font-semibold text-foreground" : "text-muted-foreground/20 font-normal"
                          )}>
                            <div className="leading-tight">{fmtCell(data ? val : undefined)}</div>
                            {showSales && (
                              <div className="text-[8px] text-primary/80 font-normal leading-tight mt-0.5">
                                {fmtSales(data ? salesVal : undefined, art.isWeighed)}
                              </div>
                            )}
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