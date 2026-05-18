"use client";

import { useState, useMemo, useEffect } from 'react';
import { NavBar } from '@/components/NavBar';
import { LogoBanner } from '@/components/LogoBanner';
import { AppMenu } from '@/components/AppMenu';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ArrowUpDown, ArrowUp, ArrowDown, AlertTriangle, Euro, Percent, Package } from 'lucide-react';
import { getDervingWeek, getAvailableDervingWeeks, enrichDervingArticles, EnrichedDervingArticle } from '@/lib/derving-storage';
import { getWeekData } from '@/lib/kpi-storage';
import { weekTotals, getWeeksInYear } from '@/lib/kpi-types';
import { WeekDervingData, DERV_DAYS, DERV_DAY_LABELS } from '@/lib/derving-types';
import { cn } from '@/lib/utils';
import { ArticleFilterBar } from '@/components/ArticleFilterBar';
import { useArticleMetaFile, matchesArticleFilter } from '@/lib/use-article-meta';
import { DervingHistoryGrid } from '@/components/DervingHistoryGrid';
import { LoadingScreen } from '@/components/LoadingScreen';

type SortField = 'artikelNr' | 'omschrijving' | 'inhoud' | 'dervingStuks' | 'totaalDervingExclBtw' | 'dervingPercentage' | 'omzetStuks' | 'omzetEuro' | 'verkoopprijs' | 'calcPerc' | `dag_${string}`;
type SortDir = 'asc' | 'desc';

function fmtEuro(n: number) { if (n === 0) return '-'; return `€${n.toFixed(2).replace('.', ',')}`; }
function fmtPct(n: number) { if (n === 0) return '-'; return `${n.toFixed(2).replace('.', ',')}%`; }
function fmtInt(n: number) { if (n === 0) return '-'; return String(Math.round(n)); }
function fmtCalcPct(n: number) { if (n === 0) return '-'; if (n >= 99999) return '100%+'; return `${n.toFixed(2).replace('.', ',')}%`; }

export default function Derving() {
  const [sortField, setSortField] = useState<SortField>('totaalDervingExclBtw');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [selectedWeek, setSelectedWeek] = useState<string>('');
  const [weekData, setWeekData] = useState<WeekDervingData | null>(null);
  const [enriched, setEnriched] = useState<EnrichedDervingArticle[]>([]);
  const [bgFilter, setBgFilter] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [selectedArticleNr, setSelectedArticleNr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const metaFile = useArticleMetaFile();

  const availableWeeks = useMemo(() => getAvailableDervingWeeks().reverse(), []);

  const loadAndEnrich = async (y: number, w: number) => {
    setLoading(true);
    const data = getDervingWeek(y, w);
    if (!data) { 
      setWeekData(null); 
      setEnriched([]); 
      setLoading(false);
      return; 
    }
    setWeekData(data);
    const enrichedData = await enrichDervingArticles(y, w, data.articles);
    setEnriched(enrichedData);
    setLoading(false);
  };

  useEffect(() => {
    if (availableWeeks.length > 0 && !selectedWeek) {
      const last = availableWeeks[0];
      const key = `${last.year}-W${String(last.week).padStart(2, '0')}`;
      setSelectedWeek(key);
      loadAndEnrich(last.year, last.week);
    }
  }, []);

  const handleSelectWeek = (key: string) => {
    setSelectedWeek(key);
    const [y, w] = key.split('-W');
    loadAndEnrich(parseInt(y), parseInt(w));
  };

  const toggleSort = (f: SortField) => {
    if (sortField === f) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortField(f); setSortDir(f === 'omschrijving' || f === 'artikelNr' ? 'asc' : 'desc'); }
  };

  const SortIcon = ({ f }: { f: SortField }) => {
    if (sortField !== f) return <ArrowUpDown className="h-2.5 w-2.5 opacity-30" />;
    return sortDir === 'asc' ? <ArrowUp className="h-2.5 w-2.5" /> : <ArrowDown className="h-2.5 w-2.5" />;
  };

  const sorted = useMemo(() => {
    if (!weekData) return [];
    let arr = enriched.map(a => {
      const calcPerc = a.omzetEuro > 0 
        ? (a.totaalDervingExclBtw / a.omzetEuro) * 100 
        : (a.totaalDervingExclBtw > 0 ? 99999 : 0);
      
      return { 
        ...a, 
        omschrijving: metaFile.meta[a.artikelNr]?.naamOverride || a.omschrijving,
        calcPerc 
      };
    });
    if (bgFilter || tagFilter) arr = arr.filter(a => matchesArticleFilter(a.artikelNr, metaFile.meta, bgFilter, tagFilter));
    arr.sort((a, b) => {
      let va: any, vb: any;
      if (typeof sortField === 'string' && sortField.startsWith('dag_')) {
        const day = sortField.replace('dag_', '') as any;
        va = (a.dagen as any)[day] ?? 0; vb = (b.dagen as any)[day] ?? 0;
      } else { va = (a as any)[sortField]; vb = (b as any)[sortField]; }
      if (typeof va === 'string') { const cmp = va.localeCompare(vb); return sortDir === 'asc' ? cmp : -cmp; }
      return sortDir === 'asc' ? va - vb : vb - va;
    });
    return arr;
  }, [weekData, enriched, sortField, sortDir, bgFilter, tagFilter, metaFile]);

  const totals = useMemo(() => {
    let dervStuks = 0;
    let omzetEuro = 0;
    let dervEuro = 0;
    const dayTotals: Record<string, number> = {};

    sorted.forEach(a => {
      dervStuks += a.dervingStuks;
      omzetEuro += a.omzetEuro;
      dervEuro += a.totaalDervingExclBtw;
      DERV_DAYS.forEach(d => {
        dayTotals[d] = (dayTotals[d] || 0) + (a.dagen[d] || 0);
      });
    });

    return {
      dervStuks, omzetEuro, dervEuro,
      calcPerc: omzetEuro > 0 ? (dervEuro / omzetEuro) * 100 : 0,
      dayTotals
    };
  }, [sorted]);

  const [linkedKpi, setLinkedKpi] = useState<{ weekOmzet: number, pct: number } | null>(null);

  useEffect(() => {
    if (!weekData) {
      setLinkedKpi(null);
      return;
    }
    getWeekData(weekData.year, weekData.week).then(wd => {
      const t = weekTotals(wd);
      const omzet = t.omzet;
      const pct = omzet > 0 ? (weekData.totaalDervingEuro / omzet) * 100 : 0;
      setLinkedKpi({ weekOmzet: omzet, pct });
    });
  }, [weekData]);

  const selectedArticleHistory = useMemo(() => {
    if (!selectedArticleNr || !weekData) return null;
    const currentArt = enriched.find(a => a.artikelNr === selectedArticleNr);
    if (!currentArt) return null;

    const history: Record<number, { stuks: number, euro: number, pct: number }> = {};
    const maxWeeks = getWeeksInYear(weekData.year);
    
    for (let w = 1; w <= maxWeeks; w++) {
      const data = getDervingWeek(weekData.year, w);
      const art = data?.articles.find(a => a.artikelNr === selectedArticleNr);
      if (art) {
        history[w] = {
          stuks: art.dervingStuks,
          euro: art.totaalDervingExclBtw,
          pct: art.dervingPercentage
        };
      }
    }

    return {
      artikelNr: currentArt.artikelNr,
      omschrijving: currentArt.omschrijving,
      inhoud: currentArt.inhoud,
      weeks: history
    };
  }, [selectedArticleNr, weekData, enriched]);

  return (
    <div className="min-h-screen bg-background">
      {loading && <LoadingScreen message="Derving verrijken met artikelnamen..." />}
      <header className="border-b bg-card">
        <LogoBanner />
        <div className="container mx-auto px-4 py-2 flex items-center justify-between">
          <NavBar />
          <AppMenu />
        </div>
      </header>
      <main className="max-w-[1400px] mx-auto p-3 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {availableWeeks.length > 0 && (
            <Select value={selectedWeek} onValueChange={handleSelectWeek}>
              <SelectTrigger className="w-36 h-7 text-xs font-bold"><SelectValue placeholder="Kies week" /></SelectTrigger>
              <SelectContent>{availableWeeks.map(w => { const k = `${w.year}-W${String(w.week).padStart(2, '0')}`; return <SelectItem key={k} value={k}>{w.year} Week {w.week}</SelectItem>; })}</SelectContent>
            </Select>
          )}
          <ArticleFilterBar bestelgroep={bgFilter} tag={tagFilter} onChange={c => { if (c.bestelgroep !== undefined) setBgFilter(c.bestelgroep); if (c.tag !== undefined) setTagFilter(c.tag); }} />
        </div>

        {weekData && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Card className="p-3"><div className="flex items-center gap-1 mb-1"><Euro className="h-3 w-3 text-muted-foreground" /><p className="text-[9px] uppercase font-bold text-muted-foreground">Totaal</p></div><p className="text-lg font-bold">€{weekData.totaalDervingEuro.toFixed(2)}</p></Card>
            <Card className="p-3"><div className="flex items-center gap-1 mb-1"><Percent className="h-3 w-3 text-muted-foreground" /><p className="text-[9px] uppercase font-bold text-muted-foreground">Derving %</p></div><p className={cn("text-lg font-bold", linkedKpi && linkedKpi.pct > 2 ? "text-destructive" : "text-accent")}>{linkedKpi?.pct.toFixed(2)}%</p></Card>
            <Card className="p-3"><div className="flex items-center gap-1 mb-1"><Package className="h-3 w-3 text-muted-foreground" /><p className="text-[9px] uppercase font-bold text-muted-foreground">Stuks</p></div><p className="text-lg font-bold">{weekData.totaalDervingStuks}</p></Card>
            <Card className="p-3"><div className="flex items-center gap-1 mb-1"><AlertTriangle className="h-3 w-3 text-muted-foreground" /><p className="text-[9px] uppercase font-bold text-muted-foreground">Omzet</p></div><p className="text-lg font-bold">€{Math.round(linkedKpi?.weekOmzet || 0)}</p></Card>
          </div>
        )}

        {selectedArticleHistory && weekData && (
          <DervingHistoryGrid 
            article={selectedArticleHistory}
            weeksInYear={getWeeksInYear(weekData.year)}
            year={weekData.year}
            mode="euro"
            onClose={() => setSelectedArticleNr(null)}
          />
        )}

        {weekData && (
          <Card>
            <CardContent className="p-0 overflow-auto max-h-[65vh]">
              <table className="w-full text-[10px] border-collapse">
                <thead>
                  <tr className="bg-muted/50 border-b sticky top-0 z-10">
                    <th className="bg-card px-1 py-2 text-left font-semibold cursor-pointer" onClick={() => toggleSort('artikelNr')}>Art.nr <SortIcon f="artikelNr" /></th>
                    <th className="bg-card px-1 py-2 text-left font-semibold cursor-pointer" onClick={() => toggleSort('omschrijving')}>Product <SortIcon f="omschrijving" /></th>
                    <th className="bg-card px-1 py-2 text-right font-bold cursor-pointer border-l" onClick={() => toggleSort('dervingStuks')}>Stuks <SortIcon f="dervingStuks" /></th>
                    <th className="bg-card px-1 py-2 text-right border-l cursor-pointer" title="Derving % uit PDF (stuks)" onClick={() => toggleSort('dervingPercentage')}>% <SortIcon f="dervingPercentage" /></th>
                    <th className="bg-card px-1 py-2 text-right font-bold border-l cursor-pointer" onClick={() => toggleSort('totaalDervingExclBtw')}>Euro <SortIcon f="totaalDervingExclBtw" /></th>
                    <th className="bg-card px-1 py-2 text-right font-bold border-l cursor-pointer" onClick={() => toggleSort('omzetEuro')}>Omzet <SortIcon f="omzetEuro" /></th>
                    <th className="bg-card px-1 py-2 text-right border-l cursor-pointer text-primary font-bold" title="Berekende derving % (€ / €)" onClick={() => toggleSort('calcPerc')}>Perc <SortIcon f="calcPerc" /></th>
                    {DERV_DAYS.map(d => <th key={d} className="bg-card px-1 py-2 text-right border-l cursor-pointer" onClick={() => toggleSort(`dag_${d}` as SortField)}>{DERV_DAY_LABELS[d]} <SortIcon f={`dag_${d}` as SortField} /></th>)}
                  </tr>
                </thead>
                <tbody>
                  {sorted.map(a => (
                    <tr 
                      key={a.artikelNr} 
                      className={cn(
                        "border-b hover:bg-muted/30 cursor-pointer transition-colors",
                        selectedArticleNr === a.artikelNr && "bg-primary/5 ring-1 ring-primary/20 ring-inset"
                      )}
                      onClick={() => setSelectedArticleNr(a.artikelNr === selectedArticleNr ? null : a.artikelNr)}
                    >
                      <td className="px-1 py-1 text-muted-foreground font-mono">{a.artikelNr}</td>
                      <td className="px-1 py-1 font-medium">{a.omschrijving}</td>
                      <td className="px-1 py-1 text-right font-bold border-l">{fmtInt(a.dervingStuks)}</td>
                      <td className="px-1 py-1 text-right border-l text-muted-foreground">{fmtPct(a.dervingPercentage)}</td>
                      <td className="px-1 py-1 text-right font-bold border-l">{fmtEuro(a.totaalDervingExclBtw)}</td>
                      <td className="px-1 py-1 text-right border-l">{fmtEuro(a.omzetEuro)}</td>
                      <td className={cn(
                        "px-1 py-1 text-right border-l font-bold",
                        a.calcPerc >= 99999 ? "text-destructive" : "text-primary"
                      )}>
                        {fmtCalcPct(a.calcPerc)}
                      </td>
                      {DERV_DAYS.map(d => <td key={d} className="px-1 py-1 text-right border-l text-muted-foreground">{fmtInt(a.dagen[d])}</td>)}
                    </tr>
                  ))}
                </tbody>
                <tfoot className="sticky bottom-0 bg-muted font-bold border-t-2">
                  <tr>
                    <td colSpan={2} className="px-2 py-1.5">TOTAAL</td>
                    <td className="px-1 py-1.5 text-right border-l">{fmtInt(totals.dervStuks)}</td>
                    <td className="px-1 py-1.5 border-l"></td>
                    <td className="px-1 py-1.5 text-right border-l">{fmtEuro(totals.dervEuro)}</td>
                    <td className="px-1 py-1.5 text-right border-l">{fmtEuro(totals.omzetEuro)}</td>
                    <td className="px-1 py-1.5 text-right border-l text-primary">{fmtPct(totals.calcPerc)}</td>
                    {DERV_DAYS.map(d => <td key={d} className="px-1 py-1.5 text-right border-l">{fmtInt(totals.dayTotals[d])}</td>)}
                  </tr>
                </tfoot>
              </table>
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
}