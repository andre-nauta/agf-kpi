"use client";

import { useState, useMemo, useEffect } from 'react';
import { Header } from '@/components/Header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ArrowUpDown, ArrowUp, ArrowDown, BarChart3, Package, Weight, TrendingUp, TrendingDown, Flame, Euro, ChevronDown, ChevronUp, ShoppingCart, Link2 } from 'lucide-react';
import { getAvailableArticleWeeks, getArticleWeekData } from '@/lib/article-storage';
import { WeekArticleData, ArticleRow, SALE_DAYS, SALE_DAY_LABELS, SaleDay } from '@/lib/article-types';
import { getWeeksInYear } from '@/lib/kpi-types';
import { WeeklyHistoryGrid } from '@/components/WeeklyHistoryGrid';
import { WeeklyHistoryTable } from '@/components/WeeklyHistoryTable';
import { ArticleFilterBar } from '@/components/ArticleFilterBar';
import ArticleMoversCard from '@/components/ArticleMoversCard';
import { useArticleMetaFile, matchesArticleFilter } from '@/lib/use-article-meta';
import { getArtikelActieType } from '@/lib/article-utils';
import { OosIcon } from '@/components/oos-visuals';
import { getMergedWeekArticleData, findMergedArticleRow, findExactArticleRow, getArtikelGroep, resolveArtikelNr } from '@/lib/article-links';
import { getOosRecord, oosStatusLabel } from '@/lib/oos-storage';
import type { ActieType } from '@/lib/article-types';
import { BarChart, Bar, ComposedChart, Line, XAxis, YAxis, CartesianGrid, Customized, ResponsiveContainer, Tooltip, Legend } from 'recharts';
import { WeekBoundaryLines } from '@/components/WeekReferenceLines';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { cn } from '@/lib/utils';

// Import weather utilities
import { getDateFromWeekAndDay } from '@/lib/weather-service';
import { getWeatherForDate } from '@/lib/weather-storage';
import { getTemperatureColor, getContrastColor } from '@/lib/weather-colors-storage';
import { getWmoDetails, AVAILABLE_WEATHER_ICONS } from '@/lib/weather-wmo-storage';

type SortField = 'artikelNr' | 'omschrijving' | 'merk' | 'totaalAantal' | 'diffPct' | 'totaalOmzet' | 'prijs' | 'gemPrijs' | SortDayField;
type SortDayField = `dag_${'maandag' | 'dinsdag' | 'woensdag' | 'donderdag' | 'vrijdag' | 'zaterdag' | 'zondag'}`;
type SortDir = 'asc' | 'desc';

function fmtNum(n: number, isWeighed: boolean) {
  if (n === 0) return '-';
  if (isWeighed) return n.toFixed(1);
  return String(Math.round(n));
}

function fmtEuro(n: number) {
  if (n === 0) return '-';
  return `€${n.toFixed(2).replace('.', ',')}`;
}

function fmtDiff(cur: number, prev: number, isWeighed: boolean) {
  const d = cur - prev;
  if (d === 0) return '-';
  const prefix = d > 0 ? '+' : '';
  if (isWeighed) return prefix + d.toFixed(1);
  return prefix + String(Math.round(d));
}

function formatEuroDec(n: number) {
  return `€${n.toFixed(2).replace('.', ',')}`;
}

function getActieStyling(actieType: ActieType): { rowBg: string; priceText: string; gemPrijsText: string; weekendOnly?: boolean } {
  switch (actieType) {
    case 'week':
      return { rowBg: 'bg-red-50 dark:bg-red-950/30', priceText: 'text-red-600 font-normal', gemPrijsText: 'text-red-600 font-bold' };
    case 'weekend':
      return { rowBg: 'bg-amber-50 dark:bg-amber-950/30', priceText: 'text-orange-600 font-normal', gemPrijsText: 'text-orange-600 font-bold', weekendOnly: true };
    case 'weekend-nieuwsbrief':
      return { rowBg: 'bg-blue-50 dark:bg-blue-950/30', priceText: 'text-blue-600 font-normal', gemPrijsText: 'text-blue-600 font-bold', weekendOnly: true };
    case 'eigen-actie':
      return { rowBg: 'bg-purple-50 dark:bg-purple-950/30', priceText: 'text-purple-600 font-normal', gemPrijsText: 'text-purple-600 font-bold' };
    default:
      return { rowBg: '', priceText: '', gemPrijsText: 'text-black' };
  }
}

