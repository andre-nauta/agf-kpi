import { useState, useMemo, useEffect } from 'react';
import { NavBar } from '@/components/NavBar';
import { LogoBanner } from '@/components/LogoBanner';
import { AppMenu } from '@/components/AppMenu';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Upload, ArrowUpDown, ArrowUp, ArrowDown, AlertTriangle, Euro, Percent, Package } from 'lucide-react';
import { toast } from 'sonner';
import { parseDervingPdf } from '@/lib/derving-parser';
import { saveDervingWeek, getDervingWeek, getAvailableDervingWeeks, enrichDervingArticles, EnrichedDervingArticle } from '@/lib/derving-storage';
import { getWeekData, saveWeekData } from '@/lib/kpi-storage';
import { weekTotals } from '@/lib/kpi-types';
import { WeekDervingData, DERV_DAYS, DERV_DAY_LABELS } from '@/lib/derving-types';
import { cn } from '@/lib/utils';
import { ArticleFilterBar } from '@/components/ArticleFilterBar';
import { useArticleMetaFile, matchesArticleFilter } from '@/lib/use-article-meta';

type SortField = 'artikelNr' | 'omschrijving' | 'inhoud' | 'dervingStuks' | 'totaalDervingExclBtw' | 'dervingPercentage' | 'omzetStuks' | 'verkoopprijs' | `dag_${string}`;
type SortDir = 'asc' | 'desc';

function fmtEuro(n: number) { if (n === 0) return '-'; return `€${n.toFixed(2).replace('.', ',')}`; }
function fmtPct(n: number) { if (n === 0) return '-'; return `${n.toFixed(2).replace('.', ',')}%`; }
function fmtInt(n: number) { if (n === 0) return '-'; return String(Math.round(n)); }

export default function Derving() {
  const [loading, setLoading] = useState(false);
  const [sortField, setSortField] = useState<SortField>('totaalDervingExclBtw');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [selectedWeek, setSelectedWeek] = useState<string>('');
  const [weekData, setWeekData] = useState<WeekDervingData | null>(null);
  const [enriched, setEnriched] = useState<EnrichedDervingArticle[]>([]);
  const [refreshTick, setRefreshTick] = useState(0);
  const [bgFilter, setBgFilter] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const metaFile = useArticleMetaFile();

  const availableWeeks = useMemo(() => getAvailableDervingWeeks(), [refreshTick]);

  useEffect(() => {
    const weeks = getAvailableDervingWeeks();
    if (weeks.length > 0 && !selectedWeek) {
      const last = weeks[weeks.length - 1];
      const key = `${last.year}-W${String(last.week).padStart(2, '0')}`;
      setSelectedWeek(key);
      loadAndEnrich(last.year, last.week);
    }
  }, []);

  const loadAndEnrich = (y: number, w: number) => {
    const data = getDervingWeek(y, w);
    if (!data) { setWeekData(null); setEnriched([]); return; }
    setWeekData(data);
    setEnriched(enrichDervingArticles(y, w, data.articles));
  };

  const syncToKpi = (data: WeekDervingData) => {
    const wd = getWeekData(data.year, data.week);
    const totals = weekTotals(wd);
    const omzet = totals.omzet;
    wd.dervingEuro = Math.round(data.totaalDervingEuro);
    wd.dervingPercentage = omzet > 0 ? Math.round((data.totaalDervingEuro / omzet) * 10000) / 100 : 0;
    saveWeekData(wd);
  };

  const handleUpload = async () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.pdf';
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      setLoading(true);
      try {
        const data = await parseDervingPdf(file);
        if (data.articles.length === 0) {
          toast.error('Geen artikelen gevonden in PDF.');
          return;
        }
        saveDervingWeek(data);
        syncToKpi(data);
        loadAndEnrich(data.year, data.week);
        const key = `${data.year}-W${String(data.week).padStart(2, '0')}`;
        setSelectedWeek(key);
        setRefreshTick(t => t + 1);
        toast.success(`${data.articles.length} dervingsregels geladen voor week ${data.week}`);
      } catch (err: any) {
        console.error(err);
        toast.error('Fout bij verwerken PDF: ' + (err?.message || ''));
      } finally { setLoading(false); }
    };
    input.click();
  };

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
    let arr = [...enriched];
    // pas naam-override toe
    arr = arr.map(a => ({
      ...a,
      omschrijving: metaFile.meta[a.artikelNr]?.naamOverride || a.omschrijving,
    }));
    if (bgFilter || tagFilter) {
      arr = arr.filter(a => matchesArticleFilter(a.artikelNr, metaFile.meta, bgFilter, tagFilter));
    }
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

  const euroStats = useMemo(() => {
    if (sorted.length === 0) return { min: 0, max: 0, avg: 0 };
    const values = sorted.map(a => a.totaalDervingExclBtw).filter(v => v > 0);
    if (values.length === 0) return { min: 0, max: 0, avg: 0 };
    return {
      min: Math.min(...values),
      max: Math.max(...values),
      avg: values.reduce((a, b) => a + b, 0) / values.length
    };
  }, [sorted]);

  const getEuroColor = (value: number) => {
    const s = euroStats;
    if (!s || value <= 0 || s.avg === 0) return '';
    if (value > s.avg) {
      const range = s.max - s.avg;
      const intensity = range > 0 ? (value - s.avg) / range : 0;
      const gb = Math.round(255 - 135 * intensity);
      return `rgb(255, ${gb}, ${gb})`;
    } else if (value < s.avg) {
      const range = s.avg - s.min;
      const intensity = range > 0 ? (s.avg - value) / range : 0;
      const rb = Math.round(255 - 135 * intensity);
      return `rgb(${rb}, 255, ${rb})`;
    }
    return '';
  };

  const linkedKpi = useMemo(() => {
    if (!weekData) return null;
    const wd = getWeekData(weekData.year, weekData.week);
    const totals = weekTotals(wd);
    const omzet = totals.omzet;
    const pct = omzet > 0 ? (weekData.totaalDervingEuro / omzet) * 100 : 0;
    return { weekOmzet: omzet, pct };
  }, [weekData, refreshTick]);

  const pctColor = (p: number) => p === 0 ? 'bg-muted/30 border-border' : p <= 2 ? 'bg-accent/5 border-accent/20' : 'bg-destructive/5 border-destructive/20';
  const pctText = (p: number) => p === 0 ? 'text-muted-foreground' : p <= 2 ? 'text-accent' : 'text-destructive';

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
          <Button onClick={handleUpload} disabled={loading} size="sm" className="gap-1.5 h-7 text-xs">
            <Upload className="h-3 w-3" />
            {loading ? 'Verwerken…' : 'Derving PDF Uploaden'}
          </Button>
          {availableWeeks.length > 0 && (
            <Select value={selectedWeek} onValueChange={handleSelectWeek}>
              <SelectTrigger className="w-36 h-7 text-xs"><SelectValue placeholder="Kies week" /></SelectTrigger>
              <SelectContent>
                {availableWeeks.map(w => {
                  const k = `${w.year}-W${String(w.week).padStart(2, '0')}`;
                  return <SelectItem key={k} value={k}>{w.year} Week {w.week}</SelectItem>;
                })}
              </SelectContent>
            </Select>
          )}
          <ArticleFilterBar
            bestelgroep={bgFilter}
            tag={tagFilter}
            onChange={c => {
              if (c.bestelgroep !== undefined) setBgFilter(c.bestelgroep);
              if (c.tag !== undefined) setTagFilter(c.tag);
            }} />
        </div>

        {weekData && linkedKpi && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Card className={pctColor(linkedKpi.pct)}>
              <CardContent className="p-3">
                <div className="flex items-center gap-1 mb-1">
                  <Euro className="h-3 w-3 text-muted-foreground" />
                  <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">Totaal derving</p>
                </div>
                <p className="text-xl font-bold">€{weekData.totaalDervingEuro.toFixed(2).replace('.', ',')}</p>
                <p className="text-[10px] text-muted-foreground mt-1">excl. btw</p>
              </CardContent>
            </Card>
            <Card className={pctColor(linkedKpi.pct)}>
              <CardContent className="p-3">
                <div className="flex items-center gap-1 mb-1">
                  <Percent className="h-3 w-3 text-muted-foreground" />
                  <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">Derving %</p>
                </div>
                <p className={`text-xl font-bold ${pctText(linkedKpi.pct)}`}>
                  {linkedKpi.pct > 0 ? linkedKpi.pct.toFixed(2).replace('.', ',') + '%' : '—'}
                </p>
                <p className="text-[10px] text-muted-foreground mt-1">doel ≤ 2,00%</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-3">
                <div className="flex items-center gap-1 mb-1">
                  <Package className="h-3 w-3 text-muted-foreground" />
                  <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">Derving stuks</p>
                </div>
                <p className="text-xl font-bold">{weekData.totaalDervingStuks.toLocaleString('nl-NL')}</p>
                <p className="text-[10px] text-muted-foreground mt-1">{weekData.articles.length} artikelen</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-3">
                <div className="flex items-center gap-1 mb-1">
                  <AlertTriangle className="h-3 w-3 text-muted-foreground" />
                  <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">Weekomzet</p>
                </div>
                <p className="text-xl font-bold">{linkedKpi.weekOmzet > 0 ? '€' + linkedKpi.weekOmzet.toLocaleString('nl-NL', { maximumFractionDigits: 0 }) : '—'}</p>
                <p className="text-[10px] text-muted-foreground mt-1">incl. btw</p>
              </CardContent>
            </Card>
          </div>
        )}

        {weekData && (
          <Card>
            <CardHeader className="py-2 px-2">
              <CardTitle className="text-xs flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5 text-primary" />
                Derving Week {weekData.week} — {weekData.year}
                <span className="text-[10px] text-muted-foreground font-normal ml-1">
                  ({weekData.dateRange}) · {weekData.articles.length} artikelen
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-[10px]" style={{ borderCollapse: 'collapse' }}>
                  <thead>
                    <tr className="border-b bg-muted/50">
                      <th className="px-1 py-1 text-left font-semibold cursor-pointer whitespace-nowrap" onClick={() => toggleSort('artikelNr')}>
                        <span className="flex items-center gap-0.5">Art.nr <SortIcon f="artikelNr" /></span>
                      </th>
                      <th className="px-1 py-1 text-left font-semibold cursor-pointer" onClick={() => toggleSort('omschrijving')}>
                        <span className="flex items-center gap-0.5">Product <SortIcon f="omschrijving" /></span>
                      </th>
                      <th className="px-1 py-1 text-left font-semibold cursor-pointer border-l" onClick={() => toggleSort('inhoud')}>
                        <span className="flex items-center gap-0.5">Inhoud <SortIcon f="inhoud" /></span>
                      </th>
                      <th className="px-1 py-1 text-right font-bold cursor-pointer border-l" onClick={() => toggleSort('dervingStuks')}>
                        <span className="flex items-center gap-0.5 justify-end">Derv. <SortIcon f="dervingStuks" /></span>
                      </th>
                      <th className="px-1 py-1 text-right font-semibold cursor-pointer border-l" onClick={() => toggleSort('dervingPercentage')}>
                        <span className="flex items-center gap-0.5 justify-end">% <SortIcon f="dervingPercentage" /></span>
                      </th>
                      <th className="px-1 py-1 text-right font-semibold cursor-pointer border-l" onClick={() => toggleSort('omzetStuks')}>
                        <span className="flex items-center gap-0.5 justify-end">Verk. <SortIcon f="omzetStuks" /></span>
                      </th>
                      <th className="px-1 py-1 text-right font-bold cursor-pointer border-l" onClick={() => toggleSort('totaalDervingExclBtw')}>
                        <span className="flex items-center gap-0.5 justify-end">€ <SortIcon f="totaalDervingExclBtw" /></span>
                      </th>
                      {DERV_DAYS.map(d => (
                        <th key={d} className="px-1 py-1 text-right font-semibold cursor-pointer border-l" onClick={() => toggleSort(`dag_${d}` as SortField)}>
                          <span className="flex items-center gap-0.5 justify-end">
                            {DERV_DAY_LABELS[d]} <SortIcon f={`dag_${d}` as SortField} />
                          </span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {sorted.map((a) => (
                      <tr key={a.artikelNr} className="border-b hover:bg-muted/30">
                        <td className="px-1 py-0.5 font-mono text-[9px] text-muted-foreground">{a.artikelNr}</td>
                        <td className="px-1 py-0.5">
                          <span className="font-medium">{a.omschrijving}</span>
                        </td>
                        <td className="px-1 py-0.5 border-l text-muted-foreground">
                          {a.inhoud || '-'}
                        </td>
                        <td className="px-1 py-0.5 text-right tabular-nums border-l font-bold">{fmtInt(a.dervingStuks)}</td>
                        <td className={cn(
                          "px-1 py-0.5 text-right tabular-nums border-l",
                          a.dervingPercentage >= 100 ? "text-destructive font-bold" : a.dervingPercentage > 50 ? "text-destructive" : "text-muted-foreground"
                        )}>
                          {fmtPct(a.dervingPercentage)}
                        </td>
                        <td className="px-1 py-0.5 text-right tabular-nums border-l text-muted-foreground">{fmtInt(a.omzetStuks)}</td>
                        <td className="px-1 py-0.5 text-right tabular-nums border-l font-bold" style={{ backgroundColor: getEuroColor(a.totaalDervingExclBtw) }}>
                          {fmtEuro(a.totaalDervingExclBtw)}
                        </td>
                        {DERV_DAYS.map(d => (
                          <td key={d} className="px-1 py-0.5 text-right tabular-nums border-l text-muted-foreground">{fmtInt(a.dagen[d])}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 bg-muted/30 font-bold">
                      <td className="px-1 py-1" colSpan={3}>Totaal</td>
                      <td className="px-1 py-1 text-right tabular-nums border-l">{fmtInt(weekData.totaalDervingStuks)}</td>
                      <td className="px-1 py-1 text-right tabular-nums border-l">{linkedKpi && linkedKpi.pct > 0 ? fmtPct(linkedKpi.pct) : '-'}</td>
                      <td className="px-1 py-1 text-right tabular-nums border-l">{fmtInt(weekData.totaalOmzetStuks)}</td>
                      <td className="px-1 py-1 text-right tabular-nums border-l">€{weekData.totaalDervingEuro.toFixed(2).replace('.', ',')}</td>
                      {DERV_DAYS.map(d => {
                        const tot = sorted.reduce((s, a) => s + (a.dagen[d] || 0), 0);
                        return <td key={d} className="px-1 py-1 text-right tabular-nums border-l">{fmtInt(tot)}</td>;
                      })}
                    </tr>
                  </tfoot>
                </table>
              </div>
            </CardContent>
          </Card>
        )}

        {!weekData && (
          <Card className="border-dashed">
            <CardContent className="py-12 text-center">
              <Upload className="h-8 w-8 mx-auto mb-3 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">Upload een dervings-PDF om te beginnen.</p>
              <p className="text-[11px] text-muted-foreground mt-2">De 'Inhoud' wordt automatisch opgehaald uit je geüploade verkoopgegevens.</p>
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
}