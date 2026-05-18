"use client";

import { useState, useMemo, useEffect } from 'react';
import { NavBar } from '@/components/NavBar';
import { LogoBanner } from '@/components/LogoBanner';
import { AppMenu } from '@/components/AppMenu';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ArrowUpDown, ArrowUp, ArrowDown, BarChart3, Package, Weight, TrendingUp, TrendingDown, Flame, Euro, ChevronDown, ChevronUp } from 'lucide-react';
import { getArticleWeekData, getAvailableArticleWeeks } from '@/lib/article-storage';
import { WeekArticleData, ArticleRow, SALE_DAYS, SALE_DAY_LABELS, SaleDay } from '@/lib/article-types';
import { getWeeksInYear } from '@/lib/kpi-types';
import { WeeklyHistoryTable } from '@/components/WeeklyHistoryTable';
import { ArticleFilterBar } from '@/components/ArticleFilterBar';
import { useArticleMetaFile, matchesArticleFilter } from '@/lib/use-article-meta';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Tooltip } from 'recharts';
import { LoadingScreen } from '@/components/LoadingScreen';

type SortField = 'artikelNr' | 'omschrijving' | 'merk' | 'totaalAantal' | 'totaalOmzet' | 'prijs' | 'gemPrijs' | SortDayField;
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

function KpiCard({ label, icon: Icon, value, compareValue, unit, active, onClick, sharePercentage, isFiltered, noShare }: any) {
  const hasCompare = compareValue !== undefined && compareValue > 0;
  const idx = hasCompare ? (value / compareValue!) * 100 : 0;
  const isUp = idx >= 100;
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
        </div>
        <p className="text-lg font-bold leading-tight">{formattedValue} <span className="text-[10px] font-normal">{unit}</span></p>
      </CardContent>
    </Card>
  );
}

export default function Verkoop() {
  const [loading, setLoading] = useState(true);
  const [availableWeeks, setAvailableWeeks] = useState<any[]>([]);
  const [selectedWeek, setSelectedWeek] = useState<string>('');
  const [weekData, setWeekData] = useState<WeekArticleData | null>(null);
  
  const [sortField, setSortField] = useState<SortField>('totaalAantal');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [filterType, setFilterType] = useState<'all' | 'stuks' | 'gewicht' | 'actie'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [bgFilter, setBgFilter] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const metaFile = useArticleMetaFile();

  useEffect(() => {
    async function init() {
      const weeks = await getAvailableArticleWeeks();
      setAvailableWeeks(weeks.reverse());
      if (weeks.length > 0) {
        const last = weeks[0];
        const key = `${last.year}-W${String(last.week).padStart(2, '0')}`;
        setSelectedWeek(key);
        const data = await getArticleWeekData(last.year, last.week);
        setWeekData(data);
      }
      setLoading(false);
    }
    init();
  }, []);

  const handleSelectWeek = async (key: string) => {
    setLoading(true);
    setSelectedWeek(key);
    const [year, week] = key.split('-W');
    const data = await getArticleWeekData(parseInt(year), parseInt(week));
    setWeekData(data);
    setLoading(false);
  };

  const sortedArticles = useMemo(() => {
    if (!weekData) return [];
    let arr = [...weekData.articles];
    arr = arr.map(a => {
      const ov = metaFile.meta[a.artikelNr]?.naamOverride;
      return ov ? { ...a, omschrijving: ov } : a;
    });
    if (bgFilter || tagFilter) arr = arr.filter(a => matchesArticleFilter(a.artikelNr, metaFile.meta, bgFilter, tagFilter));
    if (filterType === 'stuks') arr = arr.filter(a => !a.isWeighed);
    else if (filterType === 'gewicht') arr = arr.filter(a => a.isWeighed);
    
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      arr = arr.filter(a => a.omschrijving.toLowerCase().includes(term) || a.artikelNr.toLowerCase().includes(term));
    }
    
    arr.sort((a, b) => {
      let va = (a as any)[sortField];
      let vb = (b as any)[sortField];
      if (typeof va === 'string') return sortDir === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
      return sortDir === 'asc' ? va - vb : vb - va;
    });
    return arr;
  }, [weekData, sortField, sortDir, filterType, searchTerm, bgFilter, tagFilter, metaFile]);

  if (loading) return <LoadingScreen message="Database laden..." />;

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <LogoBanner />
        <div className="container mx-auto px-4 py-2 flex items-center justify-between">
          <NavBar />
          <AppMenu />
        </div>
      </header>
      <main className="max-w-[1400px] mx-auto p-3 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Select value={selectedWeek} onValueChange={handleSelectWeek}>
            <SelectTrigger className="w-36 h-7 text-xs"><SelectValue placeholder="Kies week" /></SelectTrigger>
            <SelectContent>{availableWeeks.map(w => <SelectItem key={`${w.year}-W${w.week}`} value={`${w.year}-W${String(w.week).padStart(2, '0')}`}>{w.year} W{w.week}</SelectItem>)}</SelectContent>
          </Select>
          <ArticleFilterBar bestelgroep={bgFilter} tag={tagFilter} onChange={c => { if (c.bestelgroep !== undefined) setBgFilter(c.bestelgroep); if (c.tag !== undefined) setTagFilter(c.tag); }} />
        </div>

        {weekData && (
          <Card>
            <CardContent className="p-0 overflow-auto max-h-[70vh]">
              <table className="w-full text-[10px] border-collapse">
                <thead className="bg-muted/50 sticky top-0 z-10 border-b">
                  <tr>
                    <th className="bg-card px-1 py-1 text-left">Art.nr</th>
                    <th className="bg-card px-1 py-1 text-left">Product</th>
                    <th className="bg-card px-1 py-1 text-right border-l">Totaal</th>
                    <th className="bg-card px-1 py-1 text-right border-l">Omzet</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedArticles.map((article) => (
                    <tr key={article.artikelNr} className="border-b hover:bg-muted/30">
                      <td className="px-1 py-0.5 text-muted-foreground font-mono">{article.artikelNr}</td>
                      <td className="px-1 py-0.5">{article.omschrijving}</td>
                      <td className="px-1 py-0.5 text-right tabular-nums border-l">{fmtNum(article.totaalAantal, article.isWeighed)}</td>
                      <td className="px-1 py-0.5 text-right tabular-nums border-l">{fmtEuro(article.totaalOmzet)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
}