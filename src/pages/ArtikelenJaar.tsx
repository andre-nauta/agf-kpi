"use client";

import { useState, useMemo, useEffect, useRef } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Header } from '@/components/Header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { DAYS, getWeeksInYear, getISOWeek } from '@/lib/kpi-types';
import { getArticleWeekData, getAvailableArticleWeeks } from '@/lib/article-storage';
import { findMergedArticleRow, findExactArticleRow, resolveArtikelNr, getArtikelGroep } from '@/lib/article-links';
import { ArticleRow } from '@/lib/article-types';
import { Search, Package, Calendar, BarChart3, ArrowUpDown, ArrowUp, ArrowDown, Filter, X, GitCompare, TrendingUp, TrendingDown, Link2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { WeeklyHistoryGrid } from '@/components/WeeklyHistoryGrid';
import { WeeklyHistoryTable } from '@/components/WeeklyHistoryTable';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Customized, Line, ComposedChart } from 'recharts';
import { WeekBoundaryLines } from '@/components/WeekReferenceLines';
import { LoadingScreen } from '@/components/LoadingScreen';
import { ArticleFilterBar } from '@/components/ArticleFilterBar';
import { useArticleMetaFile, matchesArticleFilter } from '@/lib/use-article-meta';
import { Button } from '@/components/ui/button';
import { isActieInReeks, getActieSet, getArtikelActieType } from '@/lib/article-utils';
import { getDateFromWeekAndDay } from '@/lib/weather-service';
import { getWeatherForDate } from '@/lib/weather-storage';
import type { ActieType } from '@/lib/article-types';
import { getTemperatureColor } from '@/lib/weather-colors-storage';

interface AggregatedArticle {
  artikelNr: string;
  omschrijving: string;
  inhoud: string;
  isWeighed: boolean;
  basePrice: number;
  weeks: Record<number, { aantal: number, avgPrice: number }>;
  /** Leden van de koppelingsgroep (oudste eerst) bij samengevoegde weergave. */
  groepNrs?: string[];
  /** Gezet als deze rij een los nummer is van een uitgesplitste groep. */
  isDeelVan?: string;
}

interface PrevArticle {
  omschrijving: string;
  inhoud: string;
  isWeighed: boolean;
  weeks: Record<number, number>;
}

const actieBgColor: Record<ActieType, string> = {
  none: '',
  week: 'bg-red-50 dark:bg-red-950/30',
  weekend: 'bg-amber-50 dark:bg-amber-950/30',
  'weekend-nieuwsbrief': 'bg-blue-50 dark:bg-blue-950/30',
  'eigen-actie': 'bg-purple-50 dark:bg-purple-950/30',
};

const actieTextColor: Record<ActieType, string> = {
  none: '',
  week: 'text-red-600',
  weekend: 'text-orange-600',
  'weekend-nieuwsbrief': 'text-blue-600',
  'eigen-actie': 'text-purple-600',
};


type SortField = 'artikelNr' | 'omschrijving' | 'totalYear' | 'activeWeeks' | 'avgWeek' | 'prevTotal' | 'diff' | 'index' | `week_${number}`;
type SortDir = 'asc' | 'desc';

export default function ArtikelenJaar() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [searchTerm, setSearchTerm] = useState('');
    const [selectedArticleNr, setSelectedArticleNr] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [articleData, setArticleData] = useState<AggregatedArticle[]>([]);
    const [prevData, setPrevData] = useState<Record<string, PrevArticle>>({});
    const [compare, setCompare] = useState(false);
    const [compareYear, setCompareYear] = useState(now.getFullYear() - 1);
    const [weekFrom, setWeekFrom] = useState(1);
    const [weekTo, setWeekTo] = useState(53);
    const [selectedComparePeriods, setSelectedComparePeriods] = useState<Set<number>>(new Set());
    const [sortField, setSortField] = useState<SortField>('omschrijving');
    const [sortDir, setSortDir] = useState<SortDir>('asc');
    const [bgFilter, setBgFilter] = useState('');
    const [tagFilter, setTagFilter] = useState('');
    const [actieFilter, setActieFilter] = useState<'all' | 'only' | 'exclude'>('all');
    // Hoofdartikelen waarvan de gekoppelde nummers tijdelijk los worden getoond.
    const [uitgesplitst, setUitgesplitst] = useState<Set<string>>(new Set());
    const metaFile = useArticleMetaFile();

  const weeksInYear = useMemo(() => getWeeksInYear(year), [year]);
  const wFrom = Math.max(1, Math.min(weekFrom, weeksInYear));
  const wTo = Math.max(wFrom, Math.min(weekTo, weeksInYear));

  // Bepaal weken van een periode
  const periodWeeks = (p: number) => {
    const start = (p - 1) * 4 + 1;
    return [start, start + 1, start + 2, start + 3].filter(w => w <= weeksInYear);
  };

  const toggleComparePeriod = (p: number) => {
    setSelectedComparePeriods(prev => {
      const next = new Set(prev);
      if (next.has(p)) next.delete(p);
      else next.add(p);
      return next;
    });
  };

  const selectAllComparePeriods = () => {
    setSelectedComparePeriods(new Set(Array.from({ length: Math.ceil(weeksInYear / 4) }, (_, i) => i + 1)));
  };

  const clearComparePeriods = () => {
    setSelectedComparePeriods(new Set());
  };

  // Bepaal de week-range uit geselecteerde periodes
  const derivedWeekRange = useMemo(() => {
    if (selectedComparePeriods.size === 0) return { from: weekFrom, to: weekTo };
    let minW = weeksInYear + 1;
    let maxW = 0;
    selectedComparePeriods.forEach(p => {
      const ws = periodWeeks(p);
      ws.forEach(w => {
        if (w < minW) minW = w;
        if (w > maxW) maxW = w;
      });
    });
    return { from: minW, to: maxW };
  }, [selectedComparePeriods, weekFrom, weekTo, weeksInYear]);

  const activeWFrom = derivedWeekRange.from;
  const activeWTo = derivedWeekRange.to;

  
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

  // Klik op het link-icoontje: groep tijdelijk uitsplitsen of weer samenvoegen.
  const toggleUitsplitsing = (root: string) => {
    setUitgesplitst(prev => {
      const next = new Set(prev);
      if (next.has(root)) {
        next.delete(root);
        // Was een los nummer geselecteerd? Spring terug naar het hoofdartikel.
        const leden = getArtikelGroep(root);
        if (selectedArticleNr && leden.includes(selectedArticleNr) && selectedArticleNr !== root) {
          setSelectedArticleNr(root);
        }
      } else {
        next.add(root);
      }
      return next;
    });
  };

  // Weergavelijst: gekoppelde nummers vormen standaard één regel onder het
  // hoofdartikelnummer; uitgesplitste groepen tonen losse nummers.
  const weergaveLijst = useMemo(() => {
    const rawMap = new Map(articleData.map(a => [a.artikelNr, a]));
    const groepen = new Map<string, string[]>();
    const nrs = new Set<string>([
      ...articleData.map(a => a.artikelNr),
      ...(compare ? Object.keys(prevData) : []),
    ]);
    for (const nr of nrs) {
      const root = resolveArtikelNr(nr);
      const lijst = groepen.get(root);
      if (lijst) lijst.push(nr); else groepen.set(root, [nr]);
    }

    const result: AggregatedArticle[] = [];
    for (const [root, members] of groepen) {
      const hasRaw = members.some(m => rawMap.has(m));
      const prevSom = compare ? members.reduce((s, m) => {
        const p = prevData[m];
        if (!p) return s;
        let t = 0;
        for (const v of Object.values(p.weeks)) if (v > 0) t += v;
        return s + t;
      }, 0) : 0;
      if (!hasRaw && prevSom <= 0) continue;

      // Ketenvolgorde: oudste nummer eerst
      const keten = getArtikelGroep(root).filter(m => members.includes(m));
      const leden = keten.length ? [...keten, ...members.filter(m => !keten.includes(m))] : members;

      if (leden.length === 1 || uitgesplitst.has(root)) {
        for (const m of leden) {
          const raw = rawMap.get(m);
          if (raw) {
            result.push({ ...raw, groepNrs: [m], ...(leden.length > 1 ? { isDeelVan: root } : {}) });
          } else {
            // Alleen vorig jaar verkocht
            const p = prevData[m];
            result.push({
              artikelNr: m,
              omschrijving: p?.omschrijving || '',
              inhoud: p?.inhoud || '',
              isWeighed: p?.isWeighed ?? false,
              basePrice: 0,
              weeks: {},
              groepNrs: [m],
              ...(leden.length > 1 ? { isDeelVan: root } : {}),
            });
          }
        }
      } else {
        // Samengevoegde regel: verkoop van alle leden per week optellen
        const weeks: Record<number, { aantal: number, avgPrice: number }> = {};
        for (let w = 1; w <= weeksInYear; w++) {
          let aantal = 0;
          let omzet = 0;
          for (const m of leden) {
            const d = rawMap.get(m)?.weeks[w];
            if (d) { aantal += d.aantal; omzet += d.aantal * d.avgPrice; }
          }
          if (aantal > 0 || omzet > 0) weeks[w] = { aantal, avgPrice: aantal > 0 ? omzet / aantal : 0 };
        }
        const hoofdRaw = rawMap.get(root) ?? leden.map(m => rawMap.get(m)).find(Boolean);
        let basePrice = 0;
        for (const m of [...leden].reverse()) {
          const bp = rawMap.get(m)?.basePrice ?? 0;
          if (bp > 0) { basePrice = bp; break; }
        }
        result.push({
          artikelNr: root,
          omschrijving: hoofdRaw?.omschrijving || '',
          inhoud: hoofdRaw?.inhoud || '',
          isWeighed: hoofdRaw?.isWeighed ?? false,
          basePrice: basePrice || hoofdRaw?.basePrice || 0,
          weeks,
          groepNrs: leden,
        });
      }
    }
    return result;
  }, [articleData, prevData, compare, uitgesplitst, metaFile, weeksInYear]);

  // Load comparison year (aantal per week per artikel)
  useEffect(() => {
    if (!compare) { setPrevData({}); return; }
    const weeks = getWeeksInYear(compareYear);
    const map: Record<string, PrevArticle> = {};
    for (let w = 1; w <= weeks; w++) {
      const data = getArticleWeekData(compareYear, w);
      if (!data) continue;
      for (const art of data.articles) {
        if (!map[art.artikelNr]) {
          map[art.artikelNr] = {
            omschrijving: art.omschrijving,
            inhoud: art.inhoud,
            isWeighed: art.isWeighed,
            weeks: {},
          };
        }
        map[art.artikelNr].weeks[w] = art.totaalAantal;
      }
    }
    setPrevData(map);
  }, [compare, compareYear]);



  // Pre-calculate weather color barcode per week for the active year (Ma t/m Za)
  const weekWeatherBarcodes = useMemo(() => {
    const map = new Map<number, { day: string; color: string; temp: number | null }[]>();
    for (let w = 1; w <= weeksInYear; w++) {
      const dayColors = DAYS.map(day => {
        const date = getDateFromWeekAndDay(year, w, day);
        const wData = date ? getWeatherForDate(date) : undefined;
        const temp = wData && !isNaN(wData.maxTemp) ? wData.maxTemp : null;
        const color = temp !== null ? getTemperatureColor(temp) : 'rgba(0,0,0,0.06)';
        return { day, color, temp };
      });
      map.set(w, dayColors);
    }
    return map;
  }, [year, weeksInYear]);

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

  const isArticleActieInRange = (art: AggregatedArticle) => {
    for (let w = activeWFrom; w <= activeWTo; w++) {
      if (getActieSet(year, w).has(art.artikelNr)) return true;
    }
    return false;
  };

  const processedArticles = useMemo(() => {
      const inRange = (w: number) => w >= activeWFrom && w <= activeWTo;

    const sumPrev = (nrs: string[]) => {
      let s = 0;
      for (const nr of nrs) {
        const p = prevData[nr];
        if (!p) continue;
        for (const [k, v] of Object.entries(p.weeks)) {
          if (inRange(Number(k)) && v > 0) s += v;
        }
      }
      return s;
    };

    let result = weergaveLijst.map(art => {
      const weekEntries = Object.entries(art.weeks)
        .filter(([w, d]) => inRange(Number(w)) && d.aantal > 0)
        .map(([, d]) => d);
      const totalYear = weekEntries.reduce((sum, w) => sum + w.aantal, 0);
      const activeWeeks = weekEntries.length;
      const avgWeek = activeWeeks > 0 ? totalYear / activeWeeks : 0;
      const ov = metaFile.meta[art.artikelNr]?.naamOverride;
      const prevTotal = compare ? sumPrev(art.groepNrs ?? [art.artikelNr]) : 0;
      const diff = totalYear - prevTotal;
      const index = prevTotal > 0 ? (totalYear / prevTotal) * 100 : (totalYear > 0 ? Infinity : 0);
      return { ...art, omschrijving: ov || art.omschrijving, totalYear, activeWeeks, avgWeek, prevTotal, diff, index };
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

    // Apply actie filter
        if (actieFilter === 'only') {
          result = result.filter(a => isArticleActieInRange(a));
        } else if (actieFilter === 'exclude') {
          result = result.filter(a => !isArticleActieInRange(a));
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
      if (!isFinite(va)) va = Number.MAX_SAFE_INTEGER;
      if (!isFinite(vb)) vb = Number.MAX_SAFE_INTEGER;
      return sortDir === 'asc' ? va - vb : vb - va;
    });

    return result;
  }, [weergaveLijst, prevData, compare, activeWFrom, activeWTo, searchTerm, sortField, sortDir, bgFilter, tagFilter, metaFile, actieFilter]);


  const totals = useMemo(() => {
    const res = {
      totalYear: { st: 0, kg: 0 },
      avgWeek: { st: 0, kg: 0 },
      prevTotal: { st: 0, kg: 0 },
      weeks: {} as Record<number, { st: 0, kg: 0 }>
    };

    processedArticles.forEach(art => {
      const type = art.isWeighed ? 'kg' : 'st';
      res.totalYear[type] += art.totalYear;
      res.avgWeek[type] += art.avgWeek;
      res.prevTotal[type] += art.prevTotal;

      for (let w = 1; w <= weeksInYear; w++) {
        if (!res.weeks[w]) res.weeks[w] = { st: 0, kg: 0 };
        const val = art.weeks[w]?.aantal || 0;
        res.weeks[w][type] += val;
      }
    });

    return res;
  }, [processedArticles, weeksInYear]);


  const selectedArticle = useMemo(() => {
    return weergaveLijst.find(a => a.artikelNr === selectedArticleNr) || null;
  }, [weergaveLijst, selectedArticleNr]);

  /** Verkoop per week van het vergelijkjaar voor het geselecteerde artikel (samengevoegde nummers meegeteld). */
  const selectedCompareWeeks = useMemo(() => {
    if (!compare || !selectedArticle) return undefined;
    const nrs = selectedArticle.groepNrs ?? [selectedArticle.artikelNr];
    const out: Record<number, number> = {};
    for (let w = 1; w <= weeksInYear; w++) {
      let sum = 0;
      for (const nr of nrs) {
        sum += prevData[nr]?.weeks[w] ?? 0;
      }
      if (sum > 0) out[w] = sum;
    }
    return out;
  }, [compare, selectedArticle, prevData, weeksInYear]);

  const chartData = useMemo(() => {
      if (!selectedArticle) return [];
  
      const result: Array<{
        week: string;
        aantal: number;
        avgPrice: number | null;
        compareAantal?: number;
        compareAvgPrice?: number | null;
      }> = [];
  
      for (let w = 1; w <= weeksInYear; w++) {
        const cur = selectedArticle.weeks[w];
        const entry: any = {
          week: `W${w}`,
          aantal: cur?.aantal || 0,
          avgPrice: cur && cur.avgPrice > 0 ? parseFloat(cur.avgPrice.toFixed(2)) : null,
        };
  
        if (compare && selectedArticleNr) {
          const cmpArt = selectedArticle?.isDeelVan
            ? findExactArticleRow(compareYear, w, selectedArticleNr)
            : findMergedArticleRow(compareYear, w, selectedArticleNr);
          if (cmpArt) {
            entry.compareAantal = cmpArt.totaalAantal;
            const cmpPrice = cmpArt.totaalAantal > 0 ? cmpArt.totaalOmzet / cmpArt.totaalAantal : 0;
            entry.compareAvgPrice = cmpPrice > 0 ? parseFloat(cmpPrice.toFixed(2)) : null;
          } else {
            entry.compareAantal = 0;
            entry.compareAvgPrice = null;
          }
        }
  
        result.push(entry);
      }
  
      return result.sort((a, b) => parseInt(a.week.slice(1)) - parseInt(b.week.slice(1)));
    }, [selectedArticle, compare, compareYear, selectedArticleNr, weeksInYear]);

  const selectedArticleHistory = useMemo(() => {
    if (!selectedArticleNr) return null;
    const currentArt = weergaveLijst.find(a => a.artikelNr === selectedArticleNr);
    if (!currentArt) return null;
    // Uitgesplitst: losse rij van precies dit nummer; anders de samengevoegde groep.
    const zoekRij = currentArt.isDeelVan ? findExactArticleRow : findMergedArticleRow;
    const history: Array<{ year: number; week: number; row: ArticleRow }> = [];
    for (let w = 1; w <= weeksInYear; w++) {
      const art = zoekRij(year, w, selectedArticleNr);
      if (art) history.push({ year, week: w, row: art });
    }
    // Alle beschikbare weken (eventueel meerdere jaren) voor "Alle verkoopdata weergeven".
    const full: Array<{ year: number; week: number; row: ArticleRow }> = [];
    for (const { year: fy, week: fw } of getAvailableArticleWeeks()) {
      const art = zoekRij(fy, fw, selectedArticleNr);
      if (art) full.push({ year: fy, week: fw, row: art });
    }
    full.sort((a, b) => (a.year !== b.year ? b.year - a.year : b.week - a.week));
    return {
      artikelNr: currentArt.artikelNr,
      omschrijving: metaFile.meta[currentArt.artikelNr]?.naamOverride || currentArt.omschrijving,
      data: history.reverse(),
      fullData: full,
    };
  }, [selectedArticleNr, weergaveLijst, year, weeksInYear, metaFile]);

  const indexBg = (idx: number) => {
    if (!isFinite(idx)) return 'bg-primary text-primary-foreground';
    if (idx === 0) return 'bg-destructive text-destructive-foreground';
    if (idx >= 103) return 'bg-primary text-primary-foreground';
    if (idx <= 97) return 'bg-destructive text-destructive-foreground';
    return 'bg-muted text-foreground';
  };

  const indexText = (idx: number) => {
    if (!isFinite(idx)) return 'text-primary';
    if (idx === 0) return 'text-destructive';
    if (idx >= 103) return 'text-primary';
    if (idx <= 97) return 'text-destructive';
    return 'text-muted-foreground';
  };

  const fmtNum = (n: number | undefined, isWeighed: boolean) => {

    if (n === undefined || n === 0) return '-';
    return isWeighed ? n.toFixed(1) : Math.round(n).toString();
  };

  const chartConfig = {
    aantal: { label: selectedArticle?.isWeighed ? "Gewicht (kg)" : "Aantal (st)", color: "hsl(var(--primary))" },
    compareAantal: { label: "Gem. Prijs (€) vergelijken", color: "hsl(210 20% 55%)" },
    avgPrice: { label: "Gem. Prijs (€)", color: "hsl(var(--accent))" },
    compareAvgPrice: { label: "Gem. Prijs (€) vergelijken", color: "hsl(210 20% 55%)" }
  };

  const isAnyFilterActive = !!searchTerm || !!bgFilter || !!tagFilter;

  const scrollRef = useRef<HTMLDivElement>(null);
  const rowVirtualizer = useVirtualizer({
    count: processedArticles.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => (compare ? 38 : 29),
    overscan: 12,
  });
  useEffect(() => { rowVirtualizer.measure(); }, [compare, rowVirtualizer]);
  const virtualRows = rowVirtualizer.getVirtualItems();
  const totalHeight = rowVirtualizer.getTotalSize();
  const paddingTop = virtualRows.length > 0 ? virtualRows[0].start : 0;
  const paddingBottom = virtualRows.length > 0 ? totalHeight - virtualRows[virtualRows.length - 1].end : 0;
  const colCount = 5 + (compare ? 3 : 0) + weeksInYear;


  return (
    <div className="min-h-screen bg-background text-foreground">
      {isLoading && <LoadingScreen />}
      <Header />

      <main className="max-w-[100vw] overflow-x-hidden p-3 space-y-4">
        {selectedArticle && (
          <WeeklyHistoryGrid
            article={selectedArticle}
            weeksInYear={weeksInYear}
            year={year}
            compareWeeks={selectedCompareWeeks}
            onClose={() => setSelectedArticleNr(null)}
          />
        )}

        {selectedArticle && chartData.length > 0 && (
          <Card className="mb-4 overflow-hidden">
            <CardHeader className="py-2 px-3 flex flex-row items-center justify-between border-b bg-muted/5">
              <CardTitle className="text-xs font-semibold flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-primary" />
                Trends: {selectedArticle.omschrijving}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <ChartContainer config={chartConfig} className="h-[250px] w-full">
                                            <ComposedChart data={chartData} margin={{ top: 10, right: 0, left: -20, bottom: 0 }} barGap="0">
                                <CartesianGrid stroke="hsl(var(--border))" strokeOpacity={0.7} horizontal={true} vertical={false} strokeDasharray="4 4" />
                                <Customized component={WeekBoundaryLines} labelFormat="W" />
                                <XAxis dataKey="week" tick={{ fontSize: 10 }} tickLine={false} axisLine={{ stroke: '#000000', strokeWidth: 1 }} />
                                <YAxis yAxisId="left" tick={{ fontSize: 10 }} tickLine={false} axisLine={{ stroke: '#000000', strokeWidth: 1 }} />
                                <YAxis yAxisId="right" orientation="right" width={44} tickMargin={2} tick={{ fontSize: 10 }} tickLine={false} axisLine={{ stroke: '#000000', strokeWidth: 1 }} tickFormatter={(v) => `€${v.toFixed(2)}`} />
                                <ChartTooltip content={<ChartTooltipContent />} isAnimationActive={false} />
                                <Bar yAxisId="left" dataKey="aantal" fill="hsl(var(--primary))" radius={[3, 3, 0, 0]} opacity={0.8} isAnimationActive={false} />
                                {compare && (
                                  <Bar yAxisId="left" dataKey="compareAantal" fill="hsl(210 20% 55%)" radius={[3, 3, 0, 0]} opacity={0.6} isAnimationActive={false} />
                                )}
                                <Line yAxisId="right" type="monotone" dataKey="avgPrice" stroke="hsl(var(--accent))" strokeWidth={2} dot={{ r: 2 }} connectNulls isAnimationActive={false} />
                                {compare && (
                                  <Line yAxisId="right" type="monotone" dataKey="compareAvgPrice" stroke="#cbd5e1" strokeWidth={1.5} dot={false} connectNulls isAnimationActive={false} />
                                )}
                              </ComposedChart>
                            </ChartContainer>
            </CardContent>
          </Card>
        )}

        {selectedArticleHistory && (
          <WeeklyHistoryTable
            articleNr={selectedArticleHistory.artikelNr}
            omschrijving={selectedArticleHistory.omschrijving}
            history={selectedArticleHistory.data}
            fullHistory={selectedArticleHistory.fullData}
            onClose={() => setSelectedArticleNr(null)}
          />
        )}

        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2 px-1">
            <Package className="h-5 w-5 text-primary" />
            <h1 className="text-base font-extrabold tracking-tight">Artikelen Jaaroverzicht</h1>
            <Badge variant="outline" className="ml-2 h-5 text-[10px] uppercase font-bold text-muted-foreground border-muted-foreground/20">
              {processedArticles.length} Resultaten
            </Badge>
          </div>

          <div className="flex flex-wrap items-center gap-3 bg-card p-2 rounded-xl border shadow-sm">
            <div className="relative flex-1 min-w-[240px] max-w-sm">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Zoek artikelnummer of naam..."
                className="pl-9 h-9 text-xs border-none bg-muted/30 focus-visible:ring-1 focus-visible:ring-primary/30"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
              {searchTerm && (
                <button 
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 border-l pl-3 border-muted-foreground/10">
                          <ArticleFilterBar
                            bestelgroep={bgFilter}
                            tag={tagFilter}
                            onChange={c => {
                              if (c.bestelgroep !== undefined) setBgFilter(c.bestelgroep);
                              if (c.tag !== undefined) setTagFilter(c.tag);
                            }}
                          />
                        </div>
            
                        <div className="flex items-center gap-2 border-l pl-3 border-muted-foreground/10">
                          <Select value={actieFilter} onValueChange={v => setActieFilter(v as 'all' | 'only' | 'exclude')}>
                            <SelectTrigger className="w-36 h-9 text-xs font-bold border-none bg-muted/30">
                              <SelectValue placeholder="Actie filter" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="all">Alle artikelen</SelectItem>
                              <SelectItem value="only">Alleen acties</SelectItem>
                              <SelectItem value="exclude">Geen acties</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
            
                        <div className="flex items-center gap-2 border-l pl-3 border-muted-foreground/10 ml-auto">
              <Calendar className="h-4 w-4 text-muted-foreground shrink-0" />
              <Select value={String(year)} onValueChange={v => setYear(Number(v))}>
                <SelectTrigger className="w-[85px] h-9 text-xs font-bold border-none bg-muted/30">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[year - 2, year - 1, year, year + 1].map(y => (
                    <SelectItem key={y} value={String(y)}>{y}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-2 border-l pl-3 border-muted-foreground/10 flex-wrap">
              <Button
                size="sm"
                variant={compare ? 'default' : 'outline'}
                className="h-9 px-3 text-xs font-bold gap-1"
                onClick={() => setCompare(c => !c)}
              >
                <GitCompare className="h-3.5 w-3.5" />
                Vergelijk
              </Button>

              {compare && (
                <>
                  <Select value={String(compareYear)} onValueChange={v => setCompareYear(Number(v))}>
                    <SelectTrigger className="w-[85px] h-9 text-xs font-bold border-none bg-muted/30">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {[year - 3, year - 2, year - 1].map(y => (
                        <SelectItem key={y} value={String(y)}>{y}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <div className="flex items-center gap-1 text-[10px] font-bold text-muted-foreground uppercase">
                    <span>Week</span>
                                        <Select value={String(activeWFrom)} onValueChange={v => { setWeekFrom(Number(v)); setSelectedComparePeriods(new Set()); }}>
                                          <SelectTrigger className="w-[64px] h-9 text-xs font-bold border-none bg-muted/30">
                                            <SelectValue />
                                          </SelectTrigger>
                                          <SelectContent className="max-h-64">
                                            {Array.from({ length: weeksInYear }, (_, i) => i + 1).map(w => (
                                              <SelectItem key={w} value={String(w)}>{w}</SelectItem>
                                            ))}
                                          </SelectContent>
                                        </Select>
                                        <span>t/m</span>
                                        <Select value={String(activeWTo)} onValueChange={v => { setWeekTo(Number(v)); setSelectedComparePeriods(new Set()); }}>
                                          <SelectTrigger className="w-[64px] h-9 text-xs font-bold border-none bg-muted/30">
                                            <SelectValue />
                                          </SelectTrigger>
                                          <SelectContent className="max-h-64">
                                            {Array.from({ length: weeksInYear }, (_, i) => i + 1).map(w => (
                                              <SelectItem key={w} value={String(w)}>{w}</SelectItem>
                                            ))}
                                          </SelectContent>
                                        </Select>
                  </div>

                  <div className="flex items-center gap-0.5 flex-wrap">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-9 px-2 text-[10px] font-bold"
                      onClick={selectAllComparePeriods}
                    >
                      Alles
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-9 px-2 text-[10px] font-bold"
                      onClick={clearComparePeriods}
                    >
                      Wis
                    </Button>
                    {Array.from({ length: Math.ceil(weeksInYear / 4) }, (_, i) => {
                      const p = i + 1;
                      const isSelected = selectedComparePeriods.has(p);
                      return (
                        <Button
                          key={p}
                          size="sm"
                          variant={isSelected ? 'default' : 'outline'}
                          className={cn(
                            "h-9 px-2 text-[10px] font-bold",
                            isSelected && "ring-2 ring-black ring-inset"
                          )}
                          onClick={() => toggleComparePeriod(p)}
                        >
                          P{p}
                        </Button>
                      );
                    })}
                    <Button
                      size="sm"
                                            variant={activeWFrom === 1 && activeWTo === weeksInYear ? 'default' : 'outline'}
                                            className="h-9 px-2 text-[10px] font-bold"
                                            onClick={() => { setWeekFrom(1); setWeekTo(weeksInYear); setSelectedComparePeriods(new Set()); }}
                                          >
                                            Jaar
                    </Button>
                  </div>
                </>
              )}
            </div>

            
            {isAnyFilterActive && (
              <Button 
                variant="ghost" 
                size="sm" 
                className="h-9 px-3 text-xs font-bold text-destructive hover:bg-destructive/5 gap-1"
                onClick={() => {
                  setSearchTerm('');
                  setBgFilter('');
                  setTagFilter('');
                }}
              >
                <X className="h-3.5 w-3.5" />
                Reset
              </Button>
            )}
          </div>
        </div>

        <Card className="border-none shadow-none bg-transparent">
          <CardContent className="p-0">
            <div ref={scrollRef} className="overflow-auto max-h-[78vh] border rounded-xl bg-card shadow-sm">
              <table className="w-full text-[10px] border-separate border-spacing-0">
                <thead>
                  <tr className="bg-muted">
                    {/* 1. Nr. (w: 60px, left: 0px) */}
                    <th 
                      style={{ left: '0px' }}
                      className="sticky top-0 z-50 bg-muted border-b border-r px-1.5 py-1.5 text-left font-bold w-[60px] min-w-[60px] max-w-[60px] cursor-pointer hover:bg-muted/80 transition-colors"
                      onClick={() => toggleSort('artikelNr')}
                    >
                      <span className="flex items-center gap-0.5 uppercase tracking-tighter">Nr. <SortIcon field="artikelNr" /></span>
                    </th>
                    {/* 2. Product (w: 170px, left: 60px) */}
                    <th 
                      style={{ left: '60px' }}
                      className="sticky top-0 z-50 bg-muted border-b border-r px-1.5 py-1.5 text-left font-bold w-[170px] min-w-[170px] max-w-[170px] cursor-pointer hover:bg-muted/80 transition-colors"
                      onClick={() => toggleSort('omschrijving')}
                    >
                      <span className="flex items-center gap-0.5 uppercase tracking-tighter text-primary">Product <SortIcon field="omschrijving" /></span>
                    </th>
                    {/* 3. Totaal (w: 55px, left: 230px) */}
                    <th 
                      style={{ left: '230px' }}
                      className="sticky top-0 z-50 bg-muted border-b border-r px-1 py-1.5 text-center font-black w-[55px] min-w-[55px] max-w-[55px] cursor-pointer hover:bg-muted/80 transition-colors"
                      onClick={() => toggleSort('totalYear')}
                    >
                      <span className="flex flex-col items-center leading-none">
                        <span className="uppercase tracking-tighter text-[9px]">Totaal</span>
                        <SortIcon field="totalYear" />
                      </span>
                    </th>
                    {/* 4. Wkn (w: 35px, left: 285px) */}
                    <th 
                      style={{ left: '285px' }}
                      className="sticky top-0 z-50 bg-muted border-b border-r px-1 py-1.5 text-center font-bold w-[35px] min-w-[35px] max-w-[35px] cursor-pointer hover:bg-muted/80 transition-colors"
                      onClick={() => toggleSort('activeWeeks')}
                    >
                      <span className="flex flex-col items-center leading-none">
                        <span className="uppercase tracking-tighter text-[9px]">Wkn</span>
                        <SortIcon field="activeWeeks" />
                      </span>
                    </th>
                    {/* 5. Gem. (w: 50px, left: 320px) */}
                    <th 
                      style={{ left: '320px' }}
                      className="sticky top-0 z-50 bg-muted border-b border-r px-1 py-1.5 text-center font-bold w-[50px] min-w-[50px] max-w-[50px] cursor-pointer hover:bg-muted/80 transition-colors"
                      onClick={() => toggleSort('avgWeek')}
                    >
                      <span className="flex flex-col items-center leading-none">
                        <span className="uppercase tracking-tighter text-[9px]">Gem.</span>
                        <SortIcon field="avgWeek" />
                      </span>
                    </th>
                    {compare && (
                      <>
                        {/* 6. Vorig jaar (left: 370px) */}
                        <th
                          style={{ left: '370px' }}
                          className="sticky top-0 z-50 bg-muted border-b border-r px-1 py-1.5 text-center font-bold w-[55px] min-w-[55px] max-w-[55px] cursor-pointer hover:bg-muted/80 transition-colors"
                          onClick={() => toggleSort('prevTotal')}
                        >
                          <span className="flex flex-col items-center leading-none">
                            <span className="uppercase tracking-tighter text-[9px]">{compareYear}</span>
                            <SortIcon field="prevTotal" />
                          </span>
                        </th>
                        {/* 7. Verschil (left: 425px) */}
                        <th
                          style={{ left: '425px' }}
                          className="sticky top-0 z-50 bg-muted border-b border-r px-1 py-1.5 text-center font-bold w-[55px] min-w-[55px] max-w-[55px] cursor-pointer hover:bg-muted/80 transition-colors"
                          onClick={() => toggleSort('diff')}
                        >
                          <span className="flex flex-col items-center leading-none">
                            <span className="uppercase tracking-tighter text-[9px]">+/-</span>
                            <SortIcon field="diff" />
                          </span>
                        </th>
                        {/* 8. Index (left: 480px) */}
                        <th
                          style={{ left: '480px' }}
                          className="sticky top-0 z-50 bg-muted border-b border-r px-1 py-1.5 text-center font-bold w-[52px] min-w-[52px] max-w-[52px] cursor-pointer hover:bg-muted/80 transition-colors"
                          onClick={() => toggleSort('index')}
                        >
                          <span className="flex flex-col items-center leading-none">
                            <span className="uppercase tracking-tighter text-[9px]">Index</span>
                            <SortIcon field="index" />
                          </span>
                        </th>
                      </>
                    )}

                    {Array.from({ length: weeksInYear }, (_, i) => {
                                          const wNum = i + 1;
                                          const fKey = `week_${wNum}` as SortField;
                                          const isCurrent = wNum === getISOWeek(new Date()) && year === new Date().getFullYear();
                                          const weatherBarcode = weekWeatherBarcodes.get(wNum) || [];
                                          const hasWeather = weatherBarcode.some(d => d.temp !== null);
                                          const isWeekSelected = selectedComparePeriods.size > 0 &&
                                            Array.from(selectedComparePeriods).some(p => periodWeeks(p).includes(wNum));

                      return (
                          <th
                            key={wNum}
                            className={cn(
                              "sticky top-0 z-40 bg-card border-b border-r px-0.5 py-1 text-center font-bold min-w-[42px] cursor-pointer hover:bg-muted transition-colors tabular-nums select-none",
                              isCurrent && "bg-primary/5 text-primary",
                              isWeekSelected && "ring-2 ring-black ring-inset"
                            )}
                            onClick={() => toggleSort(fKey)}
                            title={hasWeather ? `Week ${wNum} temperatuur barcode (Ma t/m Za)` : undefined}
                          >
                          <span className="flex flex-col items-center gap-1 leading-none">
                            <span className="flex items-center gap-0.5 text-[9px]">
                              W{wNum}
                              <SortIcon field={fKey} />
                            </span>
                            {/* Weather barcode: 6 dagen (Ma t/m Za) */}
                            <div className="h-[6px] w-[32px] flex items-stretch overflow-hidden rounded-[1px] bg-muted/40 shadow-inner">
                              {weatherBarcode.map((d, idx) => (
                                <div 
                                  key={idx} 
                                  className="flex-1 h-full" 
                                  style={{ backgroundColor: d.color }} 
                                  title={d.temp !== null ? `${d.day.slice(0,2)}: ${d.temp.toFixed(1)}°C` : undefined}
                                />
                              ))}
                            </div>
                          </span>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {paddingTop > 0 && (
                    <tr style={{ height: paddingTop }}><td colSpan={colCount} className="p-0 border-0" /></tr>
                  )}
                  {virtualRows.map((vr) => {
                    const art = processedArticles[vr.index];
                    if (!art) return null;
                    const isSelected = selectedArticleNr === art.artikelNr;

                    return (
                    <tr 
                      key={art.artikelNr} 
                      className={cn(
                        "hover:bg-muted/20 cursor-pointer transition-colors border-b last:border-0",
                        isSelected && "bg-primary/5 ring-1 ring-primary/20 ring-inset shadow-inner"
                      )}
                      onClick={() => setSelectedArticleNr(art.artikelNr === selectedArticleNr ? null : art.artikelNr)}
                    >
                      {/* 1. Nr. */}
                      <td
                        style={{ left: '0px' }}
                        className={cn(
                          "sticky z-30 border-b border-r px-1.5 py-1 font-sans text-[9px] text-muted-foreground whitespace-nowrap w-[60px] min-w-[60px] max-w-[60px]",
                          isSelected ? "bg-primary/10" : "bg-card"
                        )}
                      >
                        <span className="inline-flex items-center gap-0.5">
                          {art.isDeelVan && <span className="text-muted-foreground/50">↳</span>}
                          {art.artikelNr}
                          {((art.groepNrs?.length ?? 1) > 1 || !!art.isDeelVan) && (
                            <button
                              type="button"
                              className="p-0.5 rounded hover:bg-muted"
                              title={art.isDeelVan
                                ? `Deel van gekoppeld product ${art.isDeelVan} — klik om weer samen te voegen`
                                : `Gekoppeld: ${(art.groepNrs ?? []).join(' → ')} — klik voor aparte weergave per nummer`}
                              onClick={(e) => { e.stopPropagation(); toggleUitsplitsing(art.isDeelVan ?? art.artikelNr); }}
                            >
                              <Link2 className={cn('h-3 w-3', (art.isDeelVan || uitgesplitst.has(art.isDeelVan ?? art.artikelNr)) ? 'text-primary' : 'text-muted-foreground/60')} />
                            </button>
                          )}
                        </span>
                      </td>
                      {/* 2. Product */}
                      <td 
                        style={{ left: '60px' }}
                        className={cn(
                          "sticky z-30 border-b border-r px-1.5 py-1 font-bold w-[170px] min-w-[170px] max-w-[170px] leading-tight overflow-hidden",
                          isSelected ? "bg-primary/10" : "bg-card"
                        )}
                      >
                        <div className="flex flex-col truncate">
                          <span className="text-[10px] text-foreground truncate" title={art.omschrijving}>{art.omschrijving}</span>
                          <span className="text-[8px] text-muted-foreground font-normal truncate">{art.inhoud}</span>
                        </div>
                      </td>
                      {/* 3. Totaal */}
                      <td 
                        style={{ left: '230px' }}
                        className={cn(
                          "sticky z-30 border-b border-r px-1 py-1 font-black text-center tabular-nums text-[11px] w-[55px] min-w-[55px] max-w-[55px]",
                          isSelected ? "bg-primary/10" : "bg-card"
                        )}
                      >
                        {fmtNum(art.totalYear, art.isWeighed) || '-'}
                      </td>
                      {/* 4. Wkn */}
                      <td 
                        style={{ left: '285px' }}
                        className={cn(
                          "sticky z-30 border-b border-r px-1 py-1 text-center tabular-nums text-muted-foreground font-medium w-[35px] min-w-[35px] max-w-[35px]",
                          isSelected ? "bg-primary/10" : "bg-card"
                        )}
                      >
                        {art.activeWeeks > 0 ? art.activeWeeks : '-'}
                      </td>
                      {/* 5. Gem. */}
                      <td 
                        style={{ left: '320px' }}
                        className={cn(
                          "sticky z-30 border-b border-r px-1 py-1 text-center tabular-nums font-extrabold text-primary w-[50px] min-w-[50px] max-w-[50px]",
                          isSelected ? "bg-primary/10" : "bg-card"
                        )}
                      >
                        {fmtNum(art.avgWeek, art.isWeighed) || '-'}
                      </td>
                      {compare && (
                        <>
                          {/* 6. Vorig jaar */}
                          <td
                            style={{ left: '370px' }}
                            className={cn(
                              "sticky z-30 border-b border-r px-1 py-1 text-center tabular-nums text-[10px] text-muted-foreground font-bold w-[55px] min-w-[55px] max-w-[55px]",
                              isSelected ? "bg-primary/10" : "bg-card"
                            )}
                          >
                            {fmtNum(art.prevTotal, art.isWeighed)}
                          </td>
                          {/* 7. Verschil */}
                          <td
                            style={{ left: '425px' }}
                            className={cn(
                              "sticky z-30 border-b border-r px-1 py-1 text-center tabular-nums text-[10px] font-black w-[55px] min-w-[55px] max-w-[55px]",
                              isSelected ? "bg-primary/10" : "bg-card",
                              art.diff > 0 ? "text-primary" : art.diff < 0 ? "text-destructive" : "text-muted-foreground/40"
                            )}
                          >
                            {art.diff === 0 ? '-' : `${art.diff > 0 ? '+' : '−'}${fmtNum(Math.abs(art.diff), art.isWeighed)}`}
                          </td>
                          {/* 8. Index */}
                          <td
                            style={{ left: '480px' }}
                            className={cn(
                              "sticky z-30 border-b border-r px-1 py-1 text-center tabular-nums text-[10px] font-black w-[52px] min-w-[52px] max-w-[52px]",
                              indexBg(art.index)
                            )}
                          >
                            <span className="flex items-center justify-center gap-0.5">
                              {art.index === 0 && art.prevTotal > 0 ? <TrendingDown className="h-2.5 w-2.5" /> : null}
                              {art.index > 100 && isFinite(art.index) ? <TrendingUp className="h-2.5 w-2.5" /> : null}
                              {!isFinite(art.index)
                                ? 'nieuw'
                                : art.prevTotal === 0 && art.totalYear === 0
                                  ? '-'
                                  : `${Math.round(art.index)}`}
                            </span>
                          </td>
                        </>
                      )}
                      {Array.from({ length: weeksInYear }, (_, i) => {
                                              const w = i + 1;
                                              const data = art.weeks[w];
                                              const val = data?.aantal;
                                              const isPromo = isActieInReeks(art.weeks, w);
                                              const actieType = getArtikelActieType(art.artikelNr, year, w);
                                              const prevVal = compare ? (prevData[art.artikelNr]?.weeks[w] ?? 0) : 0;
                                              const weekIdx = prevVal > 0 && val > 0 ? (val / prevVal) * 100 : null;
                      
                                              const cellBg = actieBgColor[actieType];
                                              const cellText = actieTextColor[actieType];
                      
                                              return (
                                                <td key={w} className={cn(
                                                  "text-center px-0.5 py-1.5 border-b border-r tabular-nums min-w-[42px] leading-none",
                                                  val > 0 ? "font-bold text-foreground" : "text-muted-foreground/10 font-normal",
                                                  actieType !== 'none' ? `${cellBg} ${cellText} font-black` : "",
                                                  !isPromo && weekIdx !== null && weekIdx >= 105 && "bg-primary/10",
                                                  !isPromo && weekIdx !== null && weekIdx <= 95 && "bg-destructive/10"
                                                )}>
                                                  <div>{fmtNum(val, art.isWeighed)}</div>
                                                  {compare && (
                                                    <div className={cn(
                                                      "text-[8px] font-normal mt-0.5",
                                                      prevVal > 0 ? "text-muted-foreground" : "text-muted-foreground/20"
                                                    )}>
                                                      {prevVal > 0 ? fmtNum(prevVal, art.isWeighed) : '·'}
                                                    </div>
                                                  )}
                                                </td>
                                              );
                                            })}

                    </tr>
                    );
                  })}
                  {paddingBottom > 0 && (
                    <tr style={{ height: paddingBottom }}><td colSpan={colCount} className="p-0 border-0" /></tr>
                  )}
                </tbody>

                <tfoot>
                  <tr className="bg-muted font-black border-t-2 border-primary/20 sticky bottom-0 z-50 shadow-[0_-2px_10px_rgba(0,0,0,0.05)]">
                    <td 
                      colSpan={2} 
                      style={{ left: '0px' }}
                      className="sticky z-50 bg-muted border-r px-1.5 py-2 text-left uppercase text-[9px] tracking-widest w-[230px] min-w-[230px] max-w-[230px]"
                    >
                      Totaal (st / kg)
                    </td>
                    <td 
                      style={{ left: '230px' }}
                      className="sticky z-50 bg-muted border-r px-1 py-2 text-center tabular-nums leading-tight w-[55px] min-w-[55px] max-w-[55px]"
                    >
                      <div className="text-[11px]">{Math.round(totals.totalYear.st).toLocaleString()}</div>
                      <div className="text-primary text-[10px]">{totals.totalYear.kg.toFixed(0).toLocaleString()}</div>
                    </td>
                    <td 
                      style={{ left: '285px' }}
                      className="sticky z-50 bg-muted border-r px-1 py-2 text-center text-muted-foreground font-normal w-[35px] min-w-[35px] max-w-[35px]"
                    >
                      —
                    </td>
                    <td 
                      style={{ left: '320px' }}
                      className="sticky z-50 bg-muted border-r px-1 py-2 text-center tabular-nums leading-tight w-[50px] min-w-[50px] max-w-[50px]"
                    >
                      <div className="text-[11px]">{Math.round(totals.avgWeek.st).toLocaleString()}</div>
                      <div className="text-primary text-[10px]">{totals.avgWeek.kg.toFixed(1)}</div>
                    </td>
                    {compare && (() => {
                      const diffSt = totals.totalYear.st - totals.prevTotal.st;
                      const diffKg = totals.totalYear.kg - totals.prevTotal.kg;
                      const idxSt = totals.prevTotal.st > 0 ? (totals.totalYear.st / totals.prevTotal.st) * 100 : 0;
                      const idxKg = totals.prevTotal.kg > 0 ? (totals.totalYear.kg / totals.prevTotal.kg) * 100 : 0;
                      return (
                        <>
                          <td
                            style={{ left: '370px' }}
                            className="sticky z-50 bg-muted border-r px-1 py-2 text-center tabular-nums leading-tight text-muted-foreground w-[55px] min-w-[55px] max-w-[55px]"
                          >
                            <div className="text-[10px]">{Math.round(totals.prevTotal.st).toLocaleString()}</div>
                            <div className="text-[9px]">{totals.prevTotal.kg.toFixed(0)}</div>
                          </td>
                          <td
                            style={{ left: '425px' }}
                            className="sticky z-50 bg-muted border-r px-1 py-2 text-center tabular-nums leading-tight w-[55px] min-w-[55px] max-w-[55px]"
                          >
                            <div className={cn("text-[10px]", diffSt >= 0 ? "text-primary" : "text-destructive")}>
                              {diffSt >= 0 ? '+' : '−'}{Math.abs(Math.round(diffSt)).toLocaleString()}
                            </div>
                            <div className={cn("text-[9px]", diffKg >= 0 ? "text-primary" : "text-destructive")}>
                              {diffKg >= 0 ? '+' : '−'}{Math.abs(diffKg).toFixed(0)}
                            </div>
                          </td>
                          <td
                            style={{ left: '480px' }}
                            className="sticky z-50 bg-muted border-r px-1 py-2 text-center tabular-nums leading-tight w-[52px] min-w-[52px] max-w-[52px]"
                          >
                            <div className={cn("text-[10px]", indexText(idxSt))}>{idxSt > 0 ? Math.round(idxSt) : '-'}</div>
                            <div className={cn("text-[9px]", indexText(idxKg))}>{idxKg > 0 ? Math.round(idxKg) : '-'}</div>
                          </td>
                        </>
                      );
                    })()}

                    {Array.from({ length: weeksInYear }, (_, i) => {
                      const w = i + 1;
                      const val = totals.weeks[w];
                      return (
                        <td key={w} className="text-center px-0.5 py-2 border-r tabular-nums leading-tight">
                          <div className={cn("text-[10px]", val?.st > 0 ? "text-foreground" : "text-muted-foreground/20 font-normal")}>
                            {val?.st > 0 ? Math.round(val.st).toLocaleString() : '-'}
                          </div>
                          <div className={cn("text-[9px]", val?.kg > 0 ? "text-primary" : "text-muted-foreground/20 font-normal")}>
                            {val?.kg > 0 ? val.kg.toFixed(0).toLocaleString() : '-'}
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