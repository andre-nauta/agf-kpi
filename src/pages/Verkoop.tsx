"use client";

import { useState, useMemo, useEffect } from 'react';
import { NavBar } from '@/components/NavBar';
import { LogoBanner } from '@/components/LogoBanner';
import { AppMenu } from '@/components/AppMenu';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { ArrowUpDown, ArrowUp, ArrowDown, Search, Package, Euro } from 'lucide-react';
import { getArticleWeekData, getAvailableArticleWeeks } from '@/lib/article-storage';
import { WeekArticleData, ArticleRow, SALE_DAYS, SALE_DAY_LABELS } from '@/lib/article-types';
import { ArticleFilterBar } from '@/components/ArticleFilterBar';
import { useArticleMetaFile, matchesArticleFilter } from '@/lib/use-article-meta';
import { LoadingScreen } from '@/components/LoadingScreen';
import { cn } from '@/lib/utils';

type SortField = 'artikelNr' | 'omschrijving' | 'totaalAantal' | 'totaalOmzet' | 'prijs' | `dag_${string}`;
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

export default function Verkoop() {
  const [loading, setLoading] = useState(true);
  const [availableWeeks, setAvailableWeeks] = useState<any[]>([]);
  const [selectedWeek, setSelectedWeek] = useState<string>('');
  const [weekData, setWeekData] = useState<WeekArticleData | null>(null);
  
  const [sortField, setSortField] = useState<SortField>('totaalAantal');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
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

  const toggleSort = (f: SortField) => {
    if (sortField === f) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else {
      setSortField(f);
      setSortDir(f === 'omschrijving' || f === 'artikelNr' ? 'asc' : 'desc');
    }
  };

  const SortIcon = ({ f }: { f: SortField }) => {
    if (sortField !== f) return <ArrowUpDown className="h-2.5 w-2.5 opacity-30" />;
    return sortDir === 'asc' ? <ArrowUp className="h-2.5 w-2.5" /> : <ArrowDown className="h-2.5 w-2.5" />;
  };

  const sortedArticles = useMemo(() => {
    if (!weekData) return [];
    let arr = [...weekData.articles];
    
    // Pas namen aan op basis van beheer-overrides
    arr = arr.map(a => {
      const ov = metaFile.meta[a.artikelNr]?.naamOverride;
      return ov ? { ...a, omschrijving: ov } : a;
    });

    if (bgFilter || tagFilter) {
      arr = arr.filter(a => matchesArticleFilter(a.artikelNr, metaFile.meta, bgFilter, tagFilter));
    }
    
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      arr = arr.filter(a => a.omschrijving.toLowerCase().includes(term) || a.artikelNr.toLowerCase().includes(term));
    }
    
    arr.sort((a, b) => {
      let va: any, vb: any;
      if (sortField.startsWith('dag_')) {
        const day = sortField.replace('dag_', '') as any;
        va = a.dagen[day]?.aantal ?? 0;
        vb = b.dagen[day]?.aantal ?? 0;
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
  }, [weekData, sortField, sortDir, searchTerm, bgFilter, tagFilter, metaFile]);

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
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Select value={selectedWeek} onValueChange={handleSelectWeek}>
              <SelectTrigger className="w-36 h-8 text-xs font-bold"><SelectValue placeholder="Kies week" /></SelectTrigger>
              <SelectContent>
                {availableWeeks.map(w => (
                  <SelectItem key={`${w.year}-W${w.week}`} value={`${w.year}-W${String(w.week).padStart(2, '0')}`}>
                    {w.year} Week {w.week}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <ArticleFilterBar 
              bestelgroep={bgFilter} 
              tag={tagFilter} 
              onChange={c => { 
                if (c.bestelgroep !== undefined) setBgFilter(c.bestelgroep); 
                if (c.tag !== undefined) setTagFilter(c.tag); 
              }} 
            />
          </div>
          <div className="relative w-full md:w-64">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              placeholder="Zoek artikel..."
              className="pl-8 h-9 text-xs"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </div>

        {weekData && (
          <Card>
            <CardContent className="p-0 overflow-auto max-h-[75vh]">
              <table className="w-full text-[10px] border-collapse">
                <thead className="bg-muted/50 sticky top-0 z-10 border-b">
                  <tr>
                    <th className="bg-card px-2 py-2 text-left cursor-pointer" onClick={() => toggleSort('artikelNr')}>
                      Art.nr <SortIcon f="artikelNr" />
                    </th>
                    <th className="bg-card px-2 py-2 text-left cursor-pointer" onClick={() => toggleSort('omschrijving')}>
                      Product <SortIcon f="omschrijving" />
                    </th>
                    <th className="bg-card px-2 py-2 text-right border-l font-bold cursor-pointer" onClick={() => toggleSort('totaalAantal')}>
                      Totaal <SortIcon f="totaalAantal" />
                    </th>
                    {SALE_DAYS.map(day => (
                      <th key={day} className="bg-card px-1 py-2 text-right border-l cursor-pointer" onClick={() => toggleSort(`dag_${day}` as SortField)}>
                        {SALE_DAY_LABELS[day]} <SortIcon f={`dag_${day}` as SortField} />
                      </th>
                    ))}
                    <th className="bg-card px-2 py-2 text-right border-l font-bold cursor-pointer" onClick={() => toggleSort('totaalOmzet')}>
                      Omzet <SortIcon f="totaalOmzet" />
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {sortedArticles.map((article) => (
                    <tr key={article.artikelNr} className="border-b hover:bg-muted/30">
                      <td className="px-2 py-1 text-muted-foreground font-mono">{article.artikelNr}</td>
                      <td className="px-2 py-1 font-medium">
                        {article.omschrijving}
                        <span className="text-[9px] text-muted-foreground ml-1 font-normal opacity-70">({article.inhoud})</span>
                      </td>
                      <td className="px-2 py-1 text-right tabular-nums border-l font-bold bg-muted/10">
                        {fmtNum(article.totaalAantal, article.isWeighed)}
                      </td>
                      {SALE_DAYS.map(day => (
                        <td key={day} className="px-1 py-1 text-right tabular-nums border-l opacity-80">
                          {fmtNum(article.dagen[day]?.aantal || 0, article.isWeighed)}
                        </td>
                      ))}
                      <td className="px-2 py-1 text-right tabular-nums border-l font-bold text-primary">
                        {fmtEuro(article.totaalOmzet)}
                      </td>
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