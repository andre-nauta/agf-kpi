"use client";

import { useState, useMemo, useEffect } from 'react';
import { Header } from '@/components/Header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { BESTELGROEPEN } from '@/lib/article-meta-types';
import { useArticleMetaFile, matchesArticleFilter } from '@/lib/use-article-meta';
import { ArticleFilterBar } from '@/components/ArticleFilterBar';
import { LoadingScreen } from '@/components/LoadingScreen';
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Customized,
  ResponsiveContainer, Tooltip as RechartsTooltip, Legend, PieChart, Pie, Cell, LineChart, Line,
} from 'recharts';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import {
  AlertTriangle, TrendingUp, TrendingDown, Minus, Euro, Percent,
  ArrowUpDown, Search, HelpCircle, LayoutList, Tag,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { getAvailableDervingWeeks, getDervingWeek, enrichDervingArticles, initDervingStorage } from '@/lib/derving-storage';
import { getArticleWeekData } from '@/lib/article-storage';
import { getWeeksInYear } from '@/lib/kpi-types';
import { WeekBoundaryLines, WeekReferenceLines } from '@/components/WeekReferenceLines';

const GROUP_COLORS: Record<string, string> = {
  'AGF DC': 'hsl(220 70% 45%)',
  'Maaltijden DC': 'hsl(160 60% 42%)',
  'Heemskerk': 'hsl(35 90% 55%)',
  'Fruity Pack': 'hsl(350 65% 55%)',
  'Extern': 'hsl(280 55% 55%)',
  'Onbekend': 'hsl(220 10% 60%)',
};

type SortKey = 'name' | 'euro' | 'pct' | 'trend';
type Mode = 'bestelgroep' | 'tag';

interface GroupRow {
  name: string;
  dervEuro: number;
  omzetEuro: number;
  pct: number;
  prevEuro: number;
  prevPct: number;
  deltaEuro: number;
  deltaPct: number;
  trendData: { week: string; euro: number; pct: number }[];
}

export default function DervingGroep() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [weekFrom, setWeekFrom] = useState(1);
  const [weekTo, setWeekTo] = useState(53);
  const [bestelgroepFilter, setBestelgroepFilter] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [mode, setMode] = useState<Mode>('bestelgroep');
  const [chartMetric, setChartMetric] = useState<'euro' | 'pct'>('euro');
  const [sortKey, setSortKey] = useState<SortKey>('euro');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [ready, setReady] = useState(false);
  const metaFile = useArticleMetaFile();

  const weeksInYear = useMemo(() => getWeeksInYear(year), [year]);
  const [selectedPeriods, setSelectedPeriods] = useState<Set<number>>(new Set());

  const periodWeeks = (p: number) => {
    const start = (p - 1) * 4 + 1;
    return [start, start + 1, start + 2, start + 3].filter(w => w <= weeksInYear);
  };

  const togglePeriod = (p: number) => {
    setSelectedPeriods(prev => {
      const next = new Set(prev);
      if (next.has(p)) next.delete(p);
      else next.add(p);
      return next;
    });
  };

  const selectAllPeriods = () => {
    setSelectedPeriods(new Set(Array.from({ length: Math.ceil(weeksInYear / 4) }, (_, i) => i + 1)));
  };

  const clearPeriods = () => {
    setSelectedPeriods(new Set());
  };

  const derivedWeekRange = useMemo(() => {
    if (selectedPeriods.size === 0) {
      const from = Math.max(1, Math.min(weekFrom, weeksInYear));
      const to = Math.max(from, Math.min(weekTo, weeksInYear));
      return { from, to };
    }
    let minW = weeksInYear + 1;
    let maxW = 0;
    selectedPeriods.forEach(p => {
      const ws = periodWeeks(p);
      ws.forEach(w => {
        if (w < minW) minW = w;
        if (w > maxW) maxW = w;
      });
    });
    return { from: minW, to: maxW };
  }, [selectedPeriods, weekFrom, weekTo, weeksInYear]);

  const activeWFrom = derivedWeekRange.from;
  const activeWTo = derivedWeekRange.to;

  // Groepen of tags die uitgeschakeld/verborgen zijn in de grafiek
  const [hiddenGroups, setHiddenGroups] = useState<Set<string>>(new Set());

  // Wekelijkse tabel sortering statussen
  const [weeklySortKey, setWeeklySortKey] = useState<string>('week');
  const [weeklySortDir, setWeeklySortDir] = useState<'asc' | 'desc'>('asc');

  useEffect(() => {
    initDervingStorage().then(() => setReady(true));
  }, []);

  useEffect(() => {
      setIsLoading(true);
      const t = setTimeout(() => setIsLoading(false), 150);
      return () => clearTimeout(t);
    }, [year, activeWFrom, activeWTo, bestelgroepFilter, tagFilter, mode, ready]);

  // Reset de verborgen reeksen wanneer er geswitcht wordt tussen Bestelgroep en Tag
  useEffect(() => {
    setHiddenGroups(new Set());
  }, [mode]);

  const availableYears = useMemo(() => {
    if (!ready) return [year];
    const set = new Set<number>(getAvailableDervingWeeks().map(w => w.year));
    set.add(year);
    return Array.from(set).sort();
  }, [ready, year]);

  // Bouw per-week, per-groep totalen op
  const weekData = useMemo(() => {
    if (!ready) return [] as { year: number; week: number; label: string; groups: Record<string, { euro: number; omzet: number }> }[];
    const weeks = getAvailableDervingWeeks().filter(w => w.year === year && w.week >= activeWFrom && w.week <= activeWTo);
    return weeks.map(({ year: y, week }) => {
      const wd = getDervingWeek(y, week);
      const groups: Record<string, { euro: number; omzet: number }> = {};
      [...BESTELGROEPEN, 'Onbekend'].forEach(g => { groups[g] = { euro: 0, omzet: 0 }; });
      const tagGroups: Record<string, { euro: number; omzet: number }> = {};

      if (wd) {
        const enriched = enrichDervingArticles(y, week, wd.articles);
        for (const a of enriched) {
          if (!matchesArticleFilter(a.artikelNr, metaFile.meta, bestelgroepFilter, tagFilter)) continue;
          const m = metaFile.meta[a.artikelNr];
          const gName = m?.bestelgroep || 'Onbekend';
          groups[gName].euro += a.totaalDervingExclBtw || 0;

          const tags = m?.tags && m.tags.length > 0 ? m.tags : ['(geen tag)'];
          for (const t of tags) {
            if (!tagGroups[t]) tagGroups[t] = { euro: 0, omzet: 0 };
            tagGroups[t].euro += a.totaalDervingExclBtw || 0;
          }
        }
      }

      // Omzet per groep: gebaseerd op ALLE artikelen in de verkoop-week, ook
      // wanneer er geen derving op zit. Dit zorgt voor een correcte noemer.
      const artData = getArticleWeekData(y, week);
      if (artData) {
        for (const a of artData.articles) {
          if (!matchesArticleFilter(a.artikelNr, metaFile.meta, bestelgroepFilter, tagFilter)) continue;
          const m = metaFile.meta[a.artikelNr];
          const gName = m?.bestelgroep || 'Onbekend';
          if (!groups[gName]) groups[gName] = { euro: 0, omzet: 0 };
          groups[gName].omzet += a.totaalOmzet || 0;

          const tags = m?.tags && m.tags.length > 0 ? m.tags : ['(geen tag)'];
          for (const t of tags) {
            if (!tagGroups[t]) tagGroups[t] = { euro: 0, omzet: 0 };
            tagGroups[t].omzet += a.totaalOmzet || 0;
          }
        }
      }
      return {
        year: y, week,
        label: `W${String(week).padStart(2, '0')}`,
        groups, tagGroups,
      } as any;
    });
  }, [ready, year, activeWFrom, activeWTo, metaFile, bestelgroepFilter, tagFilter]);

  // Bepaal groepen-set afhankelijk van mode
  const groupNames = useMemo(() => {
    if (mode === 'bestelgroep') return [...BESTELGROEPEN, 'Onbekend'];
    const set = new Set<string>();
    weekData.forEach(w => Object.keys(w.tagGroups || {}).forEach(t => set.add(t)));
    return Array.from(set).sort();
  }, [mode, weekData]);

  const colorFor = (name: string) => {
    if (mode === 'bestelgroep') return GROUP_COLORS[name] || 'hsl(220 10% 60%)';
    // tags: hash to hue
    let h = 0;
    for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
    return `hsl(${h} 60% 50%)`;
  };

  // Rijen: euro/pct/trend per groep — split in 2 helften voor delta
  const rows: GroupRow[] = useMemo(() => {
    if (weekData.length === 0) return [];
    const half = Math.max(1, Math.floor(weekData.length / 2));
    const first = weekData.slice(0, weekData.length - half);
    const second = weekData.slice(weekData.length - half);

    const accum = (slice: typeof weekData) => {
      const res: Record<string, { euro: number; omzet: number }> = {};
      slice.forEach(w => {
        const src = mode === 'bestelgroep' ? w.groups : w.tagGroups;
        Object.entries(src).forEach(([k, v]: any) => {
          if (!res[k]) res[k] = { euro: 0, omzet: 0 };
          res[k].euro += v.euro;
          res[k].omzet += v.omzet;
        });
      });
      return res;
    };

    const totals = accum(weekData);
    const prev = accum(first);
    const cur = accum(second);

    return groupNames.map(name => {
      const tot = totals[name] || { euro: 0, omzet: 0 };
      const p = prev[name] || { euro: 0, omzet: 0 };
      const c = cur[name] || { euro: 0, omzet: 0 };
      const pct = tot.omzet > 0 ? (tot.euro / tot.omzet) * 100 : 0;
      const prevPct = p.omzet > 0 ? (p.euro / p.omzet) * 100 : 0;
      const curPct = c.omzet > 0 ? (c.euro / c.omzet) * 100 : 0;
      const trendData = weekData.map(w => {
        const src: any = mode === 'bestelgroep' ? w.groups : w.tagGroups;
        const v = src[name] || { euro: 0, omzet: 0 };
        return {
          week: w.label,
          euro: v.euro,
          pct: v.omzet > 0 ? (v.euro / v.omzet) * 100 : 0,
        };
      });
      return {
        name,
        dervEuro: tot.euro,
        omzetEuro: tot.omzet,
        pct,
        prevEuro: p.euro,
        prevPct,
        deltaEuro: c.euro - p.euro,
        deltaPct: curPct - prevPct,
        trendData,
      };
    }).filter(r => r.dervEuro > 0 || r.omzetEuro > 0);
  }, [weekData, groupNames, mode]);

  const sortedRows = useMemo(() => {
    const filtered = search
      ? rows.filter(r => r.name.toLowerCase().includes(search.toLowerCase()))
      : rows;
    const dir = sortDir === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      if (sortKey === 'name') return a.name.localeCompare(b.name) * dir;
      if (sortKey === 'euro') return (a.dervEuro - b.dervEuro) * dir;
      if (sortKey === 'pct') return (a.pct - b.pct) * dir;
      if (sortKey === 'trend') return (a.deltaEuro - b.deltaEuro) * dir;
      return 0;
    });
  }, [rows, sortKey, sortDir, search]);

  const totals = useMemo(() => {
    const dervEuro = rows.reduce((s, r) => s + r.dervEuro, 0);
    const omzetEuro = rows.reduce((s, r) => s + r.omzetEuro, 0);
    const pct = omzetEuro > 0 ? (dervEuro / omzetEuro) * 100 : 0;
    
    // Bereken actuele waardes voor 1e en 2e helft
    const firstHalfEuro = rows.reduce((s, r) => s + r.prevEuro, 0);
    const deltaEuro = rows.reduce((s, r) => s + r.deltaEuro, 0);
    const secondHalfEuro = firstHalfEuro + deltaEuro;

    return { dervEuro, omzetEuro, pct, deltaEuro, firstHalfEuro, secondHalfEuro };
  }, [rows]);

  const stackedChartData = useMemo(() => {
    return weekData.map(w => {
      const entry: any = { week: w.label };
      const src: any = mode === 'bestelgroep' ? w.groups : w.tagGroups;
      groupNames.forEach(g => {
        const v = src[g] || { euro: 0, omzet: 0 };
        entry[g] = chartMetric === 'euro' ? v.euro : (v.omzet > 0 ? (v.euro / v.omzet) * 100 : 0);
      });
      return entry;
    });
  }, [weekData, groupNames, mode, chartMetric]);

  // Berekening wekelijkse detailtabel rijen
  const weeklyTableRows = useMemo(() => {
    return weekData.map(w => {
      const entry: any = { 
        week: w.label, 
        weekNum: w.week,
        year: w.year 
      };
      
      let totDerv = 0;
      let totOmz = 0;
      
      const src = mode === 'bestelgroep' ? w.groups : w.tagGroups;
      groupNames.forEach(g => {
        const v = src[g] || { euro: 0, omzet: 0 };
        entry[g] = chartMetric === 'euro' ? v.euro : (v.omzet > 0 ? (v.euro / v.omzet) * 100 : 0);
        totDerv += v.euro;
        totOmz += v.omzet;
      });

      entry.total = chartMetric === 'euro' ? totDerv : (totOmz > 0 ? (totDerv / totOmz) * 100 : 0);
      return entry;
    });
  }, [weekData, groupNames, mode, chartMetric]);

  // Sortering van de wekelijkse detailtabel
  const sortedWeeklyRows = useMemo(() => {
    const dir = weeklySortDir === 'asc' ? 1 : -1;
    return [...weeklyTableRows].sort((a, b) => {
      if (weeklySortKey === 'week') {
        if (a.year !== b.year) return (a.year - b.year) * dir;
        return (a.weekNum - b.weekNum) * dir;
      }
      const va = a[weeklySortKey] ?? 0;
      const vb = b[weeklySortKey] ?? 0;
      return (va - vb) * dir;
    });
  }, [weeklyTableRows, weeklySortKey, weeklySortDir]);

  const pieData = useMemo(() => rows.map(r => ({ name: r.name, value: r.dervEuro })).filter(d => d.value > 0), [rows]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortKey(key); setSortDir(key === 'name' ? 'asc' : 'desc'); }
  };

  const fmtEuro = (v: number) => `€${v.toLocaleString('nl-NL', { maximumFractionDigits: 0 })}`;
  const fmtPct = (v: number) => `${v.toFixed(2)}%`;

  const TrendBadge = ({ delta, unit = '€' }: { delta: number; unit?: string }) => {
    if (Math.abs(delta) < 0.01) return <span className="inline-flex items-center gap-0.5 text-muted-foreground"><Minus className="h-3 w-3" /></span>;
    const isUp = delta > 0;
    // bij derving: omhoog = slecht (rood), omlaag = goed (groen)
    const cls = isUp ? 'text-red-600' : 'text-emerald-600';
    const Icon = isUp ? TrendingUp : TrendingDown;
    const txt = unit === '€' ? fmtEuro(Math.abs(delta)) : `${Math.abs(delta).toFixed(2)}%`;
    return (
      <span className={cn('inline-flex items-center gap-0.5 font-semibold', cls)}>
        <Icon className="h-3 w-3" />{isUp ? '+' : '−'}{txt}
      </span>
    );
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

  // Legenda klik-handler om weergave in grafiek in/uit te schakelen
  const handleLegendClick = (props: any) => {
    const { dataKey } = props;
    if (typeof dataKey === 'string') {
      setHiddenGroups(prev => {
        const next = new Set(prev);
        if (next.has(dataKey)) {
          next.delete(dataKey);
        } else {
          next.add(dataKey);
        }
        return next;
      });
    }
  };

  return (
    <div className="min-h-screen bg-background">
      {isLoading && <LoadingScreen message="Dervingsgegevens worden berekend..." />}

      <Header />

      <main className="max-w-[1400px] mx-auto p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-primary" />
            <h1 className="text-lg font-bold">Derving per Groep</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex bg-muted p-0.5 rounded-md">
              <Button variant={mode === 'bestelgroep' ? 'default' : 'ghost'} size="sm"
                              className={cn('h-7 px-3 text-xs', mode === 'bestelgroep' && 'bg-primary text-primary-foreground')}
                              onClick={() => setMode('bestelgroep')}>
                              <LayoutList className="mr-2 h-4 w-4" />Bestelgroep
                            </Button>
              <Button variant={mode === 'tag' ? 'default' : 'ghost'} size="sm"
                              className={cn('h-7 px-3 text-xs', mode === 'tag' && 'bg-primary text-primary-foreground')}
                              onClick={() => setMode('tag')}>
                              <Tag className="mr-2 h-4 w-4" />Tag
                            </Button>
            </div>
            <ArticleFilterBar
              bestelgroep={bestelgroepFilter}
              tag={tagFilter}
              onChange={(c) => {
                if (c.bestelgroep !== undefined) setBestelgroepFilter(c.bestelgroep);
                if (c.tag !== undefined) setTagFilter(c.tag);
              }}
            />
            <Select value={String(year)} onValueChange={v => setYear(Number(v))}>
              <SelectTrigger className="w-24 h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>{availableYears.map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}</SelectContent>
            </Select>

            <div className="flex items-center gap-1 text-xs">
              <span className="text-muted-foreground">W</span>
              <Select value={String(activeWFrom)} onValueChange={v => { setWeekFrom(Number(v)); setSelectedPeriods(new Set()); }}>
                <SelectTrigger className="w-14 h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent className="max-h-64">
                  {Array.from({ length: weeksInYear }, (_, i) => i + 1).map(w => (
                    <SelectItem key={w} value={String(w)}>{w}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <span className="text-muted-foreground">–</span>
              <Select value={String(activeWTo)} onValueChange={v => { setWeekTo(Number(v)); setSelectedPeriods(new Set()); }}>
                <SelectTrigger className="w-14 h-8 text-xs"><SelectValue /></SelectTrigger>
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
                className="h-8 px-2 text-[10px] font-bold"
                onClick={selectAllPeriods}
              >
                Alles
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-8 px-2 text-[10px] font-bold"
                onClick={clearPeriods}
              >
                Wis
              </Button>
              {Array.from({ length: Math.ceil(weeksInYear / 4) }, (_, i) => {
                const p = i + 1;
                const isSelected = selectedPeriods.has(p);
                return (
                  <Button
                    key={p}
                    size="sm"
                    variant={isSelected ? 'default' : 'outline'}
                    className={cn(
                      "h-8 px-2 text-[10px] font-bold",
                      isSelected && "ring-2 ring-black ring-inset"
                    )}
                    onClick={() => togglePeriod(p)}
                  >
                    P{p}
                  </Button>
                );
              })}
              <Button
                size="sm"
                variant={activeWFrom === 1 && activeWTo === weeksInYear ? 'default' : 'outline'}
                className="h-8 px-2 text-[10px] font-bold"
                onClick={() => { setWeekFrom(1); setWeekTo(weeksInYear); setSelectedPeriods(new Set()); }}
              >
                Jaar
              </Button>
            </div>
          </div>
        </div>

        {/* KPI cards totaal */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Card className="border-l-4 border-l-primary">
            <CardContent className="p-3">
              <p className="text-[10px] font-bold uppercase text-muted-foreground">Totale derving</p>
              <p className="text-xl font-bold">{fmtEuro(totals.dervEuro)}</p>
              <p className="text-[10px] text-muted-foreground mt-0.5">{weekData.length} weken</p>
            </CardContent>
          </Card>
          <Card className="border-l-4 border-l-emerald-500">
            <CardContent className="p-3">
              <p className="text-[10px] font-bold uppercase text-muted-foreground">Omzet (basis)</p>
              <p className="text-xl font-bold">{fmtEuro(totals.omzetEuro)}</p>
            </CardContent>
          </Card>
          <Card className="border-l-4 border-l-amber-500">
            <CardContent className="p-3">
              <p className="text-[10px] font-bold uppercase text-muted-foreground">Derving %</p>
              <p className={cn('text-xl font-bold', totals.pct > 2 ? 'text-red-600' : 'text-emerald-600')}>
                {fmtPct(totals.pct)}
              </p>
              <p className="text-[10px] text-muted-foreground mt-0.5">Doel: 2,00%</p>
            </CardContent>
          </Card>
          <Card className="border-l-4 border-l-violet-500">
            <CardContent className="p-3">
              <div className="flex items-center gap-1">
                <p className="text-[10px] font-bold uppercase text-muted-foreground">Trend (2e helft vs 1e helft)</p>
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button className="text-muted-foreground hover:text-foreground focus:outline-none">
                        <HelpCircle className="h-3.5 w-3.5" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent className="max-w-[280px] p-2.5 text-xs leading-normal">
                      <p className="font-bold mb-1">Berekening Trend KPI:</p>
                      <p className="mb-1.5">
                        De geselecteerde reeks van actieve weken wordt in twee gelijke helften verdeeld.
                      </p>
                      <p className="mb-1.5">
                        <strong>Formule:</strong> (Derving 2e helft) − (Derving 1e helft).
                      </p>
                      <p className="mb-2">
                        Een negatieve waarde (groen met −) betekent dat de derving is gedaald ten opzichte van de eerste helft, wat positief is!
                      </p>
                      <p className="border-t pt-1.5 font-semibold text-muted-foreground">Actuele waarden:</p>
                      <ul className="space-y-0.5 list-disc list-inside font-sans">
                        <li>1e helft: {fmtEuro(totals.firstHalfEuro)}</li>
                        <li>2e helft: {fmtEuro(totals.secondHalfEuro)}</li>
                        <li>Verschil: <span className={totals.deltaEuro > 0 ? "text-destructive font-bold" : "text-emerald-600 font-bold"}>{totals.deltaEuro > 0 ? "+" : ""}{fmtEuro(totals.deltaEuro)}</span></li>
                      </ul>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              </div>
              <p className="text-xl font-bold"><TrendBadge delta={totals.deltaEuro} /></p>
            </CardContent>
          </Card>
        </div>

        {/* Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Card className="lg:col-span-2">
            <CardHeader className="py-2 px-4 flex flex-row items-center justify-between space-y-0">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-primary" />
                Wekelijkse derving per {mode === 'bestelgroep' ? 'bestelgroep' : 'tag'} (klik op legenda om reeksen in/uit te schakelen)
              </CardTitle>
              <div className="flex bg-muted p-0.5 rounded-md">
                <Button size="sm" variant={chartMetric === 'euro' ? 'default' : 'ghost'}
                  className={cn('h-6 px-2 text-[10px] gap-1', chartMetric === 'euro' && 'bg-primary text-primary-foreground')}
                  onClick={() => setChartMetric('euro')}><Euro className="h-3 w-3" />Euro</Button>
                <Button size="sm" variant={chartMetric === 'pct' ? 'default' : 'ghost'}
                  className={cn('h-6 px-2 text-[10px] gap-1', chartMetric === 'pct' && 'bg-primary text-primary-foreground')}
                  onClick={() => setChartMetric('pct')}><Percent className="h-3 w-3" />Percentage</Button>
              </div>
            </CardHeader>
            <CardContent className="h-80 px-2 pb-6">
              <ResponsiveContainer width="100%" height="100%">
                {chartMetric === 'euro' ? (
                                                  <BarChart data={stackedChartData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                                                    <CartesianGrid stroke="hsl(var(--border))" strokeOpacity={0.7} strokeDasharray="3 3" vertical={false} />
                                                    <Customized component={WeekBoundaryLines} labelFormat="W00" />
                                                    <XAxis dataKey="week" fontSize={10} />
                                                    <YAxis fontSize={10} tickFormatter={v => `€${v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v}`} />
                                                    <RechartsTooltip formatter={(v: number) => fmtEuro(v)} contentStyle={{ fontSize: '11px', borderRadius: '8px' }} />
                                                    <Legend iconType="circle" onClick={handleLegendClick} formatter={legendFormatter} wrapperStyle={{ fontSize: '10px', paddingTop: '10px' }} />
                                                    {groupNames.map(g => (
                                                      <Bar key={g} dataKey={g} stackId="1" fill={colorFor(g)} name={g} hide={hiddenGroups.has(g)} isAnimationActive={false} />
                                                    ))}
                                  </BarChart>
                ) : (
                  <LineChart data={stackedChartData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                    <CartesianGrid stroke="hsl(var(--border))" strokeOpacity={0.7} strokeDasharray="3 3" vertical={false} />
                    <Customized component={WeekReferenceLines} labelFormat="W00" />
                    <XAxis dataKey="week" fontSize={10} />
                    <YAxis fontSize={10} tickFormatter={v => `${v.toFixed(1)}%`} />
                    <RechartsTooltip formatter={(v: number) => fmtPct(v)} contentStyle={{ fontSize: '11px', borderRadius: '8px' }} />
                    <Legend iconType="circle" onClick={handleLegendClick} formatter={legendFormatter} wrapperStyle={{ fontSize: '10px', paddingTop: '10px' }} />
                    {groupNames.map(g => (
                                          <Line key={g} type="linear" dataKey={g} stroke={colorFor(g)} strokeWidth={2} dot={{ r: 2 }} name={g} hide={hiddenGroups.has(g)} isAnimationActive={false} />
                                        ))}
                  </LineChart>
                )}
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="py-2 px-4">
              <CardTitle className="text-sm font-semibold">Verdeling totale derving</CardTitle>
            </CardHeader>
            <CardContent className="h-80 flex items-center pr-4">
              <div className="flex-1 h-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                                      <Pie data={pieData} cx="50%" cy="50%" outerRadius={80} dataKey="value" stroke="none" isAnimationActive={false}>
                      {pieData.map((d, i) => <Cell key={i} fill={colorFor(d.name)} />)}
                    </Pie>
                    <RechartsTooltip formatter={(v: number) => fmtEuro(v)} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="flex flex-col gap-1.5 w-32 border-l pl-3 py-2 max-h-full overflow-auto">
                {pieData.map(d => (
                  <div key={d.name} className="flex flex-col">
                    <div className="flex items-center gap-1.5">
                      <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: colorFor(d.name) }} />
                      <span className="text-[10px] font-bold truncate leading-tight">{d.name}</span>
                    </div>
                    <span className="text-[9px] text-muted-foreground ml-3.5">
                      {totals.dervEuro > 0 ? ((d.value / totals.dervEuro) * 100).toFixed(1) : 0}%
                    </span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Wekelijkse Tabel onder de grafiek */}
        <Card>
          <CardHeader className="py-2.5 px-4 border-b">
            <div>
              <CardTitle className="text-xs font-bold uppercase tracking-wider flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-primary" /> Wekelijkse waarden per {mode === 'bestelgroep' ? 'bestelgroep' : 'tag'} ({chartMetric === 'euro' ? 'Euro' : 'Percentage'})
              </CardTitle>
              <p className="text-[10px] text-muted-foreground">
                Sorteer de wekelijkse trendgrafiek hieronder op Week, een specifieke groep, of op Totaal.
              </p>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-auto max-h-[300px]">
              <table className="w-full text-[10px] border-collapse">
                <thead>
                  <tr className="bg-muted/50 sticky top-0 z-10 border-b">
                    <th 
                      onClick={() => {
                        if (weeklySortKey === 'week') setWeeklySortDir(d => d === 'asc' ? 'desc' : 'asc');
                        else { setWeeklySortKey('week'); setWeeklySortDir('asc'); }
                      }}
                      className="px-3 py-2 text-left border-r font-bold cursor-pointer select-none hover:bg-muted/70 w-24"
                    >
                      <span className="inline-flex items-center gap-1">
                        Week
                        <ArrowUpDown className={cn('h-3 w-3', weeklySortKey === 'week' ? 'opacity-100 text-primary' : 'opacity-30')} />
                      </span>
                    </th>
                    {groupNames.map(g => (
                      <th 
                        key={g}
                        onClick={() => {
                          if (weeklySortKey === g) setWeeklySortDir(d => d === 'asc' ? 'desc' : 'asc');
                          else { setWeeklySortKey(g); setWeeklySortDir('desc'); }
                        }}
                        className="px-3 py-2 text-right border-r font-bold cursor-pointer select-none hover:bg-muted/70"
                        style={{ borderBottom: `2px solid ${colorFor(g)}` }}
                      >
                        <span className="inline-flex items-center justify-end gap-1">
                          {g}
                          <ArrowUpDown className={cn('h-3 w-3', weeklySortKey === g ? 'opacity-100 text-primary' : 'opacity-30')} />
                        </span>
                      </th>
                    ))}
                    <th 
                      onClick={() => {
                        if (weeklySortKey === 'total') setWeeklySortDir(d => d === 'asc' ? 'desc' : 'asc');
                        else { setWeeklySortKey('total'); setWeeklySortDir('desc'); }
                      }}
                      className="px-3 py-2 text-right font-bold cursor-pointer select-none hover:bg-muted/70 w-28 bg-muted/20"
                    >
                      <span className="inline-flex items-center justify-end gap-1">
                        Totaal
                        <ArrowUpDown className={cn('h-3 w-3', weeklySortKey === 'total' ? 'opacity-100 text-primary' : 'opacity-30')} />
                      </span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {sortedWeeklyRows.map(row => (
                    <tr key={row.week} className="border-b hover:bg-muted/30 transition-colors">
                      <td className="px-3 py-1.5 border-r font-bold bg-muted/5">{row.week}</td>
                      {groupNames.map(g => {
                        const val = row[g] ?? 0;
                        return (
                          <td key={g} className={cn("px-3 py-1.5 text-right border-r font-sans tabular-nums", val === 0 && "opacity-20")}>
                            {val > 0 ? (chartMetric === 'euro' ? fmtEuro(val) : fmtPct(val)) : '-'}
                          </td>
                        );
                      })}
                      <td className="px-3 py-1.5 text-right font-sans font-bold tabular-nums bg-muted/5">
                        {row.total > 0 ? (chartMetric === 'euro' ? fmtEuro(row.total) : fmtPct(row.total)) : '-'}
                      </td>
                    </tr>
                  ))}
                  {sortedWeeklyRows.length === 0 && (
                    <tr>
                      <td colSpan={groupNames.length + 2} className="py-8 text-center text-muted-foreground text-xs">
                        Geen gegevens beschikbaar voor de geselecteerde periode.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        {/* Tabel */}
        <Card>
          <CardHeader className="py-2 px-4 border-b flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-sm font-semibold">Detail per {mode}</CardTitle>
            <div className="relative w-48">
              <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground" />
              <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Zoek..." className="h-7 pl-7 text-xs" />
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-auto max-h-[500px]">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-muted/50 sticky top-0 z-10 border-b">
                    <Th onClick={() => handleSort('name')} active={sortKey === 'name'} dir={sortDir}>{mode === 'bestelgroep' ? 'Bestelgroep' : 'Tag'}</Th>
                    <Th onClick={() => handleSort('euro')} active={sortKey === 'euro'} dir={sortDir} align="right">Derving €</Th>
                    <th className="px-3 py-2 text-right border-r font-bold">Omzet €</th>
                    <Th onClick={() => handleSort('pct')} active={sortKey === 'pct'} dir={sortDir} align="right">Derving %</Th>
                    <Th onClick={() => handleSort('trend')} active={sortKey === 'trend'} dir={sortDir} align="right">Δ € (2e vs 1e helft)</Th>
                    <th className="px-3 py-2 text-right border-r font-bold flex items-center justify-end gap-1">
                      <span>Δ %</span>
                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button className="text-muted-foreground hover:text-foreground focus:outline-none">
                              <HelpCircle className="h-3 w-3" />
                            </button>
                          </TooltipTrigger>
                          <TooltipContent className="max-w-[260px] p-2 text-xs leading-normal">
                            <p className="font-bold mb-1">Berekening Delta % (Δ %):</p>
                            <p className="mb-1">
                              Dit toont de stijging of daling van het <strong>dervingspercentage</strong> tussen beide helften.
                            </p>
                            <p className="font-sans text-[10px] bg-muted p-1 rounded mb-1">
                              Formule: Derv % (2e helft) − Derv % (1e helft)
                            </p>
                            <p>
                              Dit wordt uitgedrukt in <strong>procentpunten</strong>. Een daling (groene −) is gewenst!
                            </p>
                          </TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                    </th>
                    <th className="px-3 py-2 text-left font-bold w-32">Trend</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedRows.map(r => (
                    <tr key={r.name} className="border-b hover:bg-muted/30 transition-colors">
                      <td className="px-3 py-2 border-r font-medium">
                        <div className="flex items-center gap-2">
                          <div className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: colorFor(r.name) }} />
                          {r.name}
                        </div>
                      </td>
                      <td className="px-3 py-2 text-right border-r tabular-nums font-semibold">{fmtEuro(r.dervEuro)}</td>
                      <td className="px-3 py-2 text-right border-r tabular-nums text-muted-foreground">{fmtEuro(r.omzetEuro)}</td>
                      <td className={cn('px-3 py-2 text-right border-r tabular-nums font-semibold', r.pct > 2 ? 'text-red-600' : 'text-emerald-600')}>{fmtPct(r.pct)}</td>
                      <td className="px-3 py-2 text-right border-r tabular-nums"><TrendBadge delta={r.deltaEuro} /></td>
                      <td className="px-3 py-2 text-right border-r tabular-nums"><TrendBadge delta={r.deltaPct} unit="%" /></td>
                      <td className="px-1 py-1">
                        <ResponsiveContainer width="100%" height={32}>
                          <AreaChart data={r.trendData}>
                                                      <Area type="monotone" dataKey="euro" stroke={colorFor(r.name)} fill={colorFor(r.name)} fillOpacity={0.3} strokeWidth={1.5} isAnimationActive={false} />
                          </AreaChart>
                        </ResponsiveContainer>
                      </td>
                    </tr>
                  ))}
                  {sortedRows.length === 0 && (
                    <tr><td colSpan={7} className="py-8 text-center text-muted-foreground text-xs">Geen dervingsdata gevonden voor de huidige selectie.</td></tr>
                  )}
                </tbody>
                <tfoot>
                  <tr className="bg-muted/30 border-t-2 font-bold">
                    <td className="px-3 py-2 border-r">Totaal</td>
                    <td className="px-3 py-2 text-right border-r tabular-nums">{fmtEuro(totals.dervEuro)}</td>
                    <td className="px-3 py-2 text-right border-r tabular-nums">{fmtEuro(totals.omzetEuro)}</td>
                    <td className={cn('px-3 py-2 text-right border-r tabular-nums', totals.pct > 2 ? 'text-red-600' : 'text-emerald-600')}>{fmtPct(totals.pct)}</td>
                    <td className="px-3 py-2 text-right border-r tabular-nums"><TrendBadge delta={totals.deltaEuro} /></td>
                    <td className="px-3 py-2 border-r" />
                    <td />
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

function Th({
  children, onClick, active, dir, align = 'left',
}: { children: React.ReactNode; onClick: () => void; active: boolean; dir: 'asc' | 'desc'; align?: 'left' | 'right' }) {
  return (
    <th
      onClick={onClick}
      className={cn(
        'px-3 py-2 border-r font-bold cursor-pointer select-none hover:bg-muted/70',
        align === 'right' ? 'text-right' : 'text-left',
      )}
    >
      <span className="inline-flex items-center gap-1">
        {children}
        <ArrowUpDown className={cn('h-3 w-3', active ? 'opacity-100 text-primary' : 'opacity-30')} />
        {active && <span className="text-[9px] text-primary">{dir === 'asc' ? '↑' : '↓'}</span>}
      </span>
    </th>
  );
}