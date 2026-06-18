"use client";

import React, { useState, useMemo, useEffect } from 'react';
import { NavBar } from '@/components/NavBar';
import { LogoBanner } from '@/components/LogoBanner';
import { AppMenu } from '@/components/AppMenu';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { getWeeksInYear } from '@/lib/kpi-types';
import { getAvailableArticleWeeks, getArticleWeekData } from '@/lib/article-storage';
import { getAvailableDervingWeeks, getDervingWeek, enrichDervingArticles } from '@/lib/derving-storage';
import { getMeta, setTags, addTag } from '@/lib/article-meta-storage';
import { useArticleMetaFile, matchesArticleFilter } from '@/lib/use-article-meta';
import { 
  SlidersHorizontal, Star, Search, ArrowUpDown, ArrowUp, ArrowDown, AlertTriangle, Euro, Percent, Package, TrendingUp, TrendingDown, CircleDot
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { ArticleFilterBar } from '@/components/ArticleFilterBar';
import { CompositeSparkline } from '@/components/CompositeSparkline';
import { DervingPeriodeDetail } from '@/components/DervingPeriodeDetail';
import { ScatterChart, Scatter, XAxis, YAxis, ZAxis, CartesianGrid, Tooltip as RechartsTooltip, Legend, ResponsiveContainer } from 'recharts';

type SortField = 'artikelNr' | 'omschrijving' | 'merk' | `p${number}_omzet` | `p${number}_derving` | `p${number}_pct`;
type SortDir = 'asc' | 'desc';

const GROUP_COLORS: Record<string, string> = {
  'AGF DC': 'hsl(220 70% 45%)',
  'Maaltijden DC': 'hsl(160 60% 42%)',
  'Heemskerk': 'hsl(35 90% 55%)',
  'Fruity Pack': 'hsl(350 65% 55%)',
  'Extern': 'hsl(280 55% 55%)',
  'Onbekend': 'hsl(220 10% 60%)',
};

type MetricKey = 'omzet' | 'derving' | 'pct' | 'salesQty';

const METRIC_LABELS: Record<MetricKey, string> = {
  omzet: "Omzet (€)",
  derving: "Derving (€)",
  pct: "Derving (%)",
  salesQty: "Verkoop Volume"
};

function subtractWeeks(year: number, week: number, n: number): { year: number; week: number } {
  let y = year;
  let w = week;
  for (let i = 0; i < n; i++) {
    w--;
    if (w < 1) {
      y--;
      w = getWeeksInYear(y);
    }
  }
  return { year: y, week: w };
}

export default function DervingPeriode() {
  const [weeksPerPeriod, setWeeksPerPeriod] = useState<number>(4);
  const [numPeriods, setNumPeriods] = useState<number>(1);
  const [searchTerm, setSearchTerm] = useState('');
  const [bgFilter, setBgFilter] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [topperOnly, setTopperOnly] = useState(false);
  const [filterDervingRise, setFilterDervingRise] = useState(false);
  const [filterSalesDrop, setFilterSalesDrop] = useState(false);
  const [minDervingPct, setMinDervingPct] = useState<number>(0);
  const [sortField, setSortField] = useState<SortField>(`p1_pct`);
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [refreshTick, setRefreshTick] = useState(0);
  const [selectedArticleNr, setSelectedArticleNr] = useState<string | null>(null);
  const [tooltipKey, setTooltipKey] = useState(0);

  // States voor de as-indeling van de bubble grafiek
  const [bubbleXKey, setBubbleXKey] = useState<MetricKey>('omzet');
  const [bubbleYKey, setBubbleYKey] = useState<MetricKey>('pct');
  const [bubbleZKey, setBubbleZKey] = useState<MetricKey>('derving');

  // State om bij te houden welke bestelgroepen verborgen zijn in de grafiek
  const [hiddenGroups, setHiddenGroups] = useState<Set<string>>(new Set());

  const metaFile = useArticleMetaFile();

  // Ensure "Derving topper" tag exists in global tags list
  useEffect(() => {
    addTag('Derving topper');
  }, []);

  // Get the most recent available week as reference anchor
  const availableWeeks = useMemo(() => {
    const aw = getAvailableArticleWeeks();
    const dw = getAvailableDervingWeeks();
    const combined = [...aw, ...dw];
    if (combined.length === 0) return null;
    combined.sort((a, b) => b.year !== a.year ? b.year - a.year : b.week - a.week);
    return combined[0];
  }, [refreshTick]);

  // Generate periods backward from the reference week
  const periods = useMemo(() => {
    if (!availableWeeks) return [];
    const list = [];
    let currentAnchor = { year: availableWeeks.year, week: availableWeeks.week };

    for (let p = 0; p < numPeriods; p++) {
      const weeksInPeriod: { year: number; week: number }[] = [];
      for (let w = 0; w < weeksPerPeriod; w++) {
        weeksInPeriod.push({ ...currentAnchor });
        currentAnchor = subtractWeeks(currentAnchor.year, currentAnchor.week, 1);
      }
      weeksInPeriod.reverse(); // oldest week first in range
      const startWeek = weeksInPeriod[0];
      const endWeek = weeksInPeriod[weeksInPeriod.length - 1];
      const label = weeksPerPeriod === 1 
        ? `W${startWeek.week}` 
        : `W${startWeek.week}-${endWeek.week}`;
      
      list.push({
        index: p + 1,
        label,
        weeks: weeksInPeriod,
      });
    }
    return list;
  }, [availableWeeks, weeksPerPeriod, numPeriods]);

  // Flattened chronological list of all weeks in the selected range (oldest to newest)
  const allRangeWeeks = useMemo(() => {
    const list: { year: number; week: number; label: string }[] = [];
    const chronPeriods = [...periods].reverse(); // Reverse so P_N (oldest) comes first
    chronPeriods.forEach(p => {
      p.weeks.forEach(w => {
        list.push({ year: w.year, week: w.week, label: `${w.year}-W${String(w.week).padStart(2, '0')}` });
      });
    });
    return list;
  }, [periods]);

  // Aggregate sales and waste data over the periods
  const processedArticles = useMemo(() => {
    if (periods.length === 0) return [];

    const weekKey = (w: { year: number, week: number }) => `${w.year}-W${String(w.week).padStart(2, '0')}`;
    const weekIndices = new Map(allRangeWeeks.map((w, idx) => [weekKey(w), idx]));

    const map = new Map<string, {
      artikelNr: string;
      omschrijving: string;
      inhoud: string;
      isWeighed: boolean;
      periods: { omzet: number; derving: number; pct: number }[];
      weeklyData: { omzet: number; derving: number; salesQty: number }[];
    }>();

    periods.forEach((period, pIdx) => {
      period.weeks.forEach(w => {
        const salesData = getArticleWeekData(w.year, w.week);
        const dervData = getDervingWeek(w.year, w.week);
        const wIdx = weekIndices.get(weekKey(w));

        if (salesData) {
          salesData.articles.forEach(art => {
            if (!map.has(art.artikelNr)) {
              map.set(art.artikelNr, {
                artikelNr: art.artikelNr,
                omschrijving: art.omschrijving,
                inhoud: art.inhoud,
                isWeighed: art.isWeighed,
                periods: Array.from({ length: numPeriods }, () => ({ omzet: 0, derving: 0, pct: 0 })),
                weeklyData: Array.from({ length: allRangeWeeks.length }, () => ({ omzet: 0, derving: 0, salesQty: 0 }))
              });
            }
            const entry = map.get(art.artikelNr)!;
            entry.periods[pIdx].omzet += art.totaalOmzet;
            if (wIdx !== undefined) {
              entry.weeklyData[wIdx].omzet += art.totaalOmzet;
              entry.weeklyData[wIdx].salesQty += art.totaalAantal;
            }
            if (art.isWeighed) {
              entry.isWeighed = true;
            }
            if (!entry.omschrijving && art.omschrijving) {
              entry.omschrijving = art.omschrijving;
            }
            if (!entry.inhoud && art.inhoud) {
              entry.inhoud = art.inhoud;
            }
          });
        }

        if (dervData) {
          const enriched = enrichDervingArticles(w.year, w.week, dervData.articles);
          enriched.forEach(art => {
            if (!map.has(art.artikelNr)) {
              map.set(art.artikelNr, {
                artikelNr: art.artikelNr,
                omschrijving: art.omschrijving,
                inhoud: art.inhoud,
                isWeighed: false,
                periods: Array.from({ length: numPeriods }, () => ({ omzet: 0, derving: 0, pct: 0 })),
                weeklyData: Array.from({ length: allRangeWeeks.length }, () => ({ omzet: 0, derving: 0, salesQty: 0 }))
              });
            }
            const entry = map.get(art.artikelNr)!;
            entry.periods[pIdx].derving += art.totaalDervingExclBtw;
            if (wIdx !== undefined) {
              entry.weeklyData[wIdx].derving += art.totaalDervingExclBtw;
            }
            if (!entry.omschrijving && art.omschrijving) {
              entry.omschrijving = art.omschrijving;
            }
            if (!entry.inhoud && art.inhoud) {
              entry.inhoud = art.inhoud;
            }
          });
        }
      });
    });

    // Calculate percentages
    map.forEach(entry => {
      entry.periods.forEach(p => {
        p.pct = p.omzet > 0 
          ? (p.derving / p.omzet) * 100 
          : (p.derving > 0 ? 100 : 0);
      });
    });

    // Convert map to array and apply filters
    let list = Array.from(map.values()).map(a => {
      const ov = metaFile.meta[a.artikelNr]?.naamOverride;
      const wData = a.weeklyData;
      const len = wData.length;
      const inlineDervingRise = len >= 3 && wData[len-1].derving > wData[len-2].derving && wData[len-2].derving > wData[len-3].derving;
      const inlineSalesDrop = len >= 3 && wData[len-1].salesQty < wData[len-2].salesQty && wData[len-2].salesQty < wData[len-3].salesQty;

      return { 
        ...a, 
        omschrijving: ov || a.omschrijving,
        inlineDervingRise,
        inlineSalesDrop
      };
    });

    // Apply filters
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      list = list.filter(a => 
        a.omschrijving.toLowerCase().includes(term) || 
        a.artikelNr.toLowerCase().includes(term)
      );
    }

    if (bgFilter || tagFilter) {
      list = list.filter(a => matchesArticleFilter(a.artikelNr, metaFile.meta, bgFilter, tagFilter));
    }

    if (topperOnly) {
      list = list.filter(a => metaFile.meta[a.artikelNr]?.tags?.includes('Derving topper'));
    }

    if (filterDervingRise) {
      list = list.filter(a => a.inlineDervingRise);
    }

    if (filterSalesDrop) {
      list = list.filter(a => a.inlineSalesDrop);
    }

    if (minDervingPct > 0) {
      list = list.filter(a => a.periods.some(p => p.pct >= minDervingPct));
    }

    // Sort the list
    list.sort((a, b) => {
      let va: any;
      let vb: any;

      if (sortField === 'artikelNr') {
        va = a.artikelNr;
        vb = b.artikelNr;
      } else if (sortField === 'omschrijving') {
        const nameA = metaFile.meta[a.artikelNr]?.naamOverride || a.omschrijving || '';
        const nameB = metaFile.meta[b.artikelNr]?.naamOverride || b.omschrijving || '';
        va = nameA;
        vb = nameB;
      } else {
        const match = sortField.match(/^p(\d+)_(omzet|derving|pct)$/);
        if (match) {
          const pIdx = parseInt(match[1]) - 1;
          const metric = match[2];
          const pDataA = a.periods[pIdx];
          const pDataB = b.periods[pIdx];

          if (metric === 'omzet') {
            va = pDataA?.omzet ?? 0;
            vb = pDataB?.omzet ?? 0;
          } else if (metric === 'derving') {
            va = pDataA?.derving ?? 0;
            vb = pDataB?.derving ?? 0;
          } else {
            va = pDataA?.pct ?? 0;
            vb = pDataB?.pct ?? 0;
          }
        } else {
          va = 0;
          vb = 0;
        }
      }

      if (typeof va === 'string') {
        const cmp = va.localeCompare(vb);
        return sortDir === 'asc' ? cmp : -cmp;
      }
      return sortDir === 'asc' ? va - vb : vb - va;
    });

    return list;
  }, [periods, numPeriods, searchTerm, bgFilter, tagFilter, topperOnly, filterDervingRise, filterSalesDrop, minDervingPct, sortField, sortDir, metaFile, allRangeWeeks]);

  // Bubble chart dataset mapping based on current filtered table results
  const bubbleChartDataByGroup = useMemo(() => {
    const dataPoints = processedArticles.map(art => {
      const m = metaFile.meta[art.artikelNr];
      const group = m?.bestelgroep || 'Onbekend';
      
      // Sum values across all active periods for this chart
      const totalDerving = art.periods.reduce((sum, p) => sum + p.derving, 0);
      const totalOmzet = art.periods.reduce((sum, p) => sum + p.omzet, 0);
      const avgPct = totalOmzet > 0 ? (totalDerving / totalOmzet) * 100 : (totalDerving > 0 ? 100 : 0);
      const totalQty = art.weeklyData.reduce((sum, d) => sum + d.salesQty, 0);

      return {
        artikelNr: art.artikelNr,
        omschrijving: art.omschrijving,
        group,
        omzet: Math.round(totalOmzet),
        derving: Math.round(totalDerving),
        pct: parseFloat(avgPct.toFixed(2)),
        salesQty: Math.round(totalQty)
      };
    }).filter(d => d.derving > 0 || d.omzet > 0);

    // Group the points by Bestelgroep to allow custom coloring & legends
    const groups: Record<string, typeof dataPoints> = {};
    dataPoints.forEach(p => {
      if (!groups[p.group]) groups[p.group] = [];
      groups[p.group].push(p);
    });

    return groups;
  }, [processedArticles, metaFile]);

  // Flatten currently visible active points to calculate responsive domains
  const activeDataPoints = useMemo(() => {
    return Object.entries(bubbleChartDataByGroup)
      .filter(([group]) => !hiddenGroups.has(group))
      .flatMap(([_, points]) => points);
  }, [bubbleChartDataByGroup, hiddenGroups]);

  // Dynamically calculate tight, padded bounds for X and Y axes
  const xAxisDomain = useMemo(() => {
    if (activeDataPoints.length === 0) return [0, 100];
    const values = activeDataPoints.map(d => d[bubbleXKey]);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const diff = max - min;
    const padding = diff * 0.1 || (max * 0.05) || 10;
    return [Math.max(0, min - padding), max + padding];
  }, [activeDataPoints, bubbleXKey]);

  const yAxisDomain = useMemo(() => {
    if (activeDataPoints.length === 0) return [0, 100];
    const values = activeDataPoints.map(d => d[bubbleYKey]);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const diff = max - min;
    const padding = diff * 0.1 || (max * 0.05) || 5;
    return [Math.max(0, min - padding), max + padding];
  }, [activeDataPoints, bubbleYKey]);

  // Handle setting/unsetting "Derving topper" tag
  const toggleTopper = (artikelNr: string) => {
    const meta = getMeta(artikelNr);
    const currentTags = meta?.tags || [];
    const isTopper = currentTags.includes('Derving topper');
    const nextTags = isTopper 
      ? currentTags.filter(t => t !== 'Derving topper')
      : [...currentTags, 'Derving topper'];
    setTags(artikelNr, nextTags);
    setRefreshTick(t => t + 1);
  };

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDir('desc');
    }
  };

  const SortIcon = ({ field }: { field: SortField }) => {
    if (sortField !== field) return <ArrowUpDown className="h-3 w-3 opacity-30" />;
    return sortDir === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />;
  };

  const getPctColorClass = (pct: number) => {
    if (pct === 0) return '';
    if (pct >= 100) {
      return 'bg-purple-100 text-purple-900 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 font-bold';
    }
    if (pct >= 75) {
      return 'bg-red-100 text-red-900 border-red-200 dark:bg-red-950/60 dark:text-red-300 font-bold';
    }
    if (pct >= 50) {
      return 'bg-orange-100 text-orange-900 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 font-bold';
    }
    if (pct >= 25) {
      return 'bg-yellow-100 text-yellow-900 border-yellow-200 dark:bg-yellow-950/60 dark:text-yellow-300 font-bold';
    }
    return '';
  };

  const formatEuro = (v: number) => {
    if (v === 0) return '-';
    return `€${v.toFixed(2).replace('.', ',')}`;
  };

  const formatPct = (v: number) => {
    if (v === 0) return '-';
    if (v >= 9999) return '100%+';
    return `${v.toFixed(1).replace('.', ',')}%`;
  };

  // Helper om de assen in de bubble grafiek correct op te maken
  const formatAxisLabel = (value: number, metric: MetricKey) => {
    if (metric === 'omzet' || metric === 'derving') {
      return `€${value >= 1000 ? `${Math.round(value / 1000)}k` : Math.round(value)}`;
    }
    if (metric === 'pct') {
      return `${Math.round(value)}%`;
    }
    return Math.round(value).toLocaleString('nl-NL');
  };

  // Helper om waardes in tooltips van de bubble grafiek te tonen
  const formatTooltipValue = (value: number, metric: MetricKey) => {
    if (metric === 'omzet' || metric === 'derving') {
      return `€${value.toLocaleString('nl-NL')}`;
    }
    if (metric === 'pct') {
      return `${value}%`;
    }
    return Math.round(value).toLocaleString('nl-NL');
  };

  // Legenda klik-handler om weergave in grafiek in/uit te schakelen
  const handleLegendClick = (props: any) => {
    const { value } = props;
    setHiddenGroups(prev => {
      const next = new Set(prev);
      if (next.has(value)) {
        next.delete(value);
      } else {
        next.add(value);
      }
      return next;
    });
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

  // Find currently selected article data
  const selectedArticle = useMemo(() => {
    if (!selectedArticleNr) return null;
    return processedArticles.find(a => a.artikelNr === selectedArticleNr) || null;
  }, [selectedArticleNr, processedArticles]);

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <LogoBanner />
        <div className="container mx-auto px-4 py-2 flex items-center justify-between">
          <NavBar />
          <AppMenu />
        </div>
      </header>

      <main className="max-w-[1400px] mx-auto p-4 space-y-4">
        {/* Page title */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-black flex items-center gap-2">
              <SlidersHorizontal className="h-5 w-5 text-primary" />
              Derving per Periode
            </h1>
            <p className="text-xs text-muted-foreground">
              Analyseer prestaties en derving van artikelen over flexibele periodes en beheer je toppers.
            </p>
          </div>
          {availableWeeks && (
            <Badge variant="outline" className="h-6 text-[10px] w-fit font-bold uppercase tracking-wider">
              Analyse vanaf: {availableWeeks.year} W{availableWeeks.week}
            </Badge>
          )}
        </div>

        {/* Period Sliders Control Card */}
        <Card className="border shadow-none">
          <CardHeader className="py-2 px-4 bg-muted/20 border-b">
            <CardTitle className="text-xs font-bold uppercase tracking-wider flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-primary" /> Periode Instellingen
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <div className="flex justify-between text-xs font-bold">
                <span>Weken per periode:</span>
                <span className="text-primary font-mono">{weeksPerPeriod} weken</span>
              </div>
              <Slider 
                min={1} 
                max={12} 
                step={1} 
                value={[weeksPerPeriod]} 
                onValueChange={(val) => setWeeksPerPeriod(val[0])} 
              />
              <p className="text-[10px] text-muted-foreground">De lengte van elke afzonderlijke periode.</p>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-xs font-bold">
                <span>Aantal periodes:</span>
                <span className="text-primary font-mono">{numPeriods} periodes</span>
              </div>
              <Slider 
                min={1} 
                max={6} 
                step={1} 
                value={[numPeriods]} 
                onValueChange={(val) => setNumPeriods(val[0])} 
              />
              <p className="text-[10px] text-muted-foreground">Hoeveel periodes terug je wilt vergelijken.</p>
            </div>
          </CardContent>
          {periods.length > 0 && (
            <div className="bg-muted/10 px-4 py-2 text-[11px] border-t flex flex-wrap gap-2 text-muted-foreground font-medium">
              <span>Totaal bereik: <strong className="text-foreground font-bold">{weeksPerPeriod * numPeriods} weken</strong>.</span>
              <span>Gevolgde periodes:</span>
              {periods.map(p => (
                <Badge key={p.index} variant="secondary" className="h-5 text-[9px] font-bold">
                  P{p.index}: {p.label}
                </Badge>
              ))}
            </div>
          )}
        </Card>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-4 bg-card p-3 rounded-lg border">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="absolute left-2 top-2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder="Zoek artikelnummer of productnaam…"
              className="h-8 pl-8 text-xs"
            />
          </div>

          <ArticleFilterBar
            bestelgroep={bgFilter}
            tag={tagFilter}
            onChange={c => {
              if (c.bestelgroep !== undefined) setBgFilter(c.bestelgroep);
              if (c.tag !== undefined) setTagFilter(c.tag);
            }}
          />

          <div className="flex flex-wrap items-center gap-4 border-l pl-4 border-muted">
            <div className="flex items-center space-x-2">
              <Checkbox 
                id="dervingRise" 
                checked={filterDervingRise} 
                onCheckedChange={(checked) => setFilterDervingRise(!!checked)}
              />
              <Label htmlFor="dervingRise" className="text-xs font-semibold flex items-center gap-1 cursor-pointer">
                <AlertTriangle className="h-3.5 w-3.5 text-red-500" />
                Stijgende derving (3 wkn)
              </Label>
            </div>

            <div className="flex items-center space-x-2">
              <Checkbox 
                id="salesDrop" 
                checked={filterSalesDrop} 
                onCheckedChange={(checked) => setFilterSalesDrop(!!checked)}
              />
              <Label htmlFor="salesDrop" className="text-xs font-semibold flex items-center gap-1 cursor-pointer">
                <TrendingDown className="h-3.5 w-3.5 text-orange-500" />
                Dalende afzet (3 wkn)
              </Label>
            </div>
          </div>

          <Button
            size="sm"
            variant={topperOnly ? "default" : "outline"}
            className={cn(
              "h-8 text-xs font-bold gap-1.5 ml-auto",
              topperOnly && "bg-amber-500 hover:bg-amber-600 text-white"
            )}
            onClick={() => setTopperOnly(!topperOnly)}
          >
            <Star className={cn("h-3.5 w-3.5", topperOnly ? "fill-white text-white" : "text-amber-500")} />
            Alleen Toppers
          </Button>
        </div>

        {/* Selected Article Detail Panel (expanded from list click) */}
        {selectedArticle && (
          <DervingPeriodeDetail 
            article={selectedArticle}
            weeks={allRangeWeeks}
            onClose={() => setSelectedArticleNr(null)}
          />
        )}

        {/* Legend & Minimum Derving Percentage Filter */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-3 bg-muted/20 rounded-lg border text-[10px] font-medium text-muted-foreground">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-bold text-foreground">Derving legenda:</span>
            <div className="flex items-center gap-1"><span className="w-3 h-3 bg-yellow-100 border border-yellow-200 rounded-sm" /> {">25%"}</div>
            <div className="flex items-center gap-1"><span className="w-3 h-3 bg-orange-100 border border-orange-200 rounded-sm" /> {">50%"}</div>
            <div className="flex items-center gap-1"><span className="w-3 h-3 bg-red-100 border border-red-200 rounded-sm" /> {">75%"}</div>
            <div className="flex items-center gap-1"><span className="w-3 h-3 bg-purple-100 border border-purple-200 rounded-sm" /> {">100%"}</div>
          </div>
          <div className="flex items-center gap-3 min-w-[250px] w-full md:w-auto">
            <span className="font-bold text-foreground whitespace-nowrap">Min. derving %:</span>
            <Slider
              min={0}
              max={100}
              step={5}
              value={[minDervingPct]}
              onValueChange={(val) => setMinDervingPct(val[0])}
              className="flex-1"
            />
            <span className="font-mono font-bold text-primary min-w-[35px] text-right">{minDervingPct}%</span>
          </div>
        </div>

        {/* Aggregated Articles Table */}
        <Card className="border shadow-none">
          <CardContent className="p-0">
            <div className="overflow-x-auto max-h-[70vh]">
              <table className="w-full text-[11px] border-collapse relative">
                <thead>
                  {/* Top Header Group */}
                  <tr className="bg-muted/50 border-b">
                    <th className="sticky left-0 top-0 z-50 bg-card border-b border-r px-2 py-2 text-left font-bold w-[75px]">
                      Artikel
                    </th>
                    <th className="sticky left-[75px] top-0 z-50 bg-card border-b border-r px-2 py-2 text-left font-bold min-w-[150px]">
                      Omschrijving
                    </th>
                    <th className="sticky top-0 z-40 bg-card border-b border-r px-2 py-2 text-center font-bold w-[110px]">
                      Trend
                    </th>
                    {periods.map(p => (
                      <th 
                        key={p.index} 
                        colSpan={3} 
                        className="text-center font-black uppercase tracking-wider py-1.5 border-b border-r bg-muted/80"
                      >
                        Periode {p.index} ({p.label})
                      </th>
                    ))}
                  </tr>
                  {/* Sub Header Group */}
                  <tr className="bg-card text-[10px] text-muted-foreground border-b sticky top-[33px] z-40">
                    <th className="sticky left-0 bg-card border-b border-r px-2 py-1"></th>
                    <th className="sticky left-[75px] bg-card border-b border-r px-2 py-1"></th>
                    <th className="sticky bg-card border-b border-r px-2 py-1"></th>
                    {periods.map(p => (
                      <React.Fragment key={p.index}>
                        <th 
                          className="px-1.5 py-1 text-right border-b font-bold cursor-pointer hover:bg-muted/20"
                          onClick={() => toggleSort(`p${p.index}_omzet`)}
                        >
                          <span className="flex items-center justify-end gap-0.5">Omzet <SortIcon field={`p${p.index}_omzet`} /></span>
                        </th>
                        <th 
                          className="px-1.5 py-1 text-right border-l border-b font-bold cursor-pointer hover:bg-muted/20"
                          onClick={() => toggleSort(`p${p.index}_derving`)}
                        >
                          <span className="flex items-center justify-end gap-0.5">Derving <SortIcon field={`p${p.index}_derving`} /></span>
                        </th>
                        <th 
                          className="px-1.5 py-1 text-right border-l border-r border-b font-bold cursor-pointer hover:bg-muted/20"
                          onClick={() => toggleSort(`p${p.index}_pct`)}
                        >
                          <span className="flex items-center justify-end gap-0.5">Derv % <SortIcon field={`p${p.index}_pct`} /></span>
                        </th>
                      </React.Fragment>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {processedArticles.map(art => {
                    const isTopper = metaFile.meta[art.artikelNr]?.tags?.includes('Derving topper') || false;
                    const bestelgroep = metaFile.meta[art.artikelNr]?.bestelgroep;
                    
                    const inlineDervingRise = art.inlineDervingRise;
                    const inlineSalesDrop = art.inlineSalesDrop;

                    return (
                      <tr 
                        key={art.artikelNr} 
                        className={cn(
                          "border-b hover:bg-muted/30 transition-colors cursor-pointer",
                          isTopper && "bg-amber-50/20",
                          selectedArticleNr === art.artikelNr && "bg-primary/5 font-semibold"
                        )}
                        onClick={() => setSelectedArticleNr(art.artikelNr === selectedArticleNr ? null : art.artikelNr)}
                      >
                        {/* Sticky Article ID column */}
                        <td className="sticky left-0 bg-card z-30 border-r px-2 py-1.5 font-mono text-[10px] text-muted-foreground flex items-center gap-1 h-full align-middle">
                          <button 
                            onClick={(e) => { e.stopPropagation(); toggleTopper(art.artikelNr); }}
                            className="focus:outline-none"
                            title={isTopper ? "Derving topper deactiveren" : "Markeer als derving topper"}
                          >
                            <Star className={cn(
                              "h-3.5 w-3.5 transition-all hover:scale-110", 
                              isTopper ? "fill-amber-400 text-amber-500" : "text-slate-300 hover:text-amber-400"
                            )} />
                          </button>
                          <span>{art.artikelNr}</span>
                        </td>

                        {/* Sticky Description column */}
                        <td className="sticky left-[75px] bg-card z-30 border-r px-2 py-1.5 font-medium min-w-[150px] max-w-[200px] truncate leading-tight">
                          <div className="flex flex-col">
                            <span className="truncate font-semibold text-foreground flex items-center gap-1">
                              {art.omschrijving}
                              {inlineDervingRise && <span title="Al 3 weken stijgende derving!"><AlertTriangle className="h-3 w-3 text-red-500 shrink-0" /></span>}
                              {inlineSalesDrop && <span title="Al 3 weken dalende verkoop!"><TrendingDown className="h-3 w-3 text-orange-500 shrink-0" /></span>}
                            </span>
                            <span className="text-[9px] text-muted-foreground truncate font-normal">
                              {bestelgroep && <span className="text-primary font-medium mr-1">{bestelgroep}</span>}
                              {art.inhoud}
                            </span>
                          </div>
                        </td>

                        {/* Sparkline Column */}
                        <td className="border-r px-2 py-1.5 align-middle text-center">
                          <div className="inline-flex items-center justify-center bg-muted/5 p-1 rounded border border-muted/20">
                            <CompositeSparkline data={art.weeklyData} />
                          </div>
                        </td>

                        {/* Period Columns */}
                        {periods.map(p => {
                          const pData = art.periods[p.index - 1] || { omzet: 0, derving: 0, pct: 0 };
                          const colorClass = getPctColorClass(pData.pct);
                          return (
                            <React.Fragment key={p.index}>
                              <td className="px-1.5 py-1.5 text-right font-mono tabular-nums">
                                {formatEuro(pData.omzet)}
                              </td>
                              <td className="px-1.5 py-1.5 text-right font-mono tabular-nums border-l">
                                {formatEuro(pData.derving)}
                              </td>
                              <td className={cn(
                                "px-1.5 py-1.5 text-right font-mono tabular-nums border-l border-r transition-all duration-200",
                                colorClass
                              )}>
                                {formatPct(pData.pct)}
                              </td>
                            </React.Fragment>
                          );
                        })}
                      </tr>
                    );
                  })}

                  {processedArticles.length === 0 && (
                    <tr>
                      <td colSpan={3 + numPeriods * 3} className="text-center py-12 text-xs text-muted-foreground">
                        Geen artikelen gevonden die aan de filters voldoen.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        {/* Visual Bubble Matrix Outlier Chart */}
        {processedArticles.length > 0 && (
          <Card className="border shadow-none">
            <CardHeader className="py-2.5 px-4 bg-muted/20 border-b">
              <CardTitle className="text-xs font-bold uppercase tracking-wider flex items-center gap-2">
                <CircleDot className="h-4 w-4 text-primary" /> Matrix-analyse: Assen & Bel-grootte Instelbaar (Kruistabel)
              </CardTitle>
              <CardDescription className="text-[10px]">
                Elke bubble is een artikel uit de bovenstaande lijst. Gebruik de selectiemenu's hieronder om dynamisch in te stellen welke meetwaarden op de assen worden geprojecteerd en de grootte bepalen. Klik op een bestelgroep in de legenda om deze te tonen of te verbergen. De assen schalen nu automatisch responsief mee.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 pt-4">
              <div className="h-96 px-2 pb-2">
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart margin={{ top: 10, right: 30, bottom: 20, left: -10 }}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={true} strokeOpacity={0.3} />
                    <XAxis 
                      type="number" 
                      dataKey={bubbleXKey} 
                      name={METRIC_LABELS[bubbleXKey]} 
                      fontSize={9} 
                      domain={xAxisDomain}
                      allowDataOverflow={true}
                      allowDecimals={false}
                      tickFormatter={v => formatAxisLabel(v, bubbleXKey)}
                      label={{ value: METRIC_LABELS[bubbleXKey], position: 'bottom', fontSize: 10, offset: 0 }}
                    />
                    <YAxis 
                      type="number" 
                      dataKey={bubbleYKey} 
                      name={METRIC_LABELS[bubbleYKey]} 
                      fontSize={9}
                      domain={yAxisDomain}
                      allowDataOverflow={true}
                      allowDecimals={false}
                      tickFormatter={v => formatAxisLabel(v, bubbleYKey)}
                      label={{ value: METRIC_LABELS[bubbleYKey], angle: -90, position: 'insideLeft', fontSize: 10, offset: 5 }}
                    />
                    <ZAxis 
                      type="number" 
                      dataKey={bubbleZKey} 
                      range={[40, 600]} 
                      name={METRIC_LABELS[bubbleZKey]} 
                    />
                    <RechartsTooltip 
                      cursor={{ strokeDasharray: '3 3' }}
                      contentStyle={{ fontSize: '10px', borderRadius: '8px', pointerEvents: 'auto' }}
                      labelFormatter={() => ''}
                      content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                          const data = payload[0].payload;
                          const closeTooltip = () => {
                            const wrapper = document.querySelector('.recharts-tooltip-wrapper');
                            if (wrapper) {
                              (wrapper as HTMLElement).style.display = 'none';
                            }
                          };
                          return (
                            <div className="bg-background p-2 rounded-lg border shadow-md space-y-0.5 text-[10px] font-sans relative min-w-[180px]">
                              <button
                                onClick={(e) => { e.stopPropagation(); closeTooltip(); }}
                                className="absolute top-1 right-1 h-5 w-5 flex items-center justify-center rounded-full hover:bg-muted transition-colors"
                                title="Sluiten"
                              >
                                <span className="text-xs leading-none">&times;</span>
                              </button>
                              <p className="font-bold text-foreground pr-5 leading-tight">{data.omschrijving}</p>
                              <p className="text-[9px] text-muted-foreground">Artikel: {data.artikelNr}</p>
                              <div className="h-px bg-border my-1" />
                              <div className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-px leading-tight">
                                <span className="text-muted-foreground">Bestelgroep:</span>
                                <span className="font-semibold text-right text-primary">{data.group}</span>
                                
                                <span className="text-muted-foreground">{METRIC_LABELS[bubbleXKey]} (X):</span>
                                <span className="font-semibold text-right">{formatTooltipValue(data[bubbleXKey], bubbleXKey)}</span>
                                
                                <span className="text-muted-foreground">{METRIC_LABELS[bubbleYKey]} (Y):</span>
                                <span className="font-semibold text-right text-destructive">{formatTooltipValue(data[bubbleYKey], bubbleYKey)}</span>
                                
                                <span className="text-muted-foreground">{METRIC_LABELS[bubbleZKey]} (Grootte):</span>
                                <span className="font-bold text-right text-destructive">{formatTooltipValue(data[bubbleZKey], bubbleZKey)}</span>
                              </div>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Legend 
                      iconType="circle" 
                      verticalAlign="top" 
                      height={36} 
                      onClick={handleLegendClick}
                      formatter={legendFormatter}
                      wrapperStyle={{ fontSize: '10px', paddingBottom: '10px' }} 
                    />
                    {Object.entries(bubbleChartDataByGroup).map(([group, points]) => (
                      <Scatter 
                        key={group} 
                        name={group} 
                        data={points} 
                        fill={GROUP_COLORS[group] || 'hsl(220 10% 60%)'} 
                        onClick={(data) => setSelectedArticleNr(data.artikelNr === selectedArticleNr ? null : data.artikelNr)}
                        className="cursor-pointer"
                        hide={hiddenGroups.has(group)}
                      />
                    ))}
                  </ScatterChart>
                </ResponsiveContainer>
              </div>

              {/* Instellingen paneel onder de grafiek */}
              <div className="border-t pt-4 grid grid-cols-1 sm:grid-cols-3 gap-4 bg-muted/10 p-3 rounded-lg border border-dashed">
                <div className="space-y-1">
                  <Label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">X-as waarde (horizontaal)</Label>
                  <Select value={bubbleXKey} onValueChange={v => setBubbleXKey(v as MetricKey)}>
                    <SelectTrigger className="h-8 text-xs bg-background">
                      <SelectValue placeholder="Kies meetwaarde" />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(METRIC_LABELS).map(([k, label]) => (
                        <SelectItem key={k} value={k}>{label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Y-as waarde (verticaal)</Label>
                  <Select value={bubbleYKey} onValueChange={v => setBubbleYKey(v as MetricKey)}>
                    <SelectTrigger className="h-8 text-xs bg-background">
                      <SelectValue placeholder="Kies meetwaarde" />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(METRIC_LABELS).map(([k, label]) => (
                        <SelectItem key={k} value={k}>{label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Grootte van de bel (Z)</Label>
                  <Select value={bubbleZKey} onValueChange={v => setBubbleZKey(v as MetricKey)}>
                    <SelectTrigger className="h-8 text-xs bg-background">
                      <SelectValue placeholder="Kies meetwaarde" />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(METRIC_LABELS).map(([k, label]) => (
                        <SelectItem key={k} value={k}>{label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
}