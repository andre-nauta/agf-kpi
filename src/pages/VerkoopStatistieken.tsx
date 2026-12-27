import { useState, useMemo, useEffect } from 'react';
import { Header } from '@/components/Header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Customized, Tooltip, ResponsiveContainer } from 'recharts';
import { BarChart3, Package, Weight, TrendingUp, Users, Settings2 } from 'lucide-react';
import { YAxisSliderPopover } from '@/components/YAxisSliderPopover';
import { getArticleWeekData, getAvailableArticleWeeks } from '@/lib/article-storage';
import { getWeekData } from '@/lib/kpi-storage';
import { ArticleRow, SALE_DAYS, SALE_DAY_LABELS, SaleDay } from '@/lib/article-types';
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
import { WeekReferenceLines } from '@/components/WeekReferenceLines';

export default function VerkoopStatistieken() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [showCompareYear, setShowCompareYear] = useState(false);
  const [bestelgroepFilter, setBestelgroepFilter] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [actieFilter, setActieFilter] = useState<'all' | 'only' | 'exclude'>('all');
  const [unit, setUnit] = useState<StatUnit>('omzet');
  const metaFile = useArticleMetaFile();
  const meta = metaFile.meta;

  // Y-axis domains for year trend charts (nice round numbers)
  const niceStep = (range: number): number => {
    if (range <= 0) return 1;
    const roughStep = range / 4;
    const magnitude = Math.pow(10, Math.floor(Math.log10(roughStep)));
    const niceMultipliers = [1, 2, 2.5, 5, 10];
    const step = niceMultipliers
      .map(m => m * magnitude)
      .find(s => s >= roughStep) ?? (niceMultipliers[niceMultipliers.length - 1] * magnitude);
    return step;
  };

  const niceDomain = (
    data: { curr: number | null; prev: number | null }[],
    minZero = false
  ): [number, number] => {
    const allValues = data
      .flatMap(d => [d.curr, d.prev].filter((v): v is number => v !== null && v !== undefined && v > 0));
    if (allValues.length === 0) return [0, 10];
    let min = Math.min(...allValues);
    let max = Math.max(...allValues);
    if (min === max) {
      if (min === 0) { max = 10; } else { max = min * 2; min = 0; }
    }
    const range = max - min;
    const step = niceStep(range);
    const niceMin = minZero ? 0 : Math.floor(min / step) * step;
    const niceMax = Math.ceil(max / step) * step;
    return [niceMin, niceMax];
  };

  const [stuksDomain, setStuksDomain] = useState<[number, number]>([0, 10000]);
  const [gewichtDomain, setGewichtDomain] = useState<[number, number]>([0, 500]);
  const [gemStuksDomain, setGemStuksDomain] = useState<[number, number]>([0, 10]);
  const [gemGewichtDomain, setGemGewichtDomain] = useState<[number, number]>([0, 5]);
  const [stuksTicks, setStuksTicks] = useState<number[] | undefined>(undefined);
  const [gewichtTicks, setGewichtTicks] = useState<number[] | undefined>(undefined);
  const [gemStuksTicks, setGemStuksTicks] = useState<number[] | undefined>(undefined);
  const [gemGewichtTicks, setGemGewickTicks] = useState<number[] | undefined>(undefined);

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

  const prevYearWeeksData = useMemo(() => {
    const weeks = getAvailableArticleWeeks().filter(w => w.year === year - 1);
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

  // Trend chart data for year views (all 53 weeks)
  const stuksTrendData = useMemo(() => {
    return Array.from({ length: 53 }, (_, i) => {
      const w = i + 1;
      const row = yearWeeksData.find(r => r.week === w);
      const prevRow = prevYearWeeksData.find(p => p.week === w);
      return {
        week: `W${w}`,
        curr: row ? row.totalStuks : null,
        prev: prevRow ? prevRow.totalStuks : null,
      };
    });
  }, [yearWeeksData, prevYearWeeksData]);

  const gewichtTrendData = useMemo(() => {
    return Array.from({ length: 53 }, (_, i) => {
      const w = i + 1;
      const row = yearWeeksData.find(r => r.week === w);
      const prevRow = prevYearWeeksData.find(p => p.week === w);
      return {
        week: `W${w}`,
        curr: row ? row.totalGewicht : null,
        prev: prevRow ? prevRow.totalGewicht : null,
      };
    });
  }, [yearWeeksData, prevYearWeeksData]);

  const gemStuksTrendData = useMemo(() => {
    return Array.from({ length: 53 }, (_, i) => {
      const w = i + 1;
      const row = yearWeeksData.find(r => r.week === w);
      const prevRow = prevYearWeeksData.find(p => p.week === w);
      const curr = row && row.totalKlanten > 0 ? row.totalStuks / row.totalKlanten : null;
      const prev = prevRow && prevRow.totalKlanten > 0 ? prevRow.totalStuks / prevRow.totalKlanten : null;
      return { week: `W${w}`, curr, prev };
    });
  }, [yearWeeksData, prevYearWeeksData]);

  const gemGewichtTrendData = useMemo(() => {
    return Array.from({ length: 53 }, (_, i) => {
      const w = i + 1;
      const row = yearWeeksData.find(r => r.week === w);
      const prevRow = prevYearWeeksData.find(p => p.week === w);
      const curr = row && row.totalKlanten > 0 ? row.totalGewicht / row.totalKlanten : null;
      const prev = prevRow && prevRow.totalKlanten > 0 ? prevRow.totalGewicht / prevRow.totalKlanten : null;
      return { week: `W${w}`, curr, prev };
    });
  }, [yearWeeksData, prevYearWeeksData]);

  // Auto-update domains when trend data changes
  useEffect(() => {
    setStuksDomain(niceDomain(stuksTrendData, true));
  }, [stuksTrendData]);

  useEffect(() => {
    setGewichtDomain(niceDomain(gewichtTrendData, true));
  }, [gewichtTrendData]);

  useEffect(() => {
    setGemStuksDomain(niceDomain(gemStuksTrendData, false));
  }, [gemStuksTrendData]);

  useEffect(() => {
    setGemGewichtDomain(niceDomain(gemGewichtTrendData, false));
  }, [gemGewichtTrendData]);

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
        </div>

        <div className="pt-4 border-t flex items-center justify-between">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-bold uppercase tracking-widest text-muted-foreground font-sans">Jaaroverzichten & Heat-maps</h2>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center space-x-2 bg-white px-3 py-1.5 rounded-md border shadow-sm">
              <Checkbox
                id="compare-year"
                checked={showCompareYear}
                onCheckedChange={(checked) => setShowCompareYear(!!checked)}
              />
              <Label htmlFor="compare-year" className="text-xs font-bold cursor-pointer select-none">Vergelijk vorig jaar</Label>
            </div>
            <Select value={String(year)} onValueChange={v => setYear(Number(v))}>
              <SelectTrigger className="w-24 h-7 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>{[year - 1, year, year + 1].map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </div>

        {yearWeeksData.length > 0 && (
          <>
            <HeatTable
              title="Stuks per week"
              icon={Package}
              year={year}
              rows={yearWeeksData}
              prevRows={showCompareYear ? prevYearWeeksData : []}
              showCompare={showCompareYear}
              type="stuks"
              getValue={(w, d) => d === 'total' ? w.totalStuks : w.days[d].stuks}
              getColor={(val, key) => getHeatColor(val, 'stuks', key)}
              format={(v) => Math.round(v).toLocaleString('nl-NL')}
              diffFormat={(v) => (v >= 0 ? '+' : '') + Math.round(v).toLocaleString('nl-NL')}
            />
            <YearTrendChart
                                      title="Stuks per week"
                                      year={year}
                                      data={stuksTrendData}
                                      color="#2563eb"
                                      format={(v) => Math.round(v).toLocaleString('nl-NL')}
                                      domain={stuksDomain}
                                      onDomainChange={setStuksDomain}
                                      sliderStep={500}
                                      ticks={stuksTicks}
                                      onNiceTicksChange={(ticks, niceDomain) => {
                                        setStuksTicks(ticks);
                                        if (niceDomain) setStuksDomain(niceDomain);
                                      }}
                                    />
            <HeatTable
              title="Gewicht per week"
              icon={Weight}
              year={year}
              rows={yearWeeksData}
              prevRows={showCompareYear ? prevYearWeeksData : []}
              showCompare={showCompareYear}
              type="gewicht"
              getValue={(w, d) => d === 'total' ? w.totalGewicht : w.days[d].gewicht}
              getColor={(val, key) => getHeatColor(val, 'gewicht', key)}
              format={(v) => v.toFixed(1)}
              diffFormat={(v) => (v >= 0 ? '+' : '') + v.toFixed(1)}
            />
            <YearTrendChart
                                                  title="Gewicht per week"
                                                  year={year}
                                                  data={gewichtTrendData}
                                                  color="#059669"
                                                  format={(v) => v.toLocaleString('nl-NL', { maximumFractionDigits: 1 })}
                                                  domain={gewichtDomain}
                                                  onDomainChange={setGewichtDomain}
                                                  sliderStep={50}
                                                  unitSuffix=" kg"
                                                  ticks={gewichtTicks}
                                                  onNiceTicksChange={(ticks, niceDomain) => {
                                                    setGewichtTicks(ticks);
                                                    if (niceDomain) setGewichtDomain(niceDomain);
                                                  }}
                                                  margin={{ left: -5 }}
                                                />
            <HeatTable
              title="Gemiddelde aankoop stuks per klant"
              icon={Users}
              year={year}
              rows={yearWeeksData}
              prevRows={showCompareYear ? prevYearWeeksData : []}
              showCompare={showCompareYear}
              type="aankoop-st"
              getValue={(w, d) => {
                if (d === 'total') return w.totalKlanten > 0 ? w.totalStuks / w.totalKlanten : 0;
                const k = w.days[d].klanten;
                return k > 0 ? w.days[d].stuks / k : 0;
              }}
              getColor={(val, key) => getAankoopHeatColor(val, 'stuks', key)}
              format={(v) => v.toFixed(2)}
              diffFormat={(v) => (v >= 0 ? '+' : '') + v.toFixed(2)}
            />
            <YearTrendChart
                                                  title="Gemiddelde aankoop stuks per klant"
                                                  year={year}
                                                  data={gemStuksTrendData}
                                                  color="#f59e0b"
                                                  format={(v) => v.toFixed(2)}
                                                  domain={gemStuksDomain}
                                                  onDomainChange={setGemStuksDomain}
                                                  sliderStep={0.1}
                                                  tickFormatter={(v) => v.toLocaleString('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                  ticks={gemStuksTicks}
                                                  onNiceTicksChange={(ticks, niceDomain) => {
                                                    setGemStuksTicks(ticks);
                                                    if (niceDomain) setGemStuksDomain(niceDomain);
                                                  }}
                                                />
            <HeatTable
              title="Gemiddelde aankoop gewicht per klant"
              icon={Users}
              year={year}
              rows={yearWeeksData}
              prevRows={showCompareYear ? prevYearWeeksData : []}
              showCompare={showCompareYear}
              type="aankoop-kg"
              getValue={(w, d) => {
                if (d === 'total') return w.totalKlanten > 0 ? w.totalGewicht / w.totalKlanten : 0;
                const k = w.days[d].klanten;
                return k > 0 ? w.days[d].gewicht / k : 0;
              }}
              getColor={(val, key) => getAankoopHeatColor(val, 'gewicht', key)}
              format={(v) => v.toFixed(2)}
              diffFormat={(v) => (v >= 0 ? '+' : '') + v.toFixed(2)}
            />
            <YearTrendChart
                                      title="Gemiddelde aankoop gewicht per klant"
                                      year={year}
                                      data={gemGewichtTrendData}
                                      color="#7c3aed"
                                      format={(v) => v.toFixed(2)}
                                      domain={gemGewichtDomain}
                                      onDomainChange={setGemGewichtDomain}
                                      sliderStep={0.1}
                                      unitSuffix=" kg"
                                      tickFormatter={(v) => v.toLocaleString('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' kg'}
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
  prevRows,
  showCompare,
  getValue,
  getColor,
  format,
  diffFormat,
}: {
  title: string;
  icon: React.ElementType;
  year: number;
  rows: HeatRow[];
  prevRows: HeatRow[];
  showCompare: boolean;
  type: string;
  getValue: (row: HeatRow, key: SaleDay | 'total') => number;
  getColor: (val: number, key: string) => string;
  format: (v: number) => string;
  diffFormat: (v: number) => string;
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
                const prevRow = prevRows.find(p => p.week === row.week);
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
                      {showCompare && <div className="h-[24px]"></div>}
                    </td>
                    <td className="px-0 py-0 align-top text-center w-[32px] min-w-[32px] max-w-[32px] border-r whitespace-nowrap">
                      <div className="flex flex-col items-stretch justify-start leading-none">
                        <div className="h-[12px] w-[32px] flex items-stretch gap-0 overflow-hidden">
                          {dayWeathers.map((d, idx) => (
                            <div key={idx} className="flex-1 h-full" style={{ backgroundColor: d.color }} />
                          ))}
                        </div>
                        {showCompare && (() => {
                          const prevDayWeathers = SALE_DAYS.map(day => {
                            const date = getDateFromWeekAndDay(year - 1, row.week, day);
                            const w = getWeatherForDate(date);
                            const temp = w && !isNaN(w.maxTemp) ? w.maxTemp : null;
                            const color = temp !== null ? getTemperatureColor(temp) : 'rgba(0,0,0,0.06)';
                            return { day, temp, color };
                          });
                          const avgTemp = dayWeathers.filter(d => d.temp !== null).reduce((s, d) => s + d.temp!, 0) / (dayWeathers.filter(d => d.temp !== null).length || 1);
                          const prevAvgTemp = prevDayWeathers.filter(d => d.temp !== null).reduce((s, d) => s + d.temp!, 0) / (prevDayWeathers.filter(d => d.temp !== null).length || 1);
                          const tempDiff = avgTemp - prevAvgTemp;
                          return (
                            <>
                              <div className="h-[12px] w-[32px] flex items-stretch gap-0 overflow-hidden border-t border-muted-foreground/10">
                                {prevDayWeathers.map((d, idx) => (
                                  <div key={idx} className="flex-1 h-full" style={{ backgroundColor: d.color }} />
                                ))}
                              </div>
                              <div className={cn(
                                "h-[12px] flex items-center justify-center text-[10px] font-bold border-t border-muted-foreground/5",
                                tempDiff > 0.1 ? "text-orange-500" : tempDiff < -0.1 ? "text-blue-500" : "text-muted-foreground"
                              )}>
                                {tempDiff > 0 ? '+' : ''}{tempDiff.toFixed(0)}°
                              </div>
                            </>
                          );
                        })()}
                      </div>
                    </td>
                    {SALE_DAYS.map(day => {
                      const val = getValue(row, day);
                      const prevVal = prevRow ? getValue(prevRow, day) : 0;
                      const diff = val - prevVal;
                      return (
                        <td key={day} className="p-0 text-center font-sans align-top">
                          <div className="flex flex-col leading-none">
                            <div
                              className="h-[12px] flex items-center justify-center leading-[12px] tabular-nums"
                              style={{ backgroundColor: getColor(val, day) }}
                            >
                              {val > 0 ? format(val) : '-'}
                            </div>
                            {showCompare && (
                              <>
                                <div className="h-[12px] flex items-center justify-center text-muted-foreground border-t border-muted-foreground/10 bg-white leading-[12px]">
                                  {prevVal > 0 ? format(prevVal) : '-'}
                                </div>
                                <div className={cn(
                                  "h-[12px] flex items-center justify-center font-semibold border-t border-muted-foreground/5 bg-white leading-[12px]",
                                  diff > 0 ? "text-emerald-600" : diff < 0 ? "text-red-600" : "text-muted-foreground"
                                )}>
                                  {val > 0 || prevVal > 0 ? diffFormat(diff) : ''}
                                </div>
                              </>
                            )}
                          </div>
                        </td>
                      );
                    })}
                    <td className="p-0 text-center font-sans align-top">
                      <div className="flex flex-col leading-none">
                        <div
                          className="h-[12px] flex items-center justify-center font-bold leading-[12px] tabular-nums"
                          style={{ backgroundColor: getColor(totalVal, 'total') }}
                        >
                          {totalVal > 0 ? format(totalVal) : '-'}
                        </div>
                        {showCompare && (() => {
                          const prevTotal = prevRow ? getValue(prevRow, 'total') : 0;
                          const totalDiff = totalVal - prevTotal;
                          return (
                            <>
                              <div className="h-[12px] flex items-center justify-center text-muted-foreground font-bold border-t border-muted-foreground/10 bg-white leading-[12px]">
                                {prevTotal > 0 ? format(prevTotal) : '-'}
                              </div>
                              <div className={cn(
                                "h-[12px] flex items-center justify-center font-bold border-t border-muted-foreground/5 bg-white leading-[12px]",
                                totalDiff > 0 ? "text-emerald-600" : totalDiff < 0 ? "text-red-600" : "text-muted-foreground"
                              )}>
                                {totalVal > 0 || prevTotal > 0 ? diffFormat(totalDiff) : ''}
                              </div>
                            </>
                          );
                        })()}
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

// -----------------------------------------------------------------------------
// Year Trend Chart Component with Y-axis sliders (matches Dashboard "Jaar grafiek")
// -----------------------------------------------------------------------------
interface YearTrendChartProps {
  title: string;
  year: number;
  data: { week: string; curr: number; prev: number | null }[];
  color: string;
  format: (v: number) => string;
  domain: [number, number];
  onDomainChange: (d: [number, number]) => void;
  sliderStep: number;
  unitSuffix?: string;
  tickFormatter?: (v: number) => string;
  ticks?: number[];
  onNiceTicksChange?: (ticks: number[] | undefined, niceDomain?: [number, number]) => void;
  margin?: { left?: number; right?: number; top?: number; bottom?: number };
}

function YearTrendChart({
  title,
  year,
  data,
  color,
  format,
  domain,
  onDomainChange,
  sliderStep,
  unitSuffix = '',
  tickFormatter,
  ticks,
  onNiceTicksChange,
  margin,
}: YearTrendChartProps) {
  const defaultTickFormatter = (v: number) =>
    `${v.toLocaleString('nl-NL', { maximumFractionDigits: 0, minimumFractionDigits: 0 })}${unitSuffix}`;

  // Slider max volgt de data met 20% ruimte, afgerond op de stapgrootte
  const allValues = data.flatMap(d => [d.curr, d.prev].filter((v): v is number => v !== null && v !== undefined && v > 0));
  const maxDataValue = allValues.length > 0 ? Math.max(...allValues) : 10;
  const sliderMax = Math.max(Math.ceil(maxDataValue * 1.2 / sliderStep) * sliderStep, sliderStep);
  return (
    <Card className="border shadow-sm">
      <CardHeader className="py-2 px-3 bg-muted/5 border-b flex flex-row items-center justify-between">
        <CardTitle className="text-xs font-bold flex items-center gap-1.5">
          {title}: {year} vs {year - 1}
        </CardTitle>
        <YAxisSliderPopover
          domain={domain}
          onDomainChange={onDomainChange}
          onNiceTicksChange={onNiceTicksChange}
          min={0}
          max={sliderMax}
          step={sliderStep}
          formatValue={tickFormatter ?? defaultTickFormatter}
          autoDomain={domain}
        />
      </CardHeader>
      <CardContent className="h-64 pt-0 pb-0 px-0">
              <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ left: -20, right: 10, top: 5, bottom: 0, ...margin }}>
                      <CartesianGrid stroke="hsl(var(--border))" strokeOpacity={0.7} strokeDasharray="3 3" vertical={false} />
                      <Customized component={WeekReferenceLines} labelFormat="W" />
                      <XAxis dataKey="week" fontSize={9} interval={3} />
                      <YAxis
                        fontSize={9}
                        domain={domain}
                        allowDataOverflow={true}
                        tickFormatter={tickFormatter ?? defaultTickFormatter}
                        ticks={ticks}
                      />
                      <Tooltip formatter={(v: any) => format(v)} />
                      {/* Always show previous year line */}
                      <Line
                        type="linear"
                        dataKey="prev"
                        name={String(year - 1)}
                        stroke="#cbd5e1"
                        strokeWidth={1.5}
                        dot={false}
                        connectNulls
                        isAnimationActive={false}
                      />
                      <Line
                        type="linear"
                        dataKey="curr"
                        name={String(year)}
                        stroke={color}
                        strokeWidth={2}
                        dot={{ r: 2 }}
                        connectNulls
                        isAnimationActive={false}
                      />
                    </LineChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}