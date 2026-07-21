import { useState, useMemo, useEffect } from 'react';
import { Header } from '@/components/Header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, ResponsiveContainer } from 'recharts';
import { BarChart3, Package, Weight, TrendingUp, TrendingDown, Users } from 'lucide-react';
import { getArticleWeekData, getAvailableArticleWeeks } from '@/lib/article-storage';
import { getWeekData } from '@/lib/kpi-storage';
import { WeekArticleData, SALE_DAYS, SALE_DAY_LABELS, SaleDay } from '@/lib/article-types';
import { cn } from '@/lib/utils';
import React from 'react';
import { ArticleFilterBar } from '@/components/ArticleFilterBar';
import { useArticleMetaFile, matchesArticleFilter } from '@/lib/use-article-meta';
import { getDateFromWeekAndDay } from '@/lib/weather-service';
import { getWeatherForDate } from '@/lib/weather-storage';
import { getTemperatureColor } from '@/lib/weather-colors-storage';

const DAY_FULL_LABELS: Record<SaleDay, string> = {
  maandag: 'Maandag',
  dinsdag: 'Dinsdag',
  woensdag: 'Woensdag',
  donderdag: 'Donderdag',
  vrijdag: 'Vrijdag',
  zaterdag: 'Zaterdag',
};

const CHART_COLORS = {
  primary: 'hsl(var(--primary))',
  secondary: 'hsl(var(--accent))',
  muted: 'hsl(var(--muted-foreground))',
};

