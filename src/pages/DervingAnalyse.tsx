"use client";

import { useState, useMemo, useEffect } from 'react';
import { NavBar } from '@/components/NavBar';
import { LogoBanner } from '@/components/LogoBanner';
import { AppMenu } from '@/components/AppMenu';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { 
  TrendingUp, TrendingDown, AlertTriangle, Info, ArrowRight, 
  Euro, Package, History, LayoutDashboard, CheckCircle2, 
  X, ShoppingCart, Weight, ArrowUpRight, ArrowDownRight, Minus,
  LineChart as LineChartIcon
} from 'lucide-react';
import { getAvailableDervingWeeks, getDervingWeek, enrichDervingArticles } from '@/lib/derving-storage';
import { getArticleWeekData, getAvailableArticleWeeks } from '@/lib/article-storage';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, AreaChart, Area, ComposedChart, Line } from 'recharts';
import { LoadingScreen } from '@/components/LoadingScreen';
import { ArticleFilterBar } from '@/components/ArticleFilterBar';
import { useArticleMetaFile, matchesArticleFilter } from '@/lib/use-article-meta';
import { cn } from '@/lib/utils';

type Range = 4 | 8 | 12;

interface ArticleTrend {
  artikelNr: string;
  omschrijving: string;
  inhoud: string;
  isWeighed: boolean;
  totalEuro: number;
  totalStuks: number;
  avgOmzetEuro: number;
  avgPerc: number;
  history: { 
    week: number, 
    euro: number, 
    salesEuro: number, 
    salesQty: number,
    perc: number 
  }[];
  slope: number; 
  trend: 'up' | 'down' | 'stable';
  priorEuro: number;
  priorSalesEuro: number;
  priorPerc: number;
  diffEuro: number;
  diffPct: number;
  diffPercPoints: number;
}

export default function DervingAnalyse() {
  const [range, setRange] = useState<Range>(8);
  const [bgFilter, setBgFilter] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [selectedArticleNr, setSelectedArticleNr] = useState<string | null>(null);
  const [compareSort, setCompareSort] = useState<'diffEuro' | 'diffPct' | 'currentEuro' | 'priorEuro'>('diffEuro');
  const [compareDir, setCompareDir] = useState<'desc' | 'asc'>('desc');
  const [analyzedData, setAnalyzedData] = useState<any>(null);
  const metaFile = useArticleMetaFile();

  const availableWeeks = useMemo(() => {
    const dw = getAvailableDervingWeeks();
    const aw = getAvailableArticleWeeks();
    // Dit is nu asynchroon in de storage maar getAvailableArticleWeeks geeft nog steeds de cache/index sync terug.
    const map = new Map<string, { year: number; week: number }>();
    [...dw].forEach(w => map.set(`${w.year}-${w.week}`, w));
    // Als getAvailableArticleWeeks een Promise geeft, moeten we dit in een useEffect doen.
    // Voor nu gaan we ervan uit dat dw en aw correct gevuld zijn of we vullen ze in useEffect.
    return Array.from(map.values())
      .sort((a, b) => b.year !== a.year ? b.year - a.year : b.week - a.week);
  }, []);

  useEffect(() => {
    const runAnalyse = async () => {
      setIsLoading(true);
      const dw = await getAvailableDervingWeeks();
      const aw = await getAvailableArticleWeeks();
      const map = new Map<string, { year: number; week: number }>();
      [...dw, ...aw].forEach(w => map.set(`${w.year}-${w.week}`, w));
      const sortedWeeks = Array.from(map.values())
        .sort((a, b) => b.year !== a.year ? b.year - a.year : b.week - a.week);

      if (sortedWeeks.length === 0) {
        setIsLoading(false);
        return;
      }

      const totalWeeksNeeded = range * 2;
      const weeksToAnalyze = sortedWeeks.slice(0, totalWeeksNeeded).reverse();

      const weekCache = [];
      for (const w of weeksToAnalyze) {
        const derv = await getDervingWeek(w.year, w.week);
        const sales = await getArticleWeekData(w.year, w.week);
        const enriched = derv ? await enrichDervingArticles(w.year, w.week, derv.articles) : [];
        weekCache.push({
          year: w.year,
          week: w.week,
          sales,
          dervMap: new Map(enriched.map(a => [a.artikelNr, a])),
          salesMap: new Map(sales?.articles.map(a => [a.artikelNr, a]) || []),
          enriched,
        });
      }

      const articleSet = new Set<string>();
      weekCache.forEach(wc => wc.dervMap.forEach((_, k) => articleSet.add(k)));

      const articleMap = new Map<string, ArticleTrend>();
      articleSet.forEach(artNr => {
        let metaSrc: any;
        for (const wc of weekCache) {
          const m = wc.dervMap.get(artNr);
          if (m) { metaSrc = m; break; }
        }
        articleMap.set(artNr, {
          artikelNr: artNr,
          omschrijving: metaFile.meta[artNr]?.naamOverride || metaSrc?.omschrijving || `Artikel ${artNr}`,
          inhoud: metaSrc?.inhoud || '',
          isWeighed: false,
          totalEuro: 0,
          totalStuks: 0,
          avgOmzetEuro: 0,
          avgPerc: 0,
          history: weekCache.map(w => ({ week: w.week, euro: 0, salesEuro: 0, salesQty: 0, perc: 0 })),
          slope: 0,
          trend: 'stable',
          priorEuro: 0,
          priorSalesEuro: 0,
          priorPerc: 0,
          diffEuro: 0,
          diffPct: 0,
          diffPercPoints: 0,
        });
      });

      weekCache.forEach((wc, index) => {
        const inCurrentRange = index >= weekCache.length - range;
        articleMap.forEach((entry, artNr) => {
          const derv = wc.dervMap.get(artNr);
          const sale = wc.salesMap.get(artNr);
          if (sale?.isWeighed) entry.isWeighed = true;

          const dervEuro = derv?.totaalDervingExclBtw || 0;
          const dervStuks = derv?.dervingStuks || 0;
          const salesEuro = sale?.totaalOmzet || 0;
          const salesQty = sale?.totaalAantal || 0;

          entry.history[index].euro = dervEuro;
          entry.history[index].salesEuro = salesEuro;
          entry.history[index].salesQty = salesQty;
          entry.history[index].perc = salesEuro > 0 ? (dervEuro / salesEuro) * 100 : 0;

          if (inCurrentRange) {
            entry.totalEuro += dervEuro;
            entry.totalStuks += dervStuks;
            entry.avgOmzetEuro += salesEuro;
          }
        });
      });

      const result = Array.from(articleMap.values())
        .filter(a => matchesArticleFilter(a.artikelNr, metaFile.meta, bgFilter, tagFilter))
        .map(a => {
          const totalSales = a.avgOmzetEuro;
          a.avgPerc = totalSales > 0 ? (a.totalEuro / totalSales) * 100 : (a.totalEuro > 0 ? 100 : 0);
          a.avgOmzetEuro = totalSales / range;

          const currentRangeData = a.history.slice(weekCache.length - range);
          const priorRangeData = a.history.slice(Math.max(0, weekCache.length - range * 2), weekCache.length - range);

          const currentAvg = currentRangeData.reduce((sum, h) => sum + h.euro, 0) / range;
          const priorAvg = priorRangeData.length > 0 ? priorRangeData.reduce((sum, h) => sum + h.euro, 0) / priorRangeData.length : currentAvg;

          a.slope = currentAvg - priorAvg;
          if (a.slope > 0.5) a.trend = 'up';
          else if (a.slope < -0.5) a.trend = 'down';
          else a.trend = 'stable';

          const priorEuroSum = priorRangeData.reduce((s, h) => s + h.euro, 0);
          const priorSalesSum = priorRangeData.reduce((s, h) => s + h.salesEuro, 0);
          a.priorEuro = priorEuroSum;
          a.priorSalesEuro = priorSalesSum;
          a.priorPerc = priorSalesSum > 0 ? (priorEuroSum / priorSalesSum) * 100 : 0;
          a.diffEuro = a.totalEuro - priorEuroSum;
          a.diffPct = priorEuroSum > 0 ? ((a.totalEuro - priorEuroSum) / priorEuroSum) * 100 : (a.totalEuro > 0 ? 100 : 0);
          a.diffPercPoints = a.avgPerc - a.priorPerc;

          return a;
        });

      setAnalyzedData({
        articles: result.sort((a, b) => b.totalEuro - a.totalEuro),
        totalWaste: result.reduce((sum, a) => sum + a.totalEuro, 0),
        risers: result.filter(a => a.trend === 'up').length,
        fallers: result.filter(a => a.trend === 'down').length,
        weeks: weeksToAnalyze
      });
      setIsLoading(false);
    };

    runAnalyse();
  }, [range, bgFilter, tagFilter, metaFile]);

  const selectedArticle = useMemo(() => {
    if (!selectedArticleNr || !analyzedData) return null;
    return analyzedData.articles.find(a => a.artikelNr === selectedArticleNr) || null;
  }, [selectedArticleNr, analyzedData]);

  const comparisonStats = useMemo(() => {
    if (!selectedArticle) return null;
    
    const hist = selectedArticle.history;
    const curr = hist.slice(hist.length - range);
    const prior = hist.slice(Math.max(0, hist.length - range * 2), hist.length - range);

    const calc = (slice: typeof curr) => ({
      dervEuro: slice.reduce((s, i) => s + i.euro, 0),
      salesEuro: slice.reduce((s, i) => s + i.salesEuro, 0),
      salesQty: slice.reduce((s, i) => s + i.salesQty, 0),
      perc: slice.reduce((s, i) => s + i.salesEuro, 0) > 0 
        ? (slice.reduce((s, i) => s + i.euro, 0) / slice.reduce((s, i) => s + i.salesEuro, 0)) * 100 
        : 0
    });

    return { current: calc(curr), previous: calc(prior) };
  }, [selectedArticle, range, analyzedData]);

  if (isLoading) return <LoadingScreen message="Trends worden geanalyseerd..." />;
  if (!analyzedData) return <div className="p-8 text-center">Geen gegevens gevonden.</div>;

  const topOffenders = analyzedData.articles.slice(0, 10);
  const urgentArticles = analyzedData.articles.filter(a => a.trend === 'up' && a.totalEuro > range * 5).slice(0, 5);
  const improvingArticles = analyzedData.articles.filter(a => a.trend === 'down' && a.totalEuro > range * 2).slice(0, 5);

  const comparisonRows = analyzedData.articles.filter(a => a.totalEuro > 0 || a.priorEuro > 0)
    .sort((a, b) => {
      let va = 0, vb = 0;
      if (compareSort === 'diffEuro') { va = a.diffEuro; vb = b.diffEuro; }
      else if (compareSort === 'diffPct') { va = a.diffPct; vb = b.diffPct; }
      else if (compareSort === 'currentEuro') { va = a.totalEuro; vb = b.totalEuro; }
      else { va = a.priorEuro; vb = b.priorEuro; }
      return compareDir === 'desc' ? vb - va : va - vb;
    });

  const toggleCompareSort = (f: typeof compareSort) => {
    if (compareSort === f) setCompareDir(d => d === 'desc' ? 'asc' : 'desc');
    else { setCompareSort(f); setCompareDir('desc'); }
  };

  const SortIndicator = ({ f }: { f: typeof compareSort }) => {
    if (compareSort !== f) return <span className="opacity-30 ml-0.5">↕</span>;
    return <span className="ml-0.5">{compareDir === 'desc' ? '↓' : '↑'}</span>;
  };

  const formatEuro = (v: number) => `€${v.toLocaleString('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const formatCompactEuro = (v: number) => `€${Math.round(v).toLocaleString('nl-NL')}`;

  const DiffBadge = ({ curr, prev, invert = false }: { curr: number, prev: number, invert?: boolean }) => {
    if (prev === 0) return <Badge variant="outline" className="text-[10px]">Nieuw</Badge>;
    const diff = curr - prev;
    const pct = (diff / prev) * 100;
    const isBetter = invert ? diff > 0 : diff < 0;
    const Icon = diff > 0 ? ArrowUpRight : diff < 0 ? ArrowDownRight : Minus;
    
    return (
      <div className={cn(
        "flex items-center gap-0.5 font-bold text-[10px]",
        diff === 0 ? "text-muted-foreground" : isBetter ? "text-emerald-600" : "text-destructive"
      )}>
        <Icon className="h-3 w-3" />
        {Math.abs(pct).toFixed(0)}%
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <LogoBanner />
        <div className="container mx-auto px-4 py-2 flex items-center justify-between">
          <NavBar />
          <AppMenu />
        </div>
      </header>

      <main className="max-w-[1400px] mx-auto p-4 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2"><History className="h-6 w-6 text-primary" />Derving Trend Analyse</h1>
            <p className="text-muted-foreground text-sm">Structurele analyse over de afgelopen {range} weken.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex bg-muted p-1 rounded-lg">
              {[4, 8, 12].map((r) => (
                <Button key={r} variant={range === r ? "default" : "ghost"} size="sm" className="h-8 text-xs px-4" onClick={() => { setRange(r as Range); setSelectedArticleNr(null); }}>{r} wkn</Button>
              ))}
            </div>
            <ArticleFilterBar bestelgroep={bgFilter} tag={tagFilter} onChange={c => { if (c.bestelgroep !== undefined) setBgFilter(c.bestelgroep); if (c.tag !== undefined) setTagFilter(c.tag); }} />
          </div>
        </div>

        {selectedArticle && comparisonStats && (
          <Card className="border-primary shadow-lg animate-in fade-in slide-in-from-top-4 duration-500 overflow-hidden">
            <CardHeader className="bg-primary/5 pb-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-primary text-white rounded-lg"><Package className="h-5 w-5" /></div>
                  <div>
                    <CardTitle className="text-lg font-bold">{selectedArticle.omschrijving}</CardTitle>
                    <CardDescription className="text-xs">Artikel: {selectedArticle.artikelNr} • {selectedArticle.inhoud} • Analyse laatste {range} weken vs {range} weken daarvoor</CardDescription>
                  </div>
                </div>
                <Button variant="ghost" size="icon" onClick={() => setSelectedArticleNr(null)}><X className="h-5 w-5" /></Button>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <div className="grid grid-cols-1 lg:grid-cols-3">
                <div className="p-6 border-r space-y-6">
                  <div className="space-y-4">
                    <h4 className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground flex items-center gap-2"><ShoppingCart className="h-3 w-3" /> Verkoop Prestaties</h4>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <p className="text-[10px] text-muted-foreground">Omzet (totaal)</p>
                        <div className="flex items-baseline gap-2"><span className="text-lg font-bold">{formatCompactEuro(comparisonStats.current.salesEuro)}</span><DiffBadge curr={comparisonStats.current.salesEuro} prev={comparisonStats.previous.salesEuro} invert /></div>
                      </div>
                      <div className="space-y-1">
                        <p className="text-[10px] text-muted-foreground">Volume ({selectedArticle.isWeighed ? 'kg' : 'st'})</p>
                        <div className="flex items-baseline gap-2"><span className="text-lg font-bold">{comparisonStats.current.salesQty.toLocaleString('nl-NL', { maximumFractionDigits: 1 })}</span><DiffBadge curr={comparisonStats.current.salesQty} prev={comparisonStats.previous.salesQty} invert /></div>
                      </div>
                    </div>
                  </div>
                  <div className="space-y-4 pt-4 border-t">
                    <h4 className="text-[10px] font-bold uppercase tracking-widest text-destructive flex items-center gap-2"><AlertTriangle className="h-3 w-3" /> Derving Impact</h4>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <p className="text-[10px] text-muted-foreground">Derving €</p>
                        <div className="flex items-baseline gap-2"><span className="text-xl font-black text-destructive">{formatCompactEuro(comparisonStats.current.dervEuro)}</span><DiffBadge curr={comparisonStats.current.dervEuro} prev={comparisonStats.previous.dervEuro} /></div>
                      </div>
                      <div className="space-y-1">
                        <p className="text-[10px] text-muted-foreground">Derving %</p>
                        <div className="flex items-baseline gap-2"><span className={cn("text-xl font-black", comparisonStats.current.perc > 5 ? "text-destructive" : "text-orange-600")}>{comparisonStats.current.perc.toFixed(1)}%</span><DiffBadge curr={comparisonStats.current.perc} prev={comparisonStats.previous.perc} /></div>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="lg:col-span-2 p-6 bg-slate-50/50">
                  <div className="flex items-center justify-between mb-2"><h4 className="text-xs font-bold flex items-center gap-2"><LineChartIcon className="h-4 w-4 text-primary" />Trend Verloop</h4></div>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={selectedArticle.history}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.2} />
                        <XAxis dataKey="week" fontSize={10} tickFormatter={v => `W${v}`} />
                        <YAxis yAxisId="euro" fontSize={10} axisLine={false} tickLine={false} />
                        <YAxis yAxisId="pct" orientation="right" fontSize={10} axisLine={false} tickLine={false} tickFormatter={v => `${v.toFixed(0)}%`} />
                        <Tooltip 
                          formatter={(v: number, name: string) => {
                            if (name === 'perc') return [`${v.toFixed(2)}%`, 'Derving %'];
                            if (name === 'euro') return [formatEuro(v), 'Derving'];
                            return [formatEuro(v), 'Omzet'];
                          }}
                        />
                        <Bar yAxisId="euro" dataKey="euro" fill="hsl(var(--destructive))" opacity={0.3} radius={[4, 4, 0, 0]} />
                        <Line yAxisId="euro" type="monotone" dataKey="salesEuro" stroke="hsl(var(--primary))" strokeWidth={3} dot={{ r: 4, fill: 'hsl(var(--primary))' }} isAnimationActive={false} />
                        <Line yAxisId="pct" type="monotone" dataKey="perc" stroke="#f97316" strokeWidth={2} strokeDasharray="4 3" dot={{ r: 3, fill: '#f97316' }} isAnimationActive={false} />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card className="bg-primary/5 border-primary/20"><CardContent className="p-4 flex items-center gap-4"><div className="p-3 bg-primary/10 rounded-full"><Euro className="h-6 w-6 text-primary" /></div><div><p className="text-xs font-bold text-muted-foreground uppercase">Totaal Verlies ({range} wk)</p><p className="text-2xl font-black">€{analyzedData.totalWaste.toLocaleString('nl-NL', { maximumFractionDigits: 0 })}</p></div></CardContent></Card>
          <Card className="bg-destructive/5 border-destructive/20"><CardContent className="p-4 flex items-center gap-4"><div className="p-3 bg-destructive/10 rounded-full"><TrendingUp className="h-6 w-6 text-destructive" /></div><div><p className="text-xs font-bold text-muted-foreground uppercase">Stijgende Trend</p><p className="text-2xl font-black text-destructive">{analyzedData.risers} artikelen</p></div></CardContent></Card>
          <Card className="bg-emerald-50 border-emerald-200"><CardContent className="p-4 flex items-center gap-4"><div className="p-3 bg-emerald-100 rounded-full"><TrendingDown className="h-6 w-6 text-emerald-600" /></div><div><p className="text-xs font-bold text-muted-foreground uppercase">Dalende Trend</p><p className="text-2xl font-black text-emerald-600">{analyzedData.fallers} artikelen</p></div></CardContent></Card>
        </div>

        <Card>
          <CardHeader className="py-3 px-4 border-b"><CardTitle className="text-sm font-bold flex items-center gap-2"><ArrowUpRight className="h-4 w-4" />Lijst Trend Verloop</CardTitle></CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto max-h-[500px]">
              <table className="w-full text-[11px] border-collapse">
                <thead className="sticky top-0 bg-muted/80 backdrop-blur z-10"><tr className="border-b"><th className="px-4 py-2 text-left font-bold w-16">Art.nr</th><th className="px-4 py-2 text-left font-bold">Artikelomschrijving</th><th className="px-4 py-2 text-center font-bold">Trend</th><th className="px-4 py-2 text-right font-bold w-28">Derving ({range} wk)</th><th className="px-4 py-2 text-right font-bold">Derving %</th><th className="px-4 py-2 text-center font-bold w-40">Verloop (€)</th></tr></thead>
                <tbody>
                  {analyzedData.articles.map(a => (
                    <tr key={a.artikelNr} className={cn("border-b hover:bg-muted/20 transition-colors cursor-pointer", selectedArticleNr === a.artikelNr && "bg-primary/5 ring-1 ring-primary/20")} onClick={() => setSelectedArticleNr(a.artikelNr === selectedArticleNr ? null : a.artikelNr)}>
                      <td className="px-4 py-2 font-mono text-muted-foreground">{a.artikelNr}</td>
                      <td className="px-4 py-2"><div className="font-bold">{a.omschrijving}</div><div className="text-[9px] text-muted-foreground">{a.inhoud}</div></td>
                      <td className="px-4 py-2 text-center">{a.trend === 'up' && <Badge variant="destructive" className="h-5 text-[9px] gap-1 px-1.5">Stijgend</Badge>}{a.trend === 'down' && <Badge variant="secondary" className="h-5 text-[9px] gap-1 px-1.5 bg-emerald-100 text-emerald-700">Dalend</Badge>}{a.trend === 'stable' && <Badge variant="outline" className="h-5 text-[9px] gap-1 px-1.5 text-muted-foreground">Stabiel</Badge>}</td>
                      <td className="px-4 py-2 text-right tabular-nums"><div className="font-bold text-sm">€{a.totalEuro.toFixed(2)}</div></td>
                      <td className="px-4 py-2 text-right tabular-nums font-medium"><span className={cn(a.avgPerc > 5 ? "text-destructive" : (a.avgPerc > 2 ? "text-orange-600" : "text-emerald-600"))}>{a.avgPerc.toFixed(1)}%</span></td>
                      <td className="px-4 py-2"><div className="h-10 w-full"><ResponsiveContainer width="100%" height="100%"><AreaChart data={a.history.slice(a.history.length - range)}><Area type="monotone" dataKey="euro" stroke={a.trend === 'up' ? 'hsl(var(--destructive))' : (a.trend === 'down' ? '#10b981' : '#94a3b8')} fill={a.trend === 'up' ? 'hsl(var(--destructive)/0.1)' : (a.trend === 'down' ? '#10b98120' : '#94a3b810')} strokeWidth={1.5} isAnimationActive={false} /></AreaChart></ResponsiveContainer></div></td>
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