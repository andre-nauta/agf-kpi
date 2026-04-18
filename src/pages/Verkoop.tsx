import { useState, useMemo, useEffect } from 'react';
import { NavBar } from '@/components/NavBar';
import { LogoBanner } from '@/components/LogoBanner';
import { AppMenu } from '@/components/AppMenu';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Upload, ArrowUpDown, ArrowUp, ArrowDown, BarChart3, Package, Weight, TrendingUp, TrendingDown, Percent } from 'lucide-react';
import { toast } from 'sonner';
import { parseArticlePdf } from '@/lib/article-parser';
import { saveArticleWeekData, getArticleWeekData, getAvailableArticleWeeks } from '@/lib/article-storage';
import { WeekArticleData, ArticleRow, SALE_DAYS, SALE_DAY_LABELS, SaleDay } from '@/lib/article-types';

type SortField = 'artikelNr' | 'omschrijving' | 'merk' | 'totaalAantal' | 'totaalOmzet' | 'prijs' | SortDayField;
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

function fmtPct(cur: number, prev: number) {
  if (prev === 0) return '-';
  const pct = ((cur - prev) / prev) * 100;
  if (Math.abs(pct) < 0.05) return '-';
  return (pct > 0 ? '+' : '') + pct.toFixed(0) + '%';
}

function diffColor(cur: number, prev: number) {
  if (prev === 0 || cur === prev) return '';
  return cur > prev ? 'text-green-600' : 'text-red-600';
}

function KpiCard({ label, icon: Icon, value, compareValue, unit, active, onClick }: {
  label: string; icon: React.ElementType; value: number; compareValue?: number; unit: string;
  active?: boolean; onClick?: () => void;
}) {
  const hasCompare = compareValue !== undefined && compareValue > 0;
  const idx = hasCompare ? (value / compareValue!) * 100 : 0;
  const isUp = idx >= 100;
  const TrendIcon = isUp ? TrendingUp : TrendingDown;
  const trendColor = isUp ? 'text-accent' : 'text-destructive';
  const bgClass = !hasCompare ? '' : isUp ? 'bg-accent/5 border-accent/20' : 'bg-destructive/5 border-destructive/20';
  const d = hasCompare ? value - compareValue! : 0;
  const diffDisplay = (d >= 0 ? '+' : '') + d.toLocaleString('nl-NL', { maximumFractionDigits: unit === 'kg' ? 1 : 0 });
  const pctDisplay = hasCompare ? ((d >= 0 ? '+' : '') + ((d / compareValue!) * 100).toFixed(1) + '%') : '';

  return (
    <Card className={`relative overflow-hidden cursor-pointer transition-all ${bgClass} ${active ? 'ring-2 ring-primary' : ''}`} onClick={onClick}>
      <CardContent className="p-3">
        <div className="flex items-center justify-between mb-1">
          <div className="flex items-center gap-1">
            <Icon className="h-3 w-3 text-muted-foreground" />
            <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
          </div>
          {hasCompare && <TrendIcon className={`h-3.5 w-3.5 ${trendColor}`} />}
        </div>
        <div className="flex items-baseline gap-1.5">
          <p className="text-lg font-bold leading-tight">
            {value.toLocaleString('nl-NL', { maximumFractionDigits: unit === 'kg' ? 1 : 0 })}
          </p>
          <span className="text-[10px] text-muted-foreground">{unit}</span>
          {hasCompare && <span className={`text-[10px] font-semibold ${trendColor}`}>{pctDisplay}</span>}
        </div>
        {hasCompare && (
          <div className="mt-1 flex gap-3 text-[10px] text-muted-foreground">
            <span>Vorig: {compareValue!.toLocaleString('nl-NL', { maximumFractionDigits: unit === 'kg' ? 1 : 0 })}</span>
            <span className={trendColor}>{diffDisplay}</span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function Verkoop() {
  const [loading, setLoading] = useState(false);
  const [sortField, setSortField] = useState<SortField>('totaalAantal');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [selectedWeek, setSelectedWeek] = useState<string>('');
  const [compareWeek, setCompareWeek] = useState<string>('');
  const [weekData, setWeekData] = useState<WeekArticleData | null>(null);
  const [compareData, setCompareData] = useState<WeekArticleData | null>(null);
  const [filterType, setFilterType] = useState<'all' | 'stuks' | 'gewicht'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedArticleNr, setSelectedArticleNr] = useState<string | null>(null);

  const availableWeeks = useMemo(() => getAvailableArticleWeeks(), [weekData]);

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
    setWeekData(getArticleWeekData(parseInt(yearStr), parseInt(weekStr)));
  };

  const handleSelectCompare = (key: string) => {
    if (key === 'none') { setCompareWeek(''); setCompareData(null); return; }
    setCompareWeek(key);
    const [yearStr, weekStr] = key.split('-W');
    setCompareData(getArticleWeekData(parseInt(yearStr), parseInt(weekStr)));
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
  
  let arr = [...weekData.articles];
  
  // 1. Filter op type (Stuks/Gewicht)
  if (filterType === 'stuks') arr = arr.filter(a => !a.isWeighed);
  if (filterType === 'gewicht') arr = arr.filter(a => a.isWeighed);
  
  // 2. NIEUW: Filter op zoekterm (omschrijving of artikelnummer)
  if (searchTerm) {
    const term = searchTerm.toLowerCase();
    arr = arr.filter(a => 
      a.omschrijving.toLowerCase().includes(term) || 
      a.artikelNr.toLowerCase().includes(term)
    );
  }

  // 3. Sorteren
  arr.sort((a, b) => {
    // ... bestaande sorteer logica ...
    let va: any, vb: any;
    if (sortField.startsWith('dag_')) {
      const day = sortField.replace('dag_', '') as any;
      va = a.dagen[day]?.aantal ?? 0; vb = b.dagen[day]?.aantal ?? 0;
    } else { 
      va = (a as any)[sortField]; vb = (b as any)[sortField]; 
    }
    
    if (typeof va === 'string') {
      const cmp = va.localeCompare(vb);
      return sortDir === 'asc' ? cmp : -cmp;
    }
    return sortDir === 'asc' ? va - vb : vb - va;
  });
  
  return arr;
}, [weekData, sortField, sortDir, filterType, searchTerm]); // Voeg searchTerm toe aan dependency array

  const articleHistory = useMemo(() => {
  if (!selectedArticleNr) return [];
  
  // Haal alle beschikbare weken op [cite: 30]
  const weeks = getAvailableArticleWeeks();
  
  return weeks.map(w => {
    const data = getArticleWeekData(w.year, w.week);
    const article = data?.articles.find(a => a.artikelNr === selectedArticleNr);
    return {
      year: w.year,
      week: w.week,
      dateRange: data?.dateRange,
      article: article
    };
  }).filter(h => h.article !== undefined) // Alleen weken tonen waarin het artikel bestond
    .reverse(); // Nieuwste weken bovenaan
}, [selectedArticleNr]);
  
  
  // KPI totals
  const kpiTotals = useMemo(() => {
    if (!weekData) return { stuks: 0, gewicht: 0 };
    let stuks = 0, gewicht = 0;
    for (const a of weekData.articles) {
      if (a.isWeighed) gewicht += a.totaalAantal;
      else stuks += a.totaalAantal;
    }
    return { stuks, gewicht };
  }, [weekData]);

  const kpiCompare = useMemo(() => {
    if (!compareData) return null;
    let stuks = 0, gewicht = 0;
    for (const a of compareData.articles) {
      if (a.isWeighed) gewicht += a.totaalAantal;
      else stuks += a.totaalAantal;
    }
    return { stuks, gewicht };
  }, [compareData]);

  const hasCompare = !!compareMap;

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
        {/* Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={handleUpload} disabled={loading} size="sm" className="gap-1.5 h-7 text-xs">
            <Upload className="h-3 w-3" />
            {loading ? 'Verwerken…' : 'PDF Uploaden'}
          </Button>
          {availableWeeks.length > 0 && (
            <Select value={selectedWeek} onValueChange={handleSelectWeek}>
              <SelectTrigger className="w-36 h-7 text-xs"><SelectValue placeholder="Kies week" /></SelectTrigger>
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
              <SelectTrigger className="w-44 h-7 text-xs"><SelectValue placeholder="Vergelijk met…" /></SelectTrigger>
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

        {/* KPI Cards */}
        {weekData && (
          <div className="grid grid-cols-2 gap-3">
            <KpiCard label="Stuks artikelen" icon={Package} value={kpiTotals.stuks} compareValue={kpiCompare?.stuks} unit="st" active={filterType === 'stuks'} onClick={() => setFilterType(f => f === 'stuks' ? 'all' : 'stuks')} />
            <KpiCard label="Gewicht artikelen" icon={Weight} value={kpiTotals.gewicht} compareValue={kpiCompare?.gewicht} unit="kg" active={filterType === 'gewicht'} onClick={() => setFilterType(f => f === 'gewicht' ? 'all' : 'gewicht')} />
          </div>
        )}

        {/* Verkoopdetails */}
{selectedArticleNr && articleHistory.length > 0 && (
  <Card className="border-primary/50 shadow-md">
    <CardHeader className="py-2 px-3 bg-primary/5 flex flex-row items-center justify-between">
      <CardTitle className="text-sm">
        Verkoophistorie: {articleHistory[0].article?.omschrijving} ({selectedArticleNr})
      </CardTitle>
      <Button variant="ghost" size="sm" onClick={() => setSelectedArticleNr(null)} className="h-6 text-[10px]">Sluiten</Button>
    </CardHeader>
    <CardContent className="p-0 overflow-x-auto">
      <table className="w-full text-[10px] border-collapse">
        <thead>
          <tr className="bg-muted border-b">
            <th className="px-2 py-1 text-left">Week</th>
            <th className="px-2 py-1 text-right border-l">Totaal</th>
            <th className="px-2 py-1 text-right border-l">Prijs</th>
            <th className="px-2 py-1 text-right border-l">Gem. Prijs</th>
            {SALE_DAYS.map(day => (
              <th key={day} className="px-2 py-1 text-right border-l">{SALE_DAY_LABELS[day]}</th>
            ))}
            <th className="px-2 py-1 text-right border-l">Omzet</th>
          </tr>
        </thead>
        <tbody>
          {articleHistory.map((h) => {
            const art = h.article!;
            const gemPrijs = art.totaalAantal > 0 ? art.totaalOmzet / art.totaalAantal : 0;
            // Gebruik je nieuwe 20 cent drempel [cite: 70, 97]
            const isActie = art.prijs > 0 && (art.prijs - gemPrijs) > 0.20;

            return (
              <tr key={`${h.year}-${h.week}`} className={`border-b ${isActie ? 'bg-red-50 dark:bg-red-950/30' : ''}`}>
                <td className="px-2 py-1 font-medium">{String(h.year).slice(-2)}-{String(h.week).padStart(2, '0')}</td>
                <td className="px-2 py-1 text-right font-bold border-l">{fmtNum(art.totaalAantal, art.isWeighed)}</td>
                <td className="px-2 py-1 text-right border-l text-muted-foreground">{fmtEuro(art.prijs)}</td>
                <td className={`px-2 py-1 text-right border-l ${isActie ? 'text-red-600 font-medium' : 'text-muted-foreground'}`}>{gemPrijs > 0 ? fmtEuro(gemPrijs) : '-'}</td>
                
                {SALE_DAYS.map(day => (
                  <td key={day} className="px-2 py-1 text-right border-l">{fmtNum(art.dagen[day].aantal, art.isWeighed)}</td>
                ))}
                <td className="px-2 py-1 text-right border-l text-muted-foreground">{fmtEuro(art.totaalOmzet)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </CardContent>
  </Card>
)}

        
{/* Product Filter */}
{weekData && (
  <div className="relative">
    <input
      type="text"
      placeholder="Zoek op productnaam of artikelnummer..."
      className="w-full h-9 px-3 text-xs rounded-md border border-input bg-background ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
      value={searchTerm}
      onChange={(e) => setSearchTerm(e.target.value)}
    />
    {searchTerm && (
      <button 
        className="absolute right-2 top-2 text-muted-foreground hover:text-foreground text-[10px]"
        onClick={() => setSearchTerm('')}
      >
        Wissen
      </button>
    )}
  </div>
)}
        
        {/* Article Table */}
        {weekData && (
          <Card>
            <CardHeader className="py-2 px-2">
              <CardTitle className="text-xs flex items-center gap-1.5">
                <BarChart3 className="h-3.5 w-3.5 text-primary" />
                Verkoop Week {weekData.week} — {weekData.year}
                <span className="text-[10px] text-muted-foreground font-normal ml-1">
                  ({weekData.dateRange}) · {weekData.articles.length} artikelen
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-auto max-h-[70vh]"> 
{/* 'max-h-[70vh]' zorgt ervoor dat de tabel na een bepaalde hoogte gaat scrollen binnen de kaart */}
                <table className="w-full text-[10px] border-separate border-spacing-0">
  <thead>
    <tr className="bg-muted/50">
      {/* Voeg 'sticky top-0 z-10' toe aan elke 'th' en zorg voor een achtergrondkleur */}
      <th className="sticky top-0 z-10 bg-card px-1 py-1 text-left font-semibold cursor-pointer whitespace-nowrap border-b" onClick={() => toggleSort('artikelNr')}>
        <span className="flex items-center gap-0.5">Art.nr <SortIcon field="artikelNr" /></span>
      </th>
      <th className="sticky top-0 z-10 bg-card px-1 py-1 text-left font-semibold cursor-pointer border-b" onClick={() => toggleSort('omschrijving')}>
        <span className="flex items-center gap-0.5">Product <SortIcon field="omschrijving" /></span>
      </th>
      <th className="sticky top-0 z-10 bg-card px-1 py-1 text-right font-bold cursor-pointer border-l border-b" onClick={() => toggleSort('totaalAantal')}>
        <span className="flex items-center gap-0.5 justify-end">Totaal <SortIcon field="totaalAantal" /></span>
      </th>
      <th className="sticky top-0 z-10 bg-card px-1 py-1 text-right font-semibold cursor-pointer border-l border-b" onClick={() => toggleSort('prijs')}>
        <span className="flex items-center gap-0.5 justify-end">Prijs <SortIcon field="prijs" /></span>
      </th>
      {SALE_DAYS.map(day => (
        <th key={day} className="sticky top-0 z-10 bg-card px-1 py-1 text-right font-semibold cursor-pointer border-l border-b" onClick={() => toggleSort(`dag_${day}` as SortField)}>
          <span className="flex items-center gap-0.5 justify-end">
            {SALE_DAY_LABELS[day]} <SortIcon field={`dag_${day}` as SortField} />
          </span>
        </th>
      ))}
      <th className="sticky top-0 z-10 bg-card px-1 py-1 text-right font-semibold cursor-pointer border-l border-b" onClick={() => toggleSort('totaalOmzet')}>
        <span className="flex items-center gap-0.5 justify-end">Omzet <SortIcon field="totaalOmzet" /></span>
      </th>
      <th className="sticky top-0 z-10 bg-card px-1 py-1 text-right font-semibold border-l border-b whitespace-nowrap">
        <span className="flex items-center gap-0.5 justify-end">Gem. prijs</span>
      </th>
    </tr>
  </thead>
                  <tbody>
                    {sortedArticles.map((article) => {
                      const cmp = compareMap?.get(article.artikelNr);
                      // Bereken gemiddelde verkoopprijs
                      const gemPrijs = article.totaalAantal > 0 ? article.totaalOmzet / article.totaalAantal : 0;
                      // Artikel is in aanbieding als gem. prijs meer dan 20 cent lager is dan de normale prijs
                      const isAanbieding = gemPrijs > 0 && article.prijs > 0 && (article.prijs - gemPrijs) > 0.20;
                      
                      return (
                        <tr key={article.artikelNr} 
                          className={`border-b hover:bg-muted/30 cursor-pointer ${isAanbieding ? 'bg-red-50 dark:bg-red-950/30' : ''} ${selectedArticleNr === article.artikelNr ? 'ring-2 ring-primary ring-inset' : ''}`}
                          onClick={() => setSelectedArticleNr(article.artikelNr === selectedArticleNr ? null : article.artikelNr)}
                          >
                          {/* Art.nr */}
                          <td className="px-1 py-0.5 font-mono text-[9px] text-muted-foreground align-top">
                            {article.artikelNr}
                          </td>
                          {/* Product */}
                          <td className="px-1 py-0.5 align-top">
                            <div className="leading-tight">
                              <span className="font-medium">{article.omschrijving}</span>
                              <span className="text-[9px] text-muted-foreground ml-0.5">{article.inhoud}</span>
                            </div>
                          </td>
                          {/* Totaal (verplaatst naar rechts van Product) */}
                          <td className="px-1 py-0.5 text-right tabular-nums border-l align-top">
                            <div className="leading-tight">
                              <div className="font-bold">{fmtNum(article.totaalAantal, article.isWeighed)}</div>
                              {hasCompare && (
                                <div className="text-[9px] text-muted-foreground">
                                  {cmp ? fmtNum(cmp.totaalAantal, article.isWeighed) : '-'}
                                </div>
                              )}
                              {hasCompare && cmp && (
                                <div className="flex gap-1 justify-end">
                                  <span className={`text-[8px] font-semibold ${diffColor(article.totaalAantal, cmp.totaalAantal)}`}>
                                    {fmtDiff(article.totaalAantal, cmp.totaalAantal, article.isWeighed)}
                                  </span>
                                  <span className={`text-[8px] font-semibold ${diffColor(article.totaalAantal, cmp.totaalAantal)}`}>
                                    {fmtPct(article.totaalAantal, cmp.totaalAantal)}
                                  </span>
                                </div>
                              )}
                            </div>
                          </td>
                          {/* Prijs */}
                          <td className="px-1 py-0.5 text-right text-muted-foreground align-top tabular-nums border-l">
                            {fmtEuro(article.prijs)}
                          </td>
                          {/* Day columns */}
                          {SALE_DAYS.map(day => {
                            const val = article.dagen[day].aantal;
                            const cmpVal = cmp?.dagen[day]?.aantal;
                            return (
                              <td key={day} className="px-1 py-0.5 text-right tabular-nums border-l align-top">
                                <div className="leading-tight">
                                  <div className="font-medium">{fmtNum(val, article.isWeighed)}</div>
                                  {hasCompare && (
                                    <div className="text-[9px] text-muted-foreground">
                                      {cmpVal !== undefined ? fmtNum(cmpVal, article.isWeighed) : '-'}
                                    </div>
                                  )}
                                  {hasCompare && cmpVal !== undefined && (
                                    <div className="flex gap-1 justify-end">
                                      <span className={`text-[8px] ${diffColor(val, cmpVal)}`}>
                                        {fmtDiff(val, cmpVal, article.isWeighed)}
                                      </span>
                                      <span className={`text-[8px] ${diffColor(val, cmpVal)}`}>
                                        {fmtPct(val, cmpVal)}
                                      </span>
                                    </div>
                                  )}
                                </div>
                              </td>
                            );
                          })}
                          {/* Omzet */}
                          <td className="px-1 py-0.5 text-right tabular-nums text-muted-foreground border-l align-top">
                            <div className="leading-tight">
                              <div>{fmtEuro(article.totaalOmzet)}</div>
                              {hasCompare && cmp && (
                                <>
                                  <div className="text-[9px]">{fmtEuro(cmp.totaalOmzet)}</div>
                                  <div className={`text-[8px] ${diffColor(article.totaalOmzet, cmp.totaalOmzet)}`}>
                                    {fmtPct(article.totaalOmzet, cmp.totaalOmzet)}
                                  </div>
                                </>
                              )}
                            </div>
                          </td>
                          {/* Gemiddelde prijs */}
                          <td className={`px-1 py-0.5 text-right tabular-nums border-l align-top ${isAanbieding ? 'text-red-600 font-medium' : 'text-muted-foreground'}`}>
                            {gemPrijs > 0 ? fmtEuro(gemPrijs) : '-'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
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