function KpiCard({ label, icon: Icon, value, compareValue, unit, active, onClick, sharePercentage, isFiltered, noShare }: {
  label: string; icon: React.ElementType; value: number; compareValue?: number; unit: string;
  active?: boolean; onClick?: () => void;
  sharePercentage?: number; isFiltered?: boolean; noShare?: boolean;
}) {
  const hasCompare = compareValue !== undefined && compareValue > 0;
  const idx = hasCompare ? (value / compareValue!) * 100 : 0;
  const isUp = idx >= 100;
  const TrendIcon = isUp ? TrendingUp : TrendingDown;
  const trendColor = isUp ? 'text-accent' : 'text-destructive';
  const bgClass = !hasCompare ? '' : isUp ? 'bg-accent/5 border-accent/20' : 'bg-destructive/5 border-destructive/20';
  const d = hasCompare ? value - compareValue! : 0;
  
  const isEuro = unit === '€';
  const formattedValue = isEuro 
    ? value.toLocaleString('nl-NL', { style: 'currency', currency: 'EUR' })
    : value.toLocaleString('nl-NL', { maximumFractionDigits: unit === 'kg' ? 1 : 0 });

  return (
    <Card className={`relative overflow-hidden cursor-pointer transition-all ${bgClass} ${active ? 'ring-2 ring-primary bg-primary/5' : 'hover:bg-muted/50'}`} onClick={onClick}>
      <CardContent className="p-3">
        <div className="flex items-center justify-between mb-1">
          <div className="flex items-center gap-1">
            <Icon className="h-3 w-3 text-muted-foreground" />
            <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
          </div>
          {hasCompare && <TrendIcon className={`h-3.5 w-3.5 ${trendColor}`} />}
        </div>
        <div className="flex flex-col gap-1">
          <div className="flex items-baseline gap-1.5 flex-wrap">
            <p className="text-lg font-bold leading-tight">{formattedValue}</p>
            {!isEuro && <span className="text-[10px] text-muted-foreground">{unit}</span>}
            {!noShare && isFiltered && sharePercentage !== undefined && (
               <span className="text-[10px] font-bold text-primary bg-primary/10 px-1 rounded ml-auto">
                 {sharePercentage.toFixed(1)}% van tot.
               </span>
            )}
            {(noShare || !isFiltered) && hasCompare && <span className={`text-[10px] font-semibold ${trendColor} ml-auto`}>{((d / compareValue!) * 100).toFixed(1)}%</span>}
          </div>
        </div>
        {(noShare || !isFiltered) && hasCompare && (
          <div className="mt-1 flex gap-3 text-[10px] text-muted-foreground">
            <span>Vorig: {isEuro ? compareValue!.toLocaleString('nl-NL', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }) : compareValue!.toLocaleString('nl-NL', { maximumFractionDigits: unit === 'kg' ? 1 : 0 })}</span>
            <span className={trendColor}>{(d >= 0 ? '+' : '')}{isEuro ? d.toLocaleString('nl-NL', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }) : d.toLocaleString('nl-NL', { maximumFractionDigits: unit === 'kg' ? 1 : 0 })}</span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function Verkoop() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [selectedWeek, setSelectedWeek] = useState<string>('');
  const [compareWeek, setCompareWeek] = useState<string>('');
  const [weekData, setWeekData] = useState<WeekArticleData | null>(null);
  const [compareData, setCompareData] = useState<WeekArticleData | null>(null);
  const [metric, setMetric] = useState<'all' | 'stuks' | 'gewicht'>('all');
  const [actieFilter, setActieFilter] = useState<'all' | 'only' | 'exclude'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedArticleNr, setSelectedArticleNr] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  // Hoofdartikelen waarvan de gekoppelde nummers tijdelijk los worden getoond.
  const [uitgesplitst, setUitgesplitst] = useState<Set<string>>(new Set());
  const [bgFilter, setBgFilter] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [showCharts, setShowCharts] = useState(true);
  const [sortField, setSortField] = useState<SortField>('totaalAantal');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const metaFile = useArticleMetaFile();

  const availableWeeks = useMemo(() => getAvailableArticleWeeks().reverse(), [weekData, refreshTick]);

  useEffect(() => {
    const weeks = getAvailableArticleWeeks();
    if (weeks.length > 0 && !selectedWeek) {
      const last = weeks[weeks.length - 1];
      const key = `${last.year}-W${String(last.week).padStart(2, '0')}`;
      setSelectedWeek(key);
      setWeekData(getMergedWeekArticleData(last.year, last.week));
    }
  }, []);

  const handleSelectWeek = (key: string) => {
    setSelectedWeek(key);
    const [yearStr, weekStr] = key.split('-W');
    setWeekData(getMergedWeekArticleData(parseInt(yearStr), parseInt(weekStr)));
  };

  const handleSelectCompare = (key: string) => {
    if (key === 'none') { setCompareWeek(''); setCompareData(null); return; }
    setCompareWeek(key);
    const [yearStr, weekStr] = key.split('-W');
    setCompareData(getMergedWeekArticleData(parseInt(yearStr), parseInt(weekStr)));
  };

  const toggleSort = (field: SortField) => {
    if (sortField === field) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortField(field); setSortDir(field === 'omschrijving' || field === 'artikelNr' || field === 'merk' ? 'asc' : 'desc'); }
  };

  const SortIcon = ({ field }: { field: SortField }) => {
    if (sortField !== field) return <ArrowUpDown className="h-2.5 w-2.5 opacity-30" />;
    return sortDir === 'asc' ? <ArrowUp className="h-2.5 w-2.5" /> : <ArrowDown className="h-2.5 w-2.5" />;
  };

  const compareMap = useMemo(() => {
    if (!compareData) return null;
    const map = new Map<string, ArticleRow>();
    for (const a of compareData.articles) map.set(a.artikelNr, a);
    return map;
  }, [compareData]);

  const sortedArticles = useMemo(() => {
    if (!weekData) return [];
    // Gekoppelde nummers: standaard één samengevoegde rij; na klik op het
    // link-icoontje worden de losse artikelnummers getoond.
    let arr: (ArticleRow & { isDeelVan?: string })[] = [];
    for (const a of weekData.articles) {
      const root = resolveArtikelNr(a.artikelNr);
      const leden = getArtikelGroep(a.artikelNr).filter(n => n !== a.artikelNr);
      if (leden.length > 0 && uitgesplitst.has(root)) {
        const exact = getArticleWeekData(weekData.year, weekData.week)?.articles
          .filter(x => resolveArtikelNr(x.artikelNr) === root) ?? [];
        if (exact.length) {
          for (const x of exact) arr.push({ ...x, isDeelVan: root });
          continue;
        }
      }
      arr.push(a);
    }
    // naam-override
    arr = arr.map(a => {
      const ov = metaFile.meta[a.artikelNr]?.naamOverride;
      return ov ? { ...a, omschrijving: ov } : a;
    });
    if (bgFilter || tagFilter) {
      arr = arr.filter(a => matchesArticleFilter(a.artikelNr, metaFile.meta, bgFilter, tagFilter));
    }
    if (metric === 'stuks') arr = arr.filter(a => !a.isWeighed);
    else if (metric === 'gewicht') arr = arr.filter(a => a.isWeighed);
    
    // Actie filter logic - beide actie-types tellen als actie
    if (actieFilter === 'only') {
      arr = arr.filter(a => getArtikelActieType(a.artikelNr, weekData.year, weekData.week) !== 'none');
    } else if (actieFilter === 'exclude') {
      arr = arr.filter(a => getArtikelActieType(a.artikelNr, weekData.year, weekData.week) === 'none');
    }

    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      arr = arr.filter(a => a.omschrijving.toLowerCase().includes(term) || a.artikelNr.toLowerCase().includes(term));
    }
    arr.sort((a, b) => {
      let va: any, vb: any;
      if (sortField.startsWith('dag_')) {
        const day = sortField.replace('dag_', '') as any;
        va = a.dagen[day]?.aantal ?? 0; vb = b.dagen[day]?.aantal ?? 0;
      } else if (sortField === 'gemPrijs') {
        va = a.totaalAantal > 0 ? a.totaalOmzet / a.totaalAantal : 0;
        vb = b.totaalAantal > 0 ? b.totaalOmzet / b.totaalAantal : 0;
      } else if (sortField === 'diffPct' && compareMap) {
        const getDiffPct = (art: ArticleRow) => {
          const cmp = compareMap.get(art.artikelNr);
          if (!cmp || cmp.totaalAantal === 0) return -999999;
          return ((art.totaalAantal - cmp.totaalAantal) / cmp.totaalAantal) * 100;
        };
        va = getDiffPct(a);
        vb = getDiffPct(b);
      } else { va = (a as any)[sortField]; vb = (b as any)[sortField]; }
      if (typeof va === 'string') {
        const cmp = va.localeCompare(vb);
        return sortDir === 'asc' ? cmp : -cmp;
      }
      return sortDir === 'asc' ? va - vb : vb - va;
    });
    return arr;
  }, [weekData, sortField, sortDir, metric, actieFilter, searchTerm, bgFilter, tagFilter, metaFile, compareMap, uitgesplitst]);

  const globalTotals = useMemo(() => {
    if (!weekData) return { stuks: 0, gewicht: 0, actieStuks: 0, actieGewicht: 0, omzet: 0 };
    let stuks = 0, gewicht = 0, actieStuks = 0, actieGewicht = 0, omzet = 0;
    for (const a of weekData.articles) {
      const actieType = getArtikelActieType(a.artikelNr, weekData.year, weekData.week);
      const isActie = actieType !== 'none';
      if (a.isWeighed) { gewicht += a.totaalAantal; if (isActie) actieGewicht += a.totaalAantal; }
      else { stuks += a.totaalAantal; if (isActie) actieStuks += a.totaalAantal; }
      omzet += a.totaalOmzet;
    }
    return { stuks, gewicht, actieStuks, actieGewicht, omzet };
  }, [weekData]);

  const kpiTotals = useMemo(() => {
    if (!weekData) return { stuks: 0, gewicht: 0, actieStuks: 0, actieGewicht: 0, omzet: 0 };
    let stuks = 0, gewicht = 0, actieStuks = 0, actieGewicht = 0, omzet = 0;
    const filteredByMeta = weekData.articles.filter(a => matchesArticleFilter(a.artikelNr, metaFile.meta, bgFilter, tagFilter));
    for (const a of filteredByMeta) {
      const actieType = getArtikelActieType(a.artikelNr, weekData.year, weekData.week);
      const isActie = actieType !== 'none';
      if (a.isWeighed) { gewicht += a.totaalAantal; if (isActie) actieGewicht += a.totaalAantal; }
      else { stuks += a.totaalAantal; if (isActie) actieStuks += a.totaalAantal; }
      omzet += a.totaalOmzet;
    }
    return { stuks, gewicht, actieStuks, actieGewicht, omzet };
  }, [weekData, bgFilter, tagFilter, metaFile]);

  const kpiCompare = useMemo(() => {
    if (!compareData) return null;
    let stuks = 0, gewicht = 0, actieStuks = 0, actieGewicht = 0, omzet = 0;
    const filteredByMeta = compareData.articles.filter(a => matchesArticleFilter(a.artikelNr, metaFile.meta, bgFilter, tagFilter));
    for (const a of filteredByMeta) {
      const actieType = getArtikelActieType(a.artikelNr, compareData.year, compareData.week);
      const isActie = actieType !== 'none';
      if (a.isWeighed) { gewicht += a.totaalAantal; if (isActie) actieGewicht += a.totaalAantal; }
      else { stuks += a.totaalAantal; if (isActie) actieStuks += a.totaalAantal; }
      omzet += a.totaalOmzet;
    }
    return { stuks, gewicht, actieStuks, actieGewicht, omzet };
  }, [compareData, bgFilter, tagFilter, metaFile]);

  const tableTotals = useMemo(() => {
    const res = { totaalAantal: { st: 0, kg: 0 }, totaalOmzet: 0, dagen: {} as Record<SaleDay, { st: 0, kg: 0 }> };
    sortedArticles.forEach(art => {
      const type = art.isWeighed ? 'kg' : 'st';
      res.totaalAantal[type] += art.totaalAantal;
      res.totaalOmzet += art.totaalOmzet;
      for (const day of SALE_DAYS) {
        if (!res.dagen[day]) res.dagen[day] = { st: 0, kg: 0 };
        res.dagen[day][type] += (art.dagen[day]?.aantal || 0);
      }
    });
    return res;
  }, [sortedArticles]);

  // Pas dezelfde filtering toe op de vergelijkingsdata voor een eerlijke vergelijking in de grafiek
  const compareTableTotals = useMemo(() => {
    if (!compareData) return null;
    const res = { totaalAantal: { st: 0, kg: 0 }, totaalOmzet: 0, dagen: {} as Record<SaleDay, { st: 0, kg: 0 }> };
    
    let filtered = [...compareData.articles];
    if (bgFilter || tagFilter) {
      filtered = filtered.filter(a => matchesArticleFilter(a.artikelNr, metaFile.meta, bgFilter, tagFilter));
    }
    if (metric === 'stuks') filtered = filtered.filter(a => !a.isWeighed);
    else if (metric === 'gewicht') filtered = filtered.filter(a => a.isWeighed);
    
    if (actieFilter === 'only') {
      filtered = filtered.filter(a => getArtikelActieType(a.artikelNr, compareData.year, compareData.week) !== 'none');
    } else if (actieFilter === 'exclude') {
      filtered = filtered.filter(a => getArtikelActieType(a.artikelNr, compareData.year, compareData.week) === 'none');
    }

    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      filtered = filtered.filter(a => (metaFile.meta[a.artikelNr]?.naamOverride || a.omschrijving).toLowerCase().includes(term) || a.artikelNr.toLowerCase().includes(term));
    }

    filtered.forEach(art => {
      const type = art.isWeighed ? 'kg' : 'st';
      res.totaalAantal[type] += art.totaalAantal;
      res.totaalOmzet += art.totaalOmzet;
      for (const day of SALE_DAYS) {
        if (!res.dagen[day]) res.dagen[day] = { st: 0, kg: 0 };
        res.dagen[day][type] += (art.dagen[day]?.aantal || 0);
      }
    });
    return res;
  }, [compareData, bgFilter, tagFilter, metric, actieFilter, searchTerm, metaFile]);

  const dayChartData = useMemo(() => {
    return SALE_DAYS.map(day => {
      const vals = tableTotals.dagen[day] || { st: 0, kg: 0 };
      const cVals = compareTableTotals?.dagen[day] || { st: 0, kg: 0 };
      return { 
        name: SALE_DAY_LABELS[day], 
        stuks: vals.st, 
        gewicht: vals.kg,
        compareStuks: cVals.st,
        compareGewicht: cVals.kg
      };
    });
  }, [tableTotals, compareTableTotals]);

  const selectedArticleHistory = useMemo(() => {
    if (!selectedArticleNr || !weekData) return null;
    const currentArt = weekData.articles.find(a => a.artikelNr === selectedArticleNr)
      ?? findExactArticleRow(weekData.year, weekData.week, selectedArticleNr);
    if (!currentArt) return null;
    // Uitgesplitst: losse rij van precies dit nummer; anders de samengevoegde groep.
    const zoekRij = uitgesplitst.has(resolveArtikelNr(selectedArticleNr)) ? findExactArticleRow : findMergedArticleRow;
    const history: Array<{ year: number; week: number; row: ArticleRow }> = [];
    for (let w = 1; w <= getWeeksInYear(weekData.year); w++) {
      const art = zoekRij(weekData.year, w, selectedArticleNr);
      if (art) history.push({ year: weekData.year, week: w, row: art });
    }
    // Alle beschikbare weken (eventueel meerdere jaren) voor "Alle verkoopdata weergeven".
    const full: Array<{ year: number; week: number; row: ArticleRow }> = [];
    for (const { year, week } of getAvailableArticleWeeks()) {
      const art = zoekRij(year, week, selectedArticleNr);
      if (art) full.push({ year, week, row: art });
    }
    full.sort((a, b) => (a.year !== b.year ? b.year - a.year : b.week - a.week));
    return { artikelNr: currentArt.artikelNr, omschrijving: currentArt.omschrijving, isWeighed: currentArt.isWeighed, data: history.reverse(), fullData: full };
  }, [selectedArticleNr, weekData, refreshTick, uitgesplitst]);

  const selectedArticleChartData = useMemo(() => {
    if (!selectedArticleHistory || !weekData) return [];
    const rowsByWeek = new Map(selectedArticleHistory.data.map(item => [item.week, item.row]));
    return Array.from({ length: getWeeksInYear(weekData.year) }, (_, index) => {
      const week = index + 1;
      const row = rowsByWeek.get(week);
      const avgPrice = row && row.totaalAantal > 0 ? row.totaalOmzet / row.totaalAantal : 0;
      return {
        week: `W${week}`,
        aantal: row?.totaalAantal ?? 0,
        avgPrice: avgPrice > 0 ? parseFloat(avgPrice.toFixed(2)) : null,
      };
    });
  }, [selectedArticleHistory, weekData]);

  const selectedArticleChartConfig = {
    aantal: { label: selectedArticleHistory?.isWeighed ? 'Gewicht (kg)' : 'Aantal (st)', color: 'hsl(var(--primary))' },
    avgPrice: { label: 'Gem. Prijs (€)', color: 'hsl(var(--accent))' },
  };

  // Weather data calculation for the selected week
  const weekWeatherData = useMemo(() => {
    if (!selectedWeek) return null;
    const [yStr, wStr] = selectedWeek.split('-W');
    const y = parseInt(yStr);
    const w = parseInt(wStr);
    
    const weatherMap: Record<SaleDay, any> = {} as any;
    
    SALE_DAYS.forEach(day => {
      const date = getDateFromWeekAndDay(y, w, day);
      const weather = getWeatherForDate(date);
      if (weather) {
        const details = getWmoDetails(weather.wmoCode);
        const bgColor = getTemperatureColor(weather.maxTemp);
        const textColor = getContrastColor(bgColor);
        weatherMap[day] = {
          maxTemp: weather.maxTemp,
          icon: details.icon,
          bgColor,
          textColor
        };
      }
    });
    
    return weatherMap;
  }, [selectedWeek]);

  const renderWeatherIcon = (iconName: string, className: string = "h-3 w-3") => {
    const IconComp = (AVAILABLE_WEATHER_ICONS as any)[iconName] || AVAILABLE_WEATHER_ICONS.Cloud;
    return <IconComp className={className} />;
  };

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="max-w-[1400px] mx-auto p-3 space-y-3">
        <h1 className="text-lg font-extrabold tracking-tight text-foreground ml-4 flex items-center">
          <ShoppingCart className="mr-2 h-5 w-5" />
          Verkoop{selectedWeek ? ` van week ${parseInt(selectedWeek.split('-W')[1], 10)}` : ''}
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          {availableWeeks.length > 0 && (
            <Select value={selectedWeek} onValueChange={handleSelectWeek}>
              <SelectTrigger className="w-36 h-7 text-xs"><SelectValue placeholder="Kies week" /></SelectTrigger>
              <SelectContent>{availableWeeks.map(w => <SelectItem key={`${w.year}-W${String(w.week).padStart(2, '0')}`} value={`${w.year}-W${String(w.week).padStart(2, '0')}`}>{w.year} Week {w.week}</SelectItem>)}</SelectContent>
            </Select>
          )}
          {availableWeeks.length > 1 && selectedWeek && (
            <Select value={compareWeek || 'none'} onValueChange={handleSelectCompare}>
              <SelectTrigger className="w-44 h-7 text-xs"><SelectValue placeholder="Vergelijk met…" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Geen vergelijking</SelectItem>
                {availableWeeks.filter(w => `${w.year}-W${String(w.week).padStart(2, '0')}` !== selectedWeek).map(w => <SelectItem key={`${w.year}-W${String(w.week).padStart(2, '0')}`} value={`${w.year}-W${String(w.week).padStart(2, '0')}`}>{w.year} Week {w.week}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
          <ArticleFilterBar bestelgroep={bgFilter} tag={tagFilter} onChange={c => { if (c.bestelgroep !== undefined) setBgFilter(c.bestelgroep); if (c.tag !== undefined) setTagFilter(c.tag); }} />
          
          {/* Actie-filter dropdown */}
          <Select value={actieFilter} onValueChange={v => setActieFilter(v as 'all' | 'only' | 'exclude')}>
            <SelectTrigger className="w-40 h-7 text-xs">
              <SelectValue placeholder="Actie artikelen" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Alle artikelen</SelectItem>
              <SelectItem value="only">Alleen acties</SelectItem>
              <SelectItem value="exclude">Geen acties uitsluiten</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {weekData && (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <KpiCard label="Omzet" icon={Euro} value={kpiTotals.omzet} compareValue={kpiCompare?.omzet} unit="€" isFiltered={!!bgFilter || !!tagFilter} sharePercentage={globalTotals.omzet > 0 ? (kpiTotals.omzet / globalTotals.omzet) * 100 : 0} />
              <KpiCard label="Stuks" icon={Package} value={kpiTotals.stuks} compareValue={kpiCompare?.stuks} unit="st" active={metric === 'stuks'} onClick={() => setMetric(f => f === 'stuks' ? 'all' : 'stuks')} isFiltered={!!bgFilter || !!tagFilter} sharePercentage={globalTotals.stuks > 0 ? (kpiTotals.stuks / globalTotals.stuks) * 100 : 0} />
              <KpiCard label="Actie" icon={Flame} value={kpiTotals.actieStuks} compareValue={kpiCompare?.actieStuks} unit="st" active={metric === 'all' && actieFilter === 'only'} onClick={() => setActieFilter(f => f === 'only' ? 'all' : 'only')} isFiltered={!!bgFilter || !!tagFilter} sharePercentage={globalTotals.stuks > 0 ? (kpiTotals.actieStuks / globalTotals.stuks) * 100 : 0} />
              <KpiCard label="Kg" icon={Weight} value={kpiTotals.gewicht} compareValue={kpiCompare?.gewicht} unit="kg" active={metric === 'gewicht'} onClick={() => setMetric(f => f === 'gewicht' ? 'all' : 'gewicht')} isFiltered={!!bgFilter || !!tagFilter} sharePercentage={globalTotals.gewicht > 0 ? (kpiTotals.gewicht / globalTotals.gewicht) * 100 : 0} />
            </div>

            <div className="relative">
              <input type="text" placeholder="Zoek op productnaam of artikelnummer..." className="w-full h-8 px-3 text-xs rounded-md border border-input bg-background focus:outline-none focus:ring-1 focus:ring-ring" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
            </div>

            {selectedArticleHistory && selectedArticleChartData.length > 0 && (
              <Card className="overflow-hidden">
                <CardHeader className="py-2 px-3 flex flex-row items-center justify-between border-b bg-muted/5">
                  <CardTitle className="text-xs font-semibold flex items-center gap-2">
                    <BarChart3 className="h-4 w-4 text-primary" />
                    Trends: {selectedArticleHistory.omschrijving}
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                  <ChartContainer config={selectedArticleChartConfig} className="h-[250px] w-full">
                    <ComposedChart data={selectedArticleChartData} margin={{ top: 10, right: 0, left: -20, bottom: 0 }} barGap="0">
                      <CartesianGrid stroke="hsl(var(--border))" strokeOpacity={0.7} horizontal={true} vertical={false} strokeDasharray="4 4" />
                      <Customized component={WeekBoundaryLines} labelFormat="W" />
                      <XAxis dataKey="week" tick={{ fontSize: 10 }} tickLine={false} axisLine={{ stroke: '#000000', strokeWidth: 1 }} />
                      <YAxis yAxisId="left" tick={{ fontSize: 10 }} tickLine={false} axisLine={{ stroke: '#000000', strokeWidth: 1 }} />
                      <YAxis yAxisId="right" orientation="right" width={44} tickMargin={2} tick={{ fontSize: 10 }} tickLine={false} axisLine={{ stroke: '#000000', strokeWidth: 1 }} tickFormatter={(v) => `€${v.toFixed(2)}`} />
                      <ChartTooltip content={<ChartTooltipContent />} isAnimationActive={false} />
                      <Bar yAxisId="left" dataKey="aantal" fill="hsl(var(--primary))" radius={[3, 3, 0, 0]} opacity={0.8} isAnimationActive={false} />
                      <Line yAxisId="right" type="monotone" dataKey="avgPrice" stroke="hsl(var(--accent))" strokeWidth={2} dot={{ r: 2 }} connectNulls isAnimationActive={false} />
                    </ComposedChart>
                  </ChartContainer>
                </CardContent>
              </Card>
            )}

            {selectedArticleHistory && (
              <WeeklyHistoryTable articleNr={selectedArticleHistory.artikelNr} omschrijving={selectedArticleHistory.omschrijving} history={selectedArticleHistory.data} fullHistory={selectedArticleHistory.fullData} onClose={() => setSelectedArticleNr(null)} />
            )}

            <Card>
              <CardContent className="p-0 overflow-auto max-h-[60vh]">
                <table className="w-full text-[10px] border-collapse">
                  <thead>
                    <tr className="bg-muted/50 sticky top-0 z-20 border-b">
                      <th className="bg-card px-1 py-1 text-left font-semibold cursor-pointer" rowSpan={2} onClick={() => toggleSort('artikelNr')}>Art.nr <SortIcon field="artikelNr" /></th>
                      <th className="bg-card px-1 py-1 text-left font-semibold cursor-pointer" rowSpan={2} onClick={() => toggleSort('omschrijving')}>Product <SortIcon field="omschrijving" /></th>
                      <th className="bg-card px-1 py-1 text-center font-bold cursor-pointer border-l" rowSpan={2} onClick={() => toggleSort('totaalAantal')}>Totaal <SortIcon field="totaalAantal" /></th>
                      {compareData && (
                        <th className="bg-card px-1 py-1 text-center font-bold cursor-pointer border-l" rowSpan={2} onClick={() => toggleSort('diffPct')}>Verschil <SortIcon field="diffPct" /></th>
                      )}
                      <th className="bg-card px-1 py-1 text-center font-semibold border-l cursor-pointer" rowSpan={2} onClick={() => toggleSort('gemPrijs')}>Gem. prijs <SortIcon field="gemPrijs" /></th>
                      <th className="bg-card px-1 py-1 text-center font-semibold border-l cursor-pointer" rowSpan={2} onClick={() => toggleSort('prijs')}>Prijs <SortIcon field="prijs" /></th>
                      {SALE_DAYS.map(day => (
                        <th key={day} className="bg-card px-1 py-1 text-center font-semibold cursor-pointer border-l" onClick={() => toggleSort(`dag_${day}` as SortField)}>
                          {SALE_DAY_LABELS[day]} <SortIcon field={`dag_${day}` as SortField} />
                        </th>
                      ))}
                      <th className="bg-card px-1 py-1 text-center font-semibold cursor-pointer border-l" rowSpan={2} onClick={() => toggleSort('totaalOmzet')}>Omzet <SortIcon field="totaalOmzet" /></th>
                    </tr>
                    <tr className="bg-card sticky top-[21px] z-20 border-b h-6">
                      {SALE_DAYS.map(day => {
                        const weather = weekWeatherData?.[day];
                        return (
                          <th key={`weather-${day}`} 
                              className="px-0 py-0 border-l transition-colors"
                              style={{ 
                                backgroundColor: weather?.bgColor || 'transparent',
                                color: weather?.textColor || 'inherit'
                              }}>
                            {weather ? (
                              <div className="flex items-center justify-center gap-1 font-bold text-[9px]">
                                {renderWeatherIcon(weather.icon, "h-2.5 w-2.5")}
                                <span>{Math.round(weather.maxTemp)}°</span>
                              </div>
                            ) : (
                              <span className="text-muted-foreground/30">—</span>
                            )}
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    {sortedArticles.map((article) => {
                      const cmp = compareMap?.get(article.artikelNr);
                      const gemPrijs = article.totaalAantal > 0 ? article.totaalOmzet / article.totaalAantal : 0;
                      const actieType = getArtikelActieType(article.artikelNr, weekData.year, weekData.week);
                      const styling = getActieStyling(actieType);
                      return (
                        <tr key={article.artikelNr} className={`border-b hover:bg-muted/30 cursor-pointer ${styling.rowBg} ${selectedArticleNr === article.artikelNr ? 'ring-1 ring-primary ring-inset' : ''}`} onClick={() => setSelectedArticleNr(article.artikelNr === selectedArticleNr ? null : article.artikelNr)}>
                          <td className="px-1 py-0.5 text-muted-foreground font-sans">
                            {article.artikelNr}
                            {(() => {
                              const oud = getArtikelGroep(article.artikelNr).filter(n => n !== article.artikelNr);
                              const root = article.isDeelVan ?? resolveArtikelNr(article.artikelNr);
                              if (!oud.length && !article.isDeelVan) return null;
                              const isLos = !!article.isDeelVan;
                              return (
                                <button
                                  type="button"
                                  className="mt-0.5 flex items-center gap-0.5 text-[8px] leading-tight text-muted-foreground/70 hover:text-foreground"
                                  title={isLos
                                    ? `Deel van gekoppeld product ${root} — klik om weer samen te voegen`
                                    : `Gekoppeld: ${oud.join(' → ')} → ${article.artikelNr} — klik voor aparte weergave`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setUitgesplitst(prev => {
                                      const next = new Set(prev);
                                      if (next.has(root)) next.delete(root); else next.add(root);
                                      return next;
                                    });
                                  }}
                                >
                                  <Link2 className={cn('h-2.5 w-2.5', (isLos || uitgesplitst.has(root)) && 'text-primary')} />
                                  {isLos ? `deel van ${root}` : `ook als ${oud.join(', ')}`}
                                </button>
                              );
                            })()}
                          </td>
                          <td className="px-1 py-0.5"><div className="leading-tight font-medium">{article.omschrijving} <span className="text-[9px] text-muted-foreground font-normal">{article.inhoud}</span></div></td>
                          <td className="px-1 py-0.5 text-center tabular-nums border-l">
                            <div className="font-bold">{fmtNum(article.totaalAantal, article.isWeighed)}</div>
                            {cmp && (
                              <div className="text-[8px] text-muted-foreground leading-none">
                                vorig: {fmtNum(cmp.totaalAantal, article.isWeighed)}
                              </div>
                            )}
                          </td>
                          {compareData && (
                            <td className="px-1 py-0.5 text-center border-l align-middle whitespace-nowrap font-bold tabular-nums">
                              {(() => {
                                if (!cmp) return <span className="text-muted-foreground">-</span>;
                                const curVal = article.totaalAantal;
                                const prevVal = cmp.totaalAantal;
                                if (prevVal === 0) {
                                  return curVal > 0 ? (
                                    <span className="text-green-600 inline-flex items-center gap-0.5 bg-green-50 px-1 py-0.5 rounded text-[8.5px]">
                                      <ArrowUp className="h-2.5 w-2.5" /> Nieuw
                                    </span>
                                  ) : '-';
                                }
                                const diff = curVal - prevVal;
                                const pct = (diff / prevVal) * 100;
                                if (Math.abs(pct) < 0.05) return <span className="text-muted-foreground">-</span>;
                                const isUp = pct > 0;
                                return (
                                  <span className={cn(
                                    "inline-flex items-center gap-0.5 px-1 py-0.5 rounded text-[9px] font-bold",
                                    isUp ? "text-emerald-700 bg-emerald-50 dark:bg-emerald-950/30" : "text-rose-700 bg-rose-50 dark:bg-rose-950/30"
                                  )}>
                                    {isUp ? <TrendingUp className="h-2.5 w-2.5" /> : <TrendingDown className="h-2.5 w-2.5" />}
                                    {isUp ? '+' : ''}{pct.toFixed(0)}%
                                  </span>
                                );
                              })()}
                            </td>
                          )}
                          <td className={`px-1 py-0.5 text-center tabular-nums border-l font-bold ${styling.gemPrijsText}`}>{gemPrijs > 0 ? fmtEuro(gemPrijs) : '-'}</td>
                          <td className={`px-1 py-0.5 text-center ${styling.priceText || 'text-muted-foreground'} border-l tabular-nums`}>{fmtEuro(article.prijs)}</td>
                          {SALE_DAYS.map(day => {
                                                      const curVal = article.dagen[day]?.aantal ?? 0;
                                                      const cmpVal = cmp?.dagen[day]?.aantal ?? 0;
                                                      const isWeekendDay = day === 'donderdag' || day === 'vrijdag' || day === 'zaterdag';
                                                      // For weekend-only acties, Mon-Wad cells should have normal background
                                                      const cellBg = styling.weekendOnly && !isWeekendDay ? 'bg-card' : styling.rowBg;
const oosRec = getOosRecord(getDateFromWeekAndDay(weekData.year, weekData.week, day), article.artikelNr);
                                                      return (
                                                        <td key={day} className={`px-1 py-0.5 text-center tabular-nums border-l ${cellBg}`}>
                                                          <div className="font-semibold flex items-center justify-center gap-0.5">{oosRec && <OosIcon status={oosRec.status} label={oosStatusLabel(oosRec.status)} />}{fmtNum(curVal, article.isWeighed)}</div>
                                                          {compareData && cmpVal > 0 && (
                                                            <div className="text-[8px] text-muted-foreground/60 leading-none">
                                                              {fmtNum(cmpVal, article.isWeighed)}
                                                            </div>
                                                          )}
                                                        </td>
                                                      );
                                                    })}
                          <td className="px-1 py-0.5 text-center tabular-nums border-l">
                                                                                <div className="font-bold">{fmtEuro(article.totaalOmzet)}</div>
                                                                                {cmp && cmp.totaalOmzet > 0 && (
                                                                                  <div className="text-[8px] text-muted-foreground/60 leading-none mt-0.5">
                                                                                    {fmtEuro(cmp.totaalOmzet)}
                                                                                  </div>
                                                                                )}
                                                                              </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="sticky bottom-0 bg-muted/90 font-bold border-t-2">
                    <tr>
                      <td colSpan={2} className="px-2 py-1">TOTAAL</td>
                      <td className="px-1 py-1 text-center border-l leading-tight">
                        <div>{Math.round(tableTotals.totaalAantal.st)}</div>
                        <div className="text-primary">{tableTotals.totaalAantal.kg.toFixed(1)}</div>
                      </td>
                      {compareData && (
                        <td className="px-1 py-1 text-center border-l leading-tight">
                          {(() => {
                            let prevSt = 0;
                            let prevKg = 0;
                            sortedArticles.forEach(art => {
                              const c = compareMap?.get(art.artikelNr);
                              if (c) {
                                if (art.isWeighed) prevKg += c.totaalAantal;
                                else prevSt += c.totaalAantal;
                              }
                            });
                            const curSt = tableTotals.totaalAantal.st;
                            const curKg = tableTotals.totaalAantal.kg;
                            const pctSt = prevSt > 0 ? ((curSt - prevSt) / prevSt) * 100 : 0;
                            const pctKg = prevKg > 0 ? ((curKg - prevKg) / prevKg) * 100 : 0;
                            return (
                              <div className="text-[8.5px] font-bold leading-none">
                                <div className={pctSt > 0 ? "text-emerald-700" : pctSt < 0 ? "text-rose-700" : "text-muted-foreground"}>
                                  {prevSt > 0 ? `${pctSt > 0 ? '+' : ''}${pctSt.toFixed(0)}%` : '-'}
                                </div>
                                <div className={pctKg > 0 ? "text-emerald-700" : pctKg < 0 ? "text-rose-700" : "text-muted-foreground"}>
                                  {prevKg > 0 ? `${pctKg > 0 ? '+' : ''}${pctKg.toFixed(0)}%` : '-'}
                                </div>
                              </div>
                            );
                          })()}
                        </td>
                      )}
                      <td className="border-l"></td><td className="border-l"></td>
                      {SALE_DAYS.map(day => {
                        const curSt = tableTotals.dagen[day]?.st || 0;
                        const curKg = tableTotals.dagen[day]?.kg || 0;
                        let prevSt = 0;
                        let prevKg = 0;
                        if (compareData) {
                          sortedArticles.forEach(art => {
                            const c = compareMap?.get(art.artikelNr);
                            if (c) {
                              const dVal = c.dagen[day]?.aantal ?? 0;
                              if (art.isWeighed) prevKg += dVal;
                              else prevSt += dVal;
                            }
                          });
                        }
                        return (
                          <td key={day} className="px-1 py-1 text-center border-l leading-tight">
                            <div>
                              <div>{Math.round(curSt)}</div>
                              <div className="text-primary">{curKg.toFixed(1)}</div>
                            </div>
                            {compareData && (prevSt > 0 || prevKg > 0) && (
                              <div className="text-[8px] text-muted-foreground font-normal border-t border-dashed mt-0.5 pt-0.5">
                                <div>{Math.round(prevSt)}</div>
                                <div className="text-primary">{prevKg.toFixed(1)}</div>
                              </div>
                            )}
                          </td>
                        );
                      })}
                      <td className="px-1 py-1 text-center border-l leading-tight">
                        <div>€{Math.round(tableTotals.totaalOmzet)}</div>
                        {compareData && (
                          <div className="text-[8px] text-muted-foreground font-normal border-t border-dashed mt-0.5 pt-0.5">
                            {(() => {
                              let prevOmzet = 0;
                              sortedArticles.forEach(art => {
                                const c = compareMap?.get(art.artikelNr);
                                if (c) prevOmzet += c.totaalOmzet;
                              });
                              return `€${Math.round(prevOmzet)}`;
                            })()}
                          </div>
                        )}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </CardContent>
            </Card>

            <ArticleMoversCard
              weekData={weekData}
              compareData={compareData}
              bgFilter={bgFilter}
              tagFilter={tagFilter}
              onSelectArticle={nr => setSelectedArticleNr(nr)}
            />

            <div className="flex items-center justify-between py-1">
              <Button variant="ghost" size="sm" className="text-[10px] h-6 gap-1 text-muted-foreground" onClick={() => setShowCharts(!showCharts)}>
                {showCharts ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                {showCharts ? 'Grafieken verbergen' : 'Grafieken tonen'}
              </Button>
            </div>

            {showCharts && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Card>
                  <CardHeader className="py-2 px-3">
                    <CardTitle className="text-xs font-semibold">Stuks per dag</CardTitle>
                  </CardHeader>
                  <CardContent className="h-48 px-1 pb-2">
                    <ResponsiveContainer>
                      <BarChart data={dayChartData} margin={{ top: 5, right: 10, left: -25, bottom: 0 }}>
                        <CartesianGrid stroke="hsl(var(--border))" strokeOpacity={0.7} strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="name" fontSize={10} tickLine={false} axisLine={false} />
                        <YAxis fontSize={10} tickLine={false} axisLine={false} />
                        <Tooltip contentStyle={{ fontSize: '10px', borderRadius: '8px' }} formatter={(val: number) => [Math.round(val), 'Stuks']} />
                        <Legend verticalAlign="top" height={24} iconType="circle" wrapperStyle={{ fontSize: '9px' }} />
                        <Bar dataKey="stuks" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} name="Huidige week" />
                        {compareData && <Bar dataKey="compareStuks" fill="hsl(var(--muted-foreground))" radius={[4, 4, 0, 0]} name="Vergelijkingsweek" />}
                      </BarChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="py-2 px-3">
                    <CardTitle className="text-xs font-semibold">Kg per dag</CardTitle>
                  </CardHeader>
                  <CardContent className="h-48 px-1 pb-2">
                    <ResponsiveContainer>
                      <BarChart data={dayChartData} margin={{ top: 5, right: 10, left: -25, bottom: 0 }}>
                        <CartesianGrid stroke="hsl(var(--border))" strokeOpacity={0.7} strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="name" fontSize={10} tickLine={false} axisLine={false} />
                        <YAxis fontSize={10} tickLine={false} axisLine={false} />
                        <Tooltip contentStyle={{ fontSize: '10px', borderRadius: '8px' }} formatter={(val: number) => [val.toFixed(1), 'kg']} />
                        <Legend verticalAlign="top" height={24} iconType="circle" wrapperStyle={{ fontSize: '9px' }} />
                        <Bar dataKey="gewicht" fill="hsl(var(--accent))" radius={[4, 4, 0, 0]} name="Huidige week" />
                        {compareData && <Bar dataKey="compareGewicht" fill="hsl(var(--muted-foreground))" radius={[4, 4, 0, 0]} name="Vergelijkingsweek" />}
                      </BarChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>
              </div>
            )}

          </>
        )}
      </main>
    </div>
  );
}
