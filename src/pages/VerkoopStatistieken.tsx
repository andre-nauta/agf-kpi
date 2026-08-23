import { useState, useMemo, useEffect } from 'react';
import { Header } from '@/components/Header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, ResponsiveContainer } from 'recharts';
import { BarChart3, Package, Weight, TrendingUp, TrendingDown, Users } from 'lucide-react';
import { getArticleWeekData, getAvailableArticleWeeks } from '@/lib/article-storage';
import { getWeekData } from '@/lib/kpi-storage';
import { WeekArticleData, ArticleRow, SALE_DAYS, SALE_DAY_LABELS, SaleDay } from '@/lib/article-types';
import { cn } from '@/lib/utils';
import React from 'react';
import { ArticleFilterBar } from '@/components/ArticleFilterBar';
import { useArticleMetaFile, matchesArticleFilter } from '@/lib/use-article-meta';
import { isActieArtikel } from '@/lib/article-utils';
import { getDateFromWeekAndDay } from '@/lib/weather-service';
import { getWeatherForDate } from '@/lib/weather-storage';
import { getTemperatureColor } from '@/lib/weather-colors-storage';
import { buildGroupSeries, StatUnit, UNIT_LABEL } from '@/lib/verkoop-stats';
import { GroupTrendChart } from '@/components/verkoop-stats/GroupTrendChart';
import { GroupGrowthTable } from '@/components/verkoop-stats/GroupGrowthTable';
import { GroupSeasonHeatmap } from '@/components/verkoop-stats/GroupSeasonHeatmap';
import { TempEffectSection } from '@/components/verkoop-stats/TempEffectSection';
import { GroupDayPatternChart } from '@/components/verkoop-stats/GroupDayPatternChart';
import { DayShareSection } from '@/components/verkoop-stats/DayShareSection';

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
  const [actieFilter, setActieFilter] = useState<'all' | 'only' | 'exclude'>('all');
  const [unit, setUnit] = useState<StatUnit>('omzet');
  const metaFile = useArticleMetaFile();
  const meta = metaFile.meta;

  // Als er al op bestelgroep gefilterd is, splitsen we de analyses uit naar tags binnen die groep.
  const groupMode = bestelgroepFilter && bestelgroepFilter !== '__none__' ? 'tag' as const : 'bestelgroep' as const;
  const groupLabel = groupMode === 'tag' ? 'tag' : 'bestelgroep';

  const groupSeries = useMemo(
    () => buildGroupSeries(year, unit, groupMode, { bestelgroep: bestelgroepFilter, tag: tagFilter, actie: actieFilter }),
    [year, unit, groupMode, bestelgroepFilter, tagFilter, actieFilter, meta],
  );

  // Aparte series voor de vergelijking actie vs. regulier in de dagverdeling
  const actieSeries = useMemo(
    () => buildGroupSeries(year, unit, groupMode, { bestelgroep: bestelgroepFilter, tag: tagFilter, actie: 'only' }),
    [year, unit, groupMode, bestelgroepFilter, tagFilter, meta],
  );
  const regulierSeries = useMemo(
    () => buildGroupSeries(year, unit, groupMode, { bestelgroep: bestelgroepFilter, tag: tagFilter, actie: 'exclude' }),
    [year, unit, groupMode, bestelgroepFilter, tagFilter, meta],
  );


  const filterArticle = (a: ArticleRow, y?: number, w?: number) => {
    if (!matchesArticleFilter(a.artikelNr, meta, bestelgroepFilter, tagFilter)) return false;
    const isActie = isActieArtikel(a, y, w);
    if (actieFilter === 'only') return isActie;
    if (actieFilter === 'exclude') return !isActie;
    return true;
  };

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
      if (!filterArticle(a, weekData.year, weekData.week)) continue;
      if (a.isWeighed) g += a.totaalAantal; else s += a.totaalAantal;
    }
    return { stuks: s, gewicht: g };
  }, [weekData, meta, bestelgroepFilter, tagFilter, actieFilter]);

  const compareTotals = useMemo(() => {
    if (!compareData) return null;
    let s = 0, g = 0;
    for (const a of compareData.articles) {
      if (!filterArticle(a, compareData.year, compareData.week)) continue;
      if (a.isWeighed) g += a.totaalAantal; else s += a.totaalAantal;
    }
    return { stuks: s, gewicht: g };
  }, [compareData, meta, bestelgroepFilter, tagFilter, actieFilter]);

  const dayChartData = useMemo(() => {
    if (!weekData) return [];
    return SALE_DAYS.map(day => {
      let s = 0, g = 0, cs = 0, cg = 0;
      for (const a of weekData.articles) {
        if (!filterArticle(a, weekData.year, weekData.week)) continue;
        const val = a.dagen[day]?.aantal ?? 0;
        if (a.isWeighed) g += val; else s += val;
      }
      if (compareData) {
        for (const a of compareData.articles) {
          if (!filterArticle(a, compareData.year, compareData.week)) continue;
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
  }, [weekData, compareData, meta, bestelgroepFilter, tagFilter, actieFilter]);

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
            if (!filterArticle(a, w.year, w.week)) continue;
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
  }, [year, meta, bestelgroepFilter, tagFilter, actieFilter]);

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
          <Select value={actieFilter} onValueChange={v => setActieFilter(v as 'all' | 'only' | 'exclude')}>
            <SelectTrigger className="w-40 h-8 text-xs"><SelectValue placeholder="Actie artikelen" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Alle artikelen</SelectItem>
              <SelectItem value="only">Alleen acties</SelectItem>
              <SelectItem value="exclude">Acties uitsluiten</SelectItem>
            </SelectContent>
          </Select>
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
            <HeatTable
              title="Stuks per week"
              icon={Package}
              year={year}
              rows={yearWeeksData}
              type="stuks"
              getValue={(w, d) => d === 'total' ? w.totalStuks : w.days[d].stuks}
              getColor={(val, key) => getHeatColor(val, 'stuks', key)}
              format={(v) => Math.round(v).toLocaleString('nl-NL')}
            />
            <HeatTable
              title="Gewicht per week"
              icon={Weight}
              year={year}
              rows={yearWeeksData}
              type="gewicht"
              getValue={(w, d) => d === 'total' ? w.totalGewicht : w.days[d].gewicht}
              getColor={(val, key) => getHeatColor(val, 'gewicht', key)}
              format={(v) => v.toFixed(1)}
            />
            <HeatTable
              title="Gemiddelde aankoop stuks per klant"
              icon={Users}
              year={year}
              rows={yearWeeksData}
              type="aankoop-st"
              getValue={(w, d) => {
                if (d === 'total') return w.totalKlanten > 0 ? w.totalStuks / w.totalKlanten : 0;
                const k = w.days[d].klanten;
                return k > 0 ? w.days[d].stuks / k : 0;
              }}
              getColor={(val, key) => getAankoopHeatColor(val, 'stuks', key)}
              format={(v) => v.toFixed(2)}
            />
            <HeatTable
              title="Gemiddelde aankoop gewicht per klant"
              icon={Users}
              year={year}
              rows={yearWeeksData}
              type="aankoop-kg"
              getValue={(w, d) => {
                if (d === 'total') return w.totalKlanten > 0 ? w.totalGewicht / w.totalKlanten : 0;
                const k = w.days[d].klanten;
                return k > 0 ? w.days[d].gewicht / k : 0;
              }}
              getColor={(val, key) => getAankoopHeatColor(val, 'gewicht', key)}
              format={(v) => v.toFixed(2)}
            />
          </>
        )}

        <div className="pt-8 border-t flex flex-wrap items-center gap-3">
          <BarChart3 className="h-4 w-4 text-primary" />
          <h2 className="text-sm font-bold uppercase tracking-widest text-muted-foreground font-sans mr-auto">
            Groepsanalyse & Temperatuur — {year}
          </h2>
          <Select value={unit} onValueChange={v => setUnit(v as StatUnit)}>
            <SelectTrigger className="w-40 h-7 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              {(['omzet', 'stuks', 'gewicht'] as StatUnit[]).map(u => (
                <SelectItem key={u} value={u}>{UNIT_LABEL[u]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {groupSeries.groupNames.length > 0 ? (
          <div className="space-y-4">
            <GroupTrendChart series={groupSeries} unit={unit} groupLabel={groupLabel} />
            <GroupGrowthTable series={groupSeries} unit={unit} groupLabel={groupLabel} />
            <GroupSeasonHeatmap series={groupSeries} unit={unit} groupLabel={groupLabel} />
            <TempEffectSection series={groupSeries} unit={unit} groupLabel={groupLabel} />
            <GroupDayPatternChart series={groupSeries} groupLabel={groupLabel} />
            <DayShareSection
              series={groupSeries}
              actieSeries={actieSeries}
              regulierSeries={regulierSeries}
              unit={unit}
              groupLabel={groupLabel}
            />
          </div>
        ) : (
          <Card className="border-dashed">
            <CardContent className="py-8 text-center text-xs text-muted-foreground">
              Geen data voor {year} met de huidige filters.
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
}

// -----------------------------------------------------------------------------
// Herbruikbare heat-map tabel in Omzet-stijl (Weer barcode + 12px rijen)
// -----------------------------------------------------------------------------
interface HeatRow {
  week: number;
  days: Record<string, { stuks: number; gewicht: number; klanten: number }>;
  totalStuks: number;
  totalGewicht: number;
  totalKlanten: number;
}

function HeatTable({
  title,
  icon: Icon,
  year,
  rows,
  getValue,
  getColor,
  format,
}: {
  title: string;
  icon: React.ElementType;
  year: number;
  rows: HeatRow[];
  type: string;
  getValue: (row: HeatRow, key: SaleDay | 'total') => number;
  getColor: (val: number, key: string) => string;
  format: (v: number) => string;
}) {
  return (
    <Card className="border shadow-sm overflow-hidden">
      <CardHeader className="py-2 px-3 bg-muted/5 border-b">
        <CardTitle className="text-xs font-bold flex items-center gap-1.5 uppercase tracking-wider">
          <Icon className="h-3.5 w-3.5 text-primary" /> {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-[10px] font-sans border-collapse table-fixed" style={{ borderSpacing: 0 }}>
            <thead>
              <tr className="border-b bg-muted/50 h-[24px]">
                <th className="px-1 py-0 text-center font-bold w-8 min-w-[32px] max-w-[32px] border-r">Wk</th>
                <th className="px-0 py-0 text-center font-semibold w-[32px] min-w-[32px] max-w-[32px] border-r" title="Weersomstandigheden (Ma t/m Za)">Weer</th>
                {SALE_DAYS.map(day => (
                  <th key={day} className="px-1 py-0 text-center font-semibold">{SALE_DAY_LABELS[day]}</th>
                ))}
                <th className="px-1 py-0 text-center font-semibold">Totaal</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(row => {
                const dayWeathers = SALE_DAYS.map(day => {
                  const date = getDateFromWeekAndDay(year, row.week, day);
                  const w = getWeatherForDate(date);
                  const temp = w && !isNaN(w.maxTemp) ? w.maxTemp : null;
                  const color = temp !== null ? getTemperatureColor(temp) : 'rgba(0,0,0,0.06)';
                  return { day, temp, color };
                });
                const totalVal = getValue(row, 'total');
                return (
                  <tr key={row.week} className="border-b">
                    <td className="px-1 py-0 text-center font-bold w-8 min-w-[32px] max-w-[32px] border-r tabular-nums align-middle">
                      <div className="h-[12px] leading-[12px] flex items-center justify-center">{row.week}</div>
                    </td>
                    <td className="px-0 py-0 align-top text-center w-[32px] min-w-[32px] max-w-[32px] border-r whitespace-nowrap">
                      <div className="h-[12px] w-[32px] flex items-stretch gap-0 overflow-hidden">
                        {dayWeathers.map((d, idx) => (
                          <div key={idx} className="flex-1 h-full" style={{ backgroundColor: d.color }} />
                        ))}
                      </div>
                    </td>
                    {SALE_DAYS.map(day => {
                      const val = getValue(row, day);
                      return (
                        <td key={day} className="p-0 text-center font-sans align-top">
                          <div
                            className="h-[12px] flex items-center justify-center leading-[12px] tabular-nums"
                            style={{ backgroundColor: getColor(val, day) }}
                          >
                            {val > 0 ? format(val) : '-'}
                          </div>
                        </td>
                      );
                    })}
                    <td className="p-0 text-center font-sans align-top">
                      <div
                        className="h-[12px] flex items-center justify-center font-bold leading-[12px] tabular-nums"
                        style={{ backgroundColor: getColor(totalVal, 'total') }}
                      >
                        {totalVal > 0 ? format(totalVal) : '-'}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}