function KpiCard({ label, icon: Icon, value, compareValue, unit }: {
  label: string; icon: React.ElementType; value: number; compareValue?: number; unit: string;
}) {
  const hasCompare = compareValue !== undefined && compareValue > 0;
  const idx = hasCompare ? (value / compareValue!) * 100 : 0;
  const isUp = idx >= 100;
  const TrendIcon = isUp ? TrendingUp : TrendingDown;
  const trendColor = isUp ? 'text-accent' : 'text-destructive';
  const bgClass = hasCompare ? (isUp ? 'bg-accent/5 border-accent/20' : 'bg-destructive/5 border-destructive/20') : '';

  return (
    <Card className={cn("relative overflow-hidden", bgClass)}>
      <CardContent className="p-3">
        <div className="flex items-center justify-between mb-1">
          <div className="flex items-center gap-1">
            <Icon className="h-3 w-3 text-muted-foreground" />
            <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
          </div>
          {hasCompare && <TrendIcon className={cn("h-3.5 w-3.5", trendColor)} />}
        </div>
        <div className="flex items-baseline gap-1.5">
          <p className="text-xl font-bold leading-tight">
            {value.toLocaleString('nl-NL', { maximumFractionDigits: unit === 'kg' ? 1 : 0 })}
          </p>
          <span className="text-[10px] text-muted-foreground">{unit}</span>
          {hasCompare && (
            <span className={cn("text-[10px] font-semibold ml-auto", trendColor)}>
              {((value / compareValue! - 1) * 100).toFixed(1)}%
            </span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

export default function VerkoopStatistieken() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [selectedWeek, setSelectedWeek] = useState<string>('');
  const [compareWeek, setCompareWeek] = useState<string>('');
  const [weekData, setWeekData] = useState<WeekArticleData | null>(null);
  const [compareData, setCompareData] = useState<WeekArticleData | null>(null);
  const [bestelgroepFilter, setBestelgroepFilter] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const metaFile = useArticleMetaFile();
  const meta = metaFile.meta;

  const filterArticle = (nr: string) =>
    matchesArticleFilter(nr, meta, bestelgroepFilter, tagFilter);

  const availableWeeks = useMemo(() => getAvailableArticleWeeks().reverse(), []);

  useEffect(() => {
    const weeks = getAvailableArticleWeeks();
    if (weeks.length > 0 && !selectedWeek) {
      const last = weeks[weeks.length - 1];
      const key = `${last.year}-W${String(last.week).padStart(2, '0')}`;
      setSelectedWeek(key);
      setWeekData(getArticleWeekData(last.year, last.week));
    }
  }, []);

  const handleSelectWeek = (key: string) => {
    setSelectedWeek(key);
    const [y, w] = key.split('-W');
    setWeekData(getArticleWeekData(parseInt(y), parseInt(w)));
  };

  const handleSelectCompare = (key: string) => {
    if (key === 'none') { setCompareWeek(''); setCompareData(null); return; }
    setCompareWeek(key);
    const [y, w] = key.split('-W');
    setCompareData(getArticleWeekData(parseInt(y), parseInt(w)));
  };

  const currentTotals = useMemo(() => {
    if (!weekData) return { stuks: 0, gewicht: 0 };
    let s = 0, g = 0;
    for (const a of weekData.articles) {
      if (!filterArticle(a.artikelNr)) continue;
      if (a.isWeighed) g += a.totaalAantal; else s += a.totaalAantal;
    }
    return { stuks: s, gewicht: g };
  }, [weekData, meta, bestelgroepFilter, tagFilter]);

  const compareTotals = useMemo(() => {
    if (!compareData) return null;
    let s = 0, g = 0;
    for (const a of compareData.articles) {
      if (!filterArticle(a.artikelNr)) continue;
      if (a.isWeighed) g += a.totaalAantal; else s += a.totaalAantal;
    }
    return { stuks: s, gewicht: g };
  }, [compareData, meta, bestelgroepFilter, tagFilter]);

  const dayChartData = useMemo(() => {
    if (!weekData) return [];
    return SALE_DAYS.map(day => {
      let s = 0, g = 0, cs = 0, cg = 0;
      for (const a of weekData.articles) {
        if (!filterArticle(a.artikelNr)) continue;
        const val = a.dagen[day]?.aantal ?? 0;
        if (a.isWeighed) g += val; else s += val;
      }
      if (compareData) {
        for (const a of compareData.articles) {
          if (!filterArticle(a.artikelNr)) continue;
          const val = a.dagen[day]?.aantal ?? 0;
          if (a.isWeighed) cg += val; else cs += val;
        }
      }
      return {
        name: DAY_FULL_LABELS[day].slice(0, 2),
        stuks: s, gewicht: g,
        compareStuks: cs, compareGewicht: cg,
      };
    });
  }, [weekData, compareData, meta, bestelgroepFilter, tagFilter]);

  const yearWeeksData = useMemo(() => {
    const weeks = getAvailableArticleWeeks().filter(w => w.year === year);
    return weeks.map(w => {
      const art = getArticleWeekData(w.year, w.week);
      const kpi = getWeekData(w.year, w.week);
      const dayData: Record<string, { stuks: number, gewicht: number, klanten: number }> = {};
      let totalStuks = 0, totalGewicht = 0, totalKlanten = 0;
      for (const day of SALE_DAYS) {
        let s = 0, g = 0;
        if (art) {
          for (const a of art.articles) {
            if (!filterArticle(a.artikelNr)) continue;
            const val = a.dagen[day]?.aantal ?? 0;
            if (a.isWeighed) g += val; else s += val;
          }
        }
        const k = kpi.days[day]?.klanten ?? 0;
        dayData[day] = { stuks: s, gewicht: g, klanten: k };
        totalStuks += s; totalGewicht += g; totalKlanten += k;
      }
      return { week: w.week, days: dayData, totalStuks, totalGewicht, totalKlanten };
    }).sort((a, b) => a.week - b.week);
  }, [year, meta, bestelgroepFilter, tagFilter]);

  const yearStats = useMemo(() => {
    const res: Record<string, { stuks: any, gewicht: any }> = {};
    const keys = [...SALE_DAYS, 'total'];
    for (const key of keys) {
      const stValues = yearWeeksData.map(w => key === 'total' ? w.totalStuks : w.days[key].stuks).filter(v => v > 0);
      const gwValues = yearWeeksData.map(w => key === 'total' ? w.totalGewicht : w.days[key].gewicht).filter(v => v > 0);
      res[key] = {
        stuks: stValues.length > 0 ? { min: Math.min(...stValues), max: Math.max(...stValues), avg: stValues.reduce((a, b) => a + b, 0) / stValues.length } : { min: 0, max: 0, avg: 0 },
        gewicht: gwValues.length > 0 ? { min: Math.min(...gwValues), max: Math.max(...gwValues), avg: gwValues.reduce((a, b) => a + b, 0) / gwValues.length } : { min: 0, max: 0, avg: 0 }
      };
    }
    return res;
  }, [yearWeeksData]);

  const aankoopStats = useMemo(() => {
    const res: Record<string, { stuks: any, gewicht: any }> = {};
    const keys = [...SALE_DAYS, 'total'];
    for (const key of keys) {
      const stValues = yearWeeksData.map(w => {
        const k = key === 'total' ? w.totalKlanten : w.days[key].klanten;
        const s = key === 'total' ? w.totalStuks : w.days[key].stuks;
        return k > 0 ? s / k : 0;
      }).filter(v => v > 0);
      const gwValues = yearWeeksData.map(w => {
        const k = key === 'total' ? w.totalKlanten : w.days[key].klanten;
        const g = key === 'total' ? w.totalGewicht : w.days[key].gewicht;
        return k > 0 ? g / k : 0;
      }).filter(v => v > 0);
      res[key] = {
        stuks: stValues.length > 0 ? { min: Math.min(...stValues), max: Math.max(...stValues), avg: stValues.reduce((a, b) => a + b, 0) / stValues.length } : { min: 0, max: 0, avg: 0 },
        gewicht: gwValues.length > 0 ? { min: Math.min(...gwValues), max: Math.max(...gwValues), avg: gwValues.reduce((a, b) => a + b, 0) / gwValues.length } : { min: 0, max: 0, avg: 0 }
      };
    }
    return res;
  }, [yearWeeksData]);

  const getHeatColor = (val: number, type: 'stuks' | 'gewicht', key: string) => {
    if (val <= 0) return '';
    const s = yearStats[key]?.[type];
    if (!s || s.avg === 0) return '';
    if (val < s.avg) {
      const range = s.avg - s.min;
      const intensity = range > 0 ? (s.avg - val) / range : 0;
      return `rgb(255, ${Math.round(255 - 135 * intensity)}, ${Math.round(255 - 135 * intensity)})`;
    } else if (val > s.avg) {
      const range = s.max - s.avg;
      const intensity = range > 0 ? (val - s.avg) / range : 0;
      return `rgb(${Math.round(255 - 135 * intensity)}, 255, ${Math.round(255 - 135 * intensity)})`;
    }
    return '';
  };

  const getAankoopHeatColor = (val: number, type: 'stuks' | 'gewicht', key: string) => {
    if (val <= 0) return '';
    const s = aankoopStats[key]?.[type];
    if (!s || s.avg === 0) return '';
    if (val < s.avg) {
      const range = s.avg - s.min;
      const intensity = range > 0 ? (s.avg - val) / range : 0;
      return `rgb(255, ${Math.round(255 - 135 * intensity)}, ${Math.round(255 - 135 * intensity)})`;
    } else if (val > s.avg) {
      const range = s.max - s.avg;
      const intensity = range > 0 ? (val - s.avg) / range : 0;
      return `rgb(${Math.round(255 - 135 * intensity)}, 255, ${Math.round(255 - 135 * intensity)})`;
    }
    return '';
  };

  const chartConfig = {
    stuks: { label: "Stuks", color: CHART_COLORS.primary },
    gewicht: { label: "Gewicht", color: CHART_COLORS.secondary },
    compareStuks: { label: "Vorig (Stuks)", color: CHART_COLORS.muted },
    compareGewicht: { label: "Vorig (Gewicht)", color: CHART_COLORS.muted },
  };

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main className="max-w-[1400px] mx-auto p-4 space-y-6">
        <div className="flex flex-wrap items-center gap-3">
          <BarChart3 className="h-5 w-5 text-primary" />
          <h1 className="text-lg font-semibold mr-auto">Weekanalyse & Statistieken</h1>
          <ArticleFilterBar
            bestelgroep={bestelgroepFilter}
            tag={tagFilter}
            onChange={(next) => {
              if (next.bestelgroep !== undefined) setBestelgroepFilter(next.bestelgroep);
              if (next.tag !== undefined) setTagFilter(next.tag);
            }}
          />
          <div className="flex gap-2">
            <Select value={selectedWeek} onValueChange={handleSelectWeek}>
              <SelectTrigger className="w-36 h-8 text-xs"><SelectValue placeholder="Week" /></SelectTrigger>
              <SelectContent>{availableWeeks.map(w => <SelectItem key={`${w.year}-W${w.week}`} value={`${w.year}-W${String(w.week).padStart(2, '0')}`}>{w.year} W{w.week}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={compareWeek || 'none'} onValueChange={handleSelectCompare}>
              <SelectTrigger className="w-36 h-8 text-xs"><SelectValue placeholder="Vergelijk" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Geen</SelectItem>
                {availableWeeks.map(w => <SelectItem key={`comp-${w.year}-W${w.week}`} value={`${w.year}-W${String(w.week).padStart(2, '0')}`}>{w.year} W{w.week}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>

        {weekData ? (
          <>
            <div className="grid grid-cols-2 gap-4">
              <KpiCard label="Totaal Stuks" icon={Package} value={currentTotals.stuks} compareValue={compareTotals?.stuks} unit="st" />
              <KpiCard label="Totaal Gewicht" icon={Weight} value={currentTotals.gewicht} compareValue={compareTotals?.gewicht} unit="kg" />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Card>
                <CardHeader className="py-3"><CardTitle className="text-sm font-semibold">Stuks per dag</CardTitle></CardHeader>
                <CardContent className="h-64">
                  <ChartContainer config={chartConfig} className="h-full w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={dayChartData}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="name" fontSize={10} />
                        <YAxis fontSize={10} />
                        <ChartTooltip content={<ChartTooltipContent />} />
                        <Bar dataKey="stuks" fill="var(--color-stuks)" name="Huidig" radius={[4, 4, 0, 0]} />
                        {compareData && <Bar dataKey="compareStuks" fill="var(--color-compareStuks)" name="Vorig" radius={[4, 4, 0, 0]} />}
                      </BarChart>
                    </ResponsiveContainer>
                  </ChartContainer>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="py-3"><CardTitle className="text-sm font-semibold">Gewicht per dag</CardTitle></CardHeader>
                <CardContent className="h-64">
                  <ChartContainer config={chartConfig} className="h-full w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={dayChartData}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="name" fontSize={10} />
                        <YAxis fontSize={10} />
                        <ChartTooltip content={<ChartTooltipContent />} />
                        <Bar dataKey="gewicht" fill="var(--color-gewicht)" name="Huidig" radius={[4, 4, 0, 0]} />
                        {compareData && <Bar dataKey="compareGewicht" fill="var(--color-compareGewicht)" name="Vorig" radius={[4, 4, 0, 0]} />}
                      </BarChart>
                    </ResponsiveContainer>
                  </ChartContainer>
                </CardContent>
              </Card>
            </div>
          </>
        ) : (
          <Card className="border-dashed"><CardContent className="py-12 text-center text-muted-foreground">Upload eerst PDF-data bij Verkoop.</CardContent></Card>
        )}

        <div className="pt-8 border-t flex items-center justify-between">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-bold uppercase tracking-widest text-muted-foreground font-sans">Jaaroverzichten & Heat-maps</h2>
          </div>
          <Select value={String(year)} onValueChange={v => setYear(Number(v))}>
            <SelectTrigger className="w-24 h-7 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>{[year - 1, year, year + 1].map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}</SelectContent>
          </Select>
        </div>

        {yearWeeksData.length > 0 && (
          <>
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              <Card>
                <CardHeader className="py-3"><CardTitle className="text-sm font-semibold flex items-center gap-2 font-sans"><Package className="h-4 w-4" /> Stuks per week (Heat-map)</CardTitle></CardHeader>
                <CardContent className="p-0 overflow-auto">
                  <table className="w-full text-[10px] border-collapse font-sans">
                    <thead>
                      <tr className="bg-muted/50 border-b">
                        <th className="px-2 py-1 text-left font-semibold">Wk</th>
                        {SALE_DAYS.map(d => <th key={d} className="px-1 py-1 text-center font-semibold">{SALE_DAY_LABELS[d]}</th>)}
                        <th className="px-1 py-1 text-center font-bold">Totaal</th>
                      </tr>
                    </thead>
                    <tbody>
                      {yearWeeksData.map(w => (
                        <tr key={w.week} className="border-b">
                          <td className="px-2 py-1 font-medium">{w.week}</td>
                          {SALE_DAYS.map(d => (
                            <td key={d} className="px-1 py-1 text-center tabular-nums" style={{ backgroundColor: getHeatColor(w.days[d].stuks, 'stuks', d) }}>
                              {w.days[d].stuks > 0 ? Math.round(w.days[d].stuks) : '-'}
                            </td>
                          ))}
                          <td className="px-1 py-1 text-center font-bold tabular-nums" style={{ backgroundColor: getHeatColor(w.totalStuks, 'stuks', 'total') }}>{Math.round(w.totalStuks)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="py-3"><CardTitle className="text-sm font-semibold flex items-center gap-2 font-sans"><Weight className="h-4 w-4" /> Gewicht per week (Heat-map)</CardTitle></CardHeader>
                <CardContent className="p-0 overflow-auto">
                  <table className="w-full text-[10px] border-collapse font-sans">
                    <thead>
                      <tr className="bg-muted/50 border-b">
                        <th className="px-2 py-1 text-left font-semibold">Wk</th>
                        {SALE_DAYS.map(d => <th key={d} className="px-1 py-1 text-center font-semibold">{SALE_DAY_LABELS[d]}</th>)}
                        <th className="px-1 py-1 text-center font-bold">Totaal</th>
                      </tr>
                    </thead>
                    <tbody>
                      {yearWeeksData.map(w => (
                        <tr key={w.week} className="border-b">
                          <td className="px-2 py-1 font-medium">{w.week}</td>
                          {SALE_DAYS.map(d => (
                            <td key={d} className="px-1 py-1 text-center tabular-nums" style={{ backgroundColor: getHeatColor(w.days[d].gewicht, 'gewicht', d) }}>
                              {w.days[d].gewicht > 0 ? w.days[d].gewicht.toFixed(1) : '-'}
                            </td>
                          ))}
                          <td className="px-1 py-1 text-center font-bold tabular-nums" style={{ backgroundColor: getHeatColor(w.totalGewicht, 'gewicht', 'total') }}>{w.totalGewicht.toFixed(1)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader className="py-3"><CardTitle className="text-sm font-semibold flex items-center gap-2 font-sans"><Users className="h-4 w-4" /> Gemiddelde aankoop per klant</CardTitle></CardHeader>
              <CardContent className="p-0 overflow-auto">
                <table className="w-full text-[10px] border-collapse font-sans">
                  <thead>
                    <tr className="bg-muted/50 border-b">
                      <th className="px-2 py-1 text-left font-semibold" rowSpan={2}>Wk</th>
                      {SALE_DAYS.map(d => <th key={d} className="px-1 py-1 text-center border-l font-semibold" colSpan={2}>{SALE_DAY_LABELS[d]}</th>)}
                      <th className="px-1 py-1 text-center border-l font-bold" colSpan={2}>Totaal</th>
                    </tr>
                    <tr className="bg-muted/30 border-b text-[8px]">
                      {SALE_DAYS.map(d => <React.Fragment key={d}><th className="px-0.5 py-0.5 text-center border-l font-semibold">St</th><th className="px-0.5 py-0.5 text-center font-semibold">Kg</th></React.Fragment>)}
                      <th className="px-0.5 py-0.5 text-center border-l font-bold">St</th><th className="px-0.5 py-0.5 text-center font-bold">Kg</th>
                    </tr>
                  </thead>
                  <tbody>
                    {yearWeeksData.map(w => (
                      <tr key={w.week} className="border-b hover:bg-muted/10">
                        <td className="px-2 py-1 font-medium">{w.week}</td>
                        {SALE_DAYS.map(d => {
                          const k = w.days[d].klanten;
                          const stVal = k > 0 ? w.days[d].stuks / k : 0;
                          const gwVal = k > 0 ? w.days[d].gewicht / k : 0;
                          return (
                            <React.Fragment key={d}>
                              <td className="px-1 py-1 text-center tabular-nums border-l" style={{ backgroundColor: getAankoopHeatColor(stVal, 'stuks', d) }}>{k > 0 ? stVal.toFixed(2) : '-'}</td>
                              <td className="px-1 py-1 text-center tabular-nums text-muted-foreground" style={{ backgroundColor: getAankoopHeatColor(gwVal, 'gewicht', d) }}>{k > 0 ? gwVal.toFixed(2) : '-'}</td>
                            </React.Fragment>
                          );
                        })}
                        <td className="px-1 py-1 text-center font-bold tabular-nums border-l" style={{ backgroundColor: getAankoopHeatColor(w.totalKlanten > 0 ? w.totalStuks / w.totalKlanten : 0, 'stuks', 'total') }}>{w.totalKlanten > 0 ? (w.totalStuks / w.totalKlanten).toFixed(2) : '-'}</td>
                        <td className="px-1 py-1 text-center font-bold tabular-nums text-muted-foreground" style={{ backgroundColor: getAankoopHeatColor(w.totalKlanten > 0 ? w.totalGewicht / w.totalKlanten : 0, 'gewicht', 'total') }}>{w.totalKlanten > 0 ? (w.totalGewicht / w.totalKlanten).toFixed(2) : '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </>
        )}
      </main>
    </div>
  );
}