import { useState, useMemo, useEffect } from 'react';
import { NavBar } from '@/components/NavBar';
import { LogoBanner } from '@/components/LogoBanner';
import { AppMenu } from '@/components/AppMenu';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Upload, ArrowUpDown, ArrowUp, ArrowDown, BarChart3 } from 'lucide-react';
import { toast } from 'sonner';
import { parseArticlePdf } from '@/lib/article-parser';
import { saveArticleWeekData, getArticleWeekData, getAvailableArticleWeeks } from '@/lib/article-storage';
import { WeekArticleData, ArticleRow, SALE_DAYS, SALE_DAY_LABELS } from '@/lib/article-types';

type SortField = 'artikelNr' | 'omschrijving' | 'merk' | 'totaalAantal' | 'totaalOmzet' | 'prijs' | SortDayField;
type SortDayField = `dag_${'maandag' | 'dinsdag' | 'woensdag' | 'donderdag' | 'vrijdag' | 'zaterdag' | 'zondag'}`;
type SortDir = 'asc' | 'desc';

export default function Verkoop() {
  const [loading, setLoading] = useState(false);
  const [sortField, setSortField] = useState<SortField>('totaalAantal');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [selectedWeek, setSelectedWeek] = useState<string>('');
  const [compareWeek, setCompareWeek] = useState<string>('');
  const [weekData, setWeekData] = useState<WeekArticleData | null>(null);
  const [compareData, setCompareData] = useState<WeekArticleData | null>(null);

  const availableWeeks = useMemo(() => getAvailableArticleWeeks(), [weekData]);

  // Load most recent week on mount
  useEffect(() => {
    const weeks = getAvailableArticleWeeks();
    if (weeks.length > 0 && !selectedWeek) {
      const last = weeks[weeks.length - 1];
      const key = `${last.year}-W${String(last.week).padStart(2, '0')}`;
      setSelectedWeek(key);
      setWeekData(getArticleWeekData(last.year, last.week));
    }
  }, []);

  const handleUpload = async () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.pdf';
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      setLoading(true);
      try {
        const data = await parseArticlePdf(file);
        saveArticleWeekData(data);
        setWeekData(data);
        const key = `${data.year}-W${String(data.week).padStart(2, '0')}`;
        setSelectedWeek(key);
        toast.success(`${data.articles.length} artikelen geladen voor week ${data.week} (${data.dateRange})`);
      } catch (err: any) {
        console.error(err);
        toast.error('Fout bij het verwerken van de PDF: ' + (err?.message || ''));
      } finally {
        setLoading(false);
      }
    };
    input.click();
  };

  const handleSelectWeek = (key: string) => {
    setSelectedWeek(key);
    const [yearStr, weekStr] = key.split('-W');
    const data = getArticleWeekData(parseInt(yearStr), parseInt(weekStr));
    setWeekData(data);
  };

  const handleSelectCompare = (key: string) => {
    if (key === 'none') {
      setCompareWeek('');
      setCompareData(null);
      return;
    }
    setCompareWeek(key);
    const [yearStr, weekStr] = key.split('-W');
    setCompareData(getArticleWeekData(parseInt(yearStr), parseInt(weekStr)));
  };

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDir(field === 'omschrijving' || field === 'artikelNr' || field === 'merk' ? 'asc' : 'desc');
    }
  };

  const SortIcon = ({ field }: { field: SortField }) => {
    if (sortField !== field) return <ArrowUpDown className="h-3 w-3 opacity-30" />;
    return sortDir === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />;
  };

  // Build comparison map
  const compareMap = useMemo(() => {
    if (!compareData) return null;
    const map = new Map<string, ArticleRow>();
    for (const a of compareData.articles) map.set(a.artikelNr, a);
    return map;
  }, [compareData]);

  const sortedArticles = useMemo(() => {
    if (!weekData) return [];
    const arr = [...weekData.articles];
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
  }, [weekData, sortField, sortDir]);

  const fmt = (n: number, isWeighed: boolean) => {
    if (n === 0) return '-';
    if (isWeighed) return n.toFixed(1);
    return String(Math.round(n));
  };

  const fmtEuro = (n: number) => {
    if (n === 0) return '-';
    return `€${n.toFixed(2).replace('.', ',')}`;
  };

  const DiffBadge = ({ current, previous, isWeighed }: { current: number; previous: number | undefined; isWeighed: boolean }) => {
    if (previous === undefined) return null;
    const diff = current - previous;
    if (diff === 0) return null;
    const color = diff > 0 ? 'text-accent' : 'text-destructive';
    const prefix = diff > 0 ? '+' : '';
    return (
      <span className={`text-[9px] ${color} block`}>
        {prefix}{isWeighed ? diff.toFixed(1) : Math.round(diff)}
      </span>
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
      <main className="max-w-[1400px] mx-auto p-3 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={handleUpload} disabled={loading} size="sm" className="gap-1.5">
            <Upload className="h-3.5 w-3.5" />
            {loading ? 'Verwerken…' : 'PDF Uploaden'}
          </Button>

          {availableWeeks.length > 0 && (
            <Select value={selectedWeek} onValueChange={handleSelectWeek}>
              <SelectTrigger className="w-36 h-8 text-xs">
                <SelectValue placeholder="Kies week" />
              </SelectTrigger>
              <SelectContent>
                {availableWeeks.map(w => {
                  const key = `${w.year}-W${String(w.week).padStart(2, '0')}`;
                  return <SelectItem key={key} value={key}>{w.year} Week {w.week}</SelectItem>;
                })}
              </SelectContent>
            </Select>
          )}

          {availableWeeks.length > 1 && selectedWeek && (
            <Select value={compareWeek || 'none'} onValueChange={handleSelectCompare}>
              <SelectTrigger className="w-44 h-8 text-xs">
                <SelectValue placeholder="Vergelijk met…" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Geen vergelijking</SelectItem>
                {availableWeeks
                  .filter(w => `${w.year}-W${String(w.week).padStart(2, '0')}` !== selectedWeek)
                  .map(w => {
                    const key = `${w.year}-W${String(w.week).padStart(2, '0')}`;
                    return <SelectItem key={key} value={key}>{w.year} Week {w.week}</SelectItem>;
                  })}
              </SelectContent>
            </Select>
          )}
        </div>

        {weekData && (
          <Card>
            <CardHeader className="pb-2 pt-3 px-3">
              <CardTitle className="text-sm flex items-center gap-1.5">
                <BarChart3 className="h-4 w-4" />
                Verkoop Week {weekData.week} — {weekData.year}
                <span className="text-xs text-muted-foreground font-normal ml-2">
                  ({weekData.dateRange}) · {weekData.articles.length} artikelen
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="px-0 pb-2">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="text-[10px]">
                      <TableHead className="w-20 cursor-pointer whitespace-nowrap" onClick={() => toggleSort('artikelNr')}>
                        <div className="flex items-center gap-1">Art.nr <SortIcon field="artikelNr" /></div>
                      </TableHead>
                      <TableHead className="cursor-pointer min-w-[120px]" onClick={() => toggleSort('omschrijving')}>
                        <div className="flex items-center gap-1">Product <SortIcon field="omschrijving" /></div>
                      </TableHead>
                      <TableHead className="cursor-pointer w-14 text-right" onClick={() => toggleSort('prijs')}>
                        <div className="flex items-center gap-1 justify-end">Prijs <SortIcon field="prijs" /></div>
                      </TableHead>
                      {SALE_DAYS.map(day => (
                        <TableHead key={day} className="cursor-pointer text-right w-16" onClick={() => toggleSort(`dag_${day}` as SortField)}>
                          <div className="flex items-center gap-0.5 justify-end">
                            {SALE_DAY_LABELS[day]}
                            <SortIcon field={`dag_${day}` as SortField} />
                          </div>
                        </TableHead>
                      ))}
                      <TableHead className="cursor-pointer text-right w-14 font-bold" onClick={() => toggleSort('totaalAantal')}>
                        <div className="flex items-center gap-1 justify-end">Totaal <SortIcon field="totaalAantal" /></div>
                      </TableHead>
                      <TableHead className="cursor-pointer text-right w-16" onClick={() => toggleSort('totaalOmzet')}>
                        <div className="flex items-center gap-1 justify-end">Omzet <SortIcon field="totaalOmzet" /></div>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sortedArticles.map((article) => {
                      const cmp = compareMap?.get(article.artikelNr);
                      return (
                        <TableRow key={article.artikelNr} className="text-xs">
                          <TableCell className="py-1 font-mono text-[10px] text-muted-foreground">{article.artikelNr}</TableCell>
                          <TableCell className="py-1">
                            <div className="leading-tight">
                              <span className="font-medium">{article.omschrijving}</span>
                              <span className="text-[10px] text-muted-foreground ml-1">{article.inhoud}</span>
                            </div>
                          </TableCell>
                          <TableCell className="py-1 text-right text-muted-foreground">{fmtEuro(article.prijs)}</TableCell>
                          {SALE_DAYS.map(day => (
                            <TableCell key={day} className="py-1 text-right tabular-nums">
                              {fmt(article.dagen[day].aantal, article.isWeighed)}
                              <DiffBadge
                                current={article.dagen[day].aantal}
                                previous={cmp?.dagen[day]?.aantal}
                                isWeighed={article.isWeighed}
                              />
                            </TableCell>
                          ))}
                          <TableCell className="py-1 text-right font-semibold tabular-nums">
                            {fmt(article.totaalAantal, article.isWeighed)}
                            <DiffBadge
                              current={article.totaalAantal}
                              previous={cmp?.totaalAantal}
                              isWeighed={article.isWeighed}
                            />
                          </TableCell>
                          <TableCell className="py-1 text-right tabular-nums text-muted-foreground">
                            {fmtEuro(article.totaalOmzet)}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        )}

        {!weekData && (
          <Card className="border-dashed">
            <CardContent className="py-12 text-center">
              <Upload className="h-8 w-8 mx-auto mb-3 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">
                Upload een PDF met verkoopcijfers om te beginnen.
              </p>
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
}
