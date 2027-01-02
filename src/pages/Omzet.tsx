import { useState, useMemo } from 'react';
import { Header } from '@/components/Header';
import { DAYS, DAY_LABELS, getWeeksInYear, getISOWeek } from '@/lib/kpi-types';
import { getWeekData, getAvailableYears } from '@/lib/kpi-storage';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ChartContainer, ChartTooltip } from '@/components/ui/chart';
import { ComposedChart, Line, XAxis, YAxis, CartesianGrid } from 'recharts';
import { TrendingUp, Calendar, CalendarSync } from 'lucide-react';
import { YAxisSliderPopover } from '@/components/YAxisSliderPopover';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { DayYearComparisonChart } from '@/components/omzet-stats/DayYearComparisonChart';

// Weer-imports voor de barcode
import { getDateFromWeekAndDay } from '@/lib/weather-service';
import { getWeatherForDate } from '@/lib/weather-storage';
import { getTemperatureColor } from '@/lib/weather-colors-storage';
import { getEventsForWeek, getEventsForDay } from '@/lib/events-storage';
import { EventBadges } from '@/components/EventBadges';

const DAY_FULL_LABELS: Record<string, string> = {
  maandag: 'Maandag', dinsdag: 'Dinsdag', woensdag: 'Woensdag',
  donderdag: 'Donderdag', vrijdag: 'Vrijdag', zaterdag: 'Zaterdag',
};

const Omzet = () => {
  const now = new Date();
  const currentWeek = getISOWeek(now);
  const [year, setYear] = useState(now.getFullYear());
  const [showCompare, setShowCompare] = useState(false);
    const [showChartCompare, setShowChartCompare] = useState(true);
  const weeksInYear = getWeeksInYear(year);
  // Alleen jaren tonen in de jaarkiezer waar ook omzetdata van bestaat.
  const availableYears = getAvailableYears();
  const yearOptions = availableYears.length > 0 ? availableYears : [now.getFullYear()];
  const [yDomains, setYDomains] = useState<Record<string, [number, number]>>({});

  const getYearWeeklyData = (y: number, maxWeek?: number) => {
    const weeks = getWeeksInYear(y);
    const limit = maxWeek ?? weeks;
    const data = [];
    for (let w = 1; w <= limit; w++) {
      const weekData = getWeekData(y, w);
      let sumDays = 0;
      const dayValues: Record<string, number> = {};
      for (const day of DAYS) {
        dayValues[day] = weekData.days[day].omzet;
        sumDays += weekData.days[day].omzet;
      }
      const total = (weekData.weekOmzet && weekData.weekOmzet > 0) ? weekData.weekOmzet : sumDays;
      data.push({ week: w, ...dayValues, total });
    }
    return data;
  };

  const currentYearData = getYearWeeklyData(year, year === now.getFullYear() && !showCompare ? currentWeek : undefined);
    const prevYearData = showCompare ? getYearWeeklyData(year - 1) : [];
    const chartPrevYearData = showChartCompare ? getYearWeeklyData(year - 1) : [];

  const dayStats = useMemo(() => {
    const stats: Record<string, { min: number; max: number; avg: number }> = {};
    for (const key of [...DAYS, 'total'] as string[]) {
      const values = currentYearData
        .map(r => (key === 'total' ? r.total : r[key]) as number)
        .filter(v => v > 0);
      
      const sum = values.reduce((a, b) => a + b, 0);
      stats[key] = values.length > 0
        ? { 
            min: Math.min(...values), 
            max: Math.max(...values), 
            avg: sum / values.length 
          }
        : { min: 0, max: 0, avg: 0 };
    }
    return stats;
  }, [currentYearData]);

  const getCellColor = (key: string, value: number) => {
    const s = dayStats[key];
    if (!s || value <= 0 || s.avg === 0) return '';

    if (value < s.avg) {
      const range = s.avg - s.min;
      const intensity = range > 0 ? (s.avg - value) / range : 0;
      const gb = Math.round(255 - 135 * intensity);
      return `rgb(255, ${gb}, ${gb})`;
    } else if (value > s.avg) {
      const range = s.max - s.avg;
      const intensity = range > 0 ? (value - s.avg) / range : 0;
      const rb = Math.round(255 - 135 * intensity);
      return `rgb(${rb}, 255, ${rb})`;
    }
    
    return '';
  };

  const chartConfig = {
    current: { label: String(year), color: 'hsl(var(--primary))' },
    previous: { label: String(year - 1), color: 'hsl(var(--muted-foreground))' },
  };

  const formatCurrency = (v: number) => (v / 1000).toLocaleString('nl-NL', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  
  const formatOmzet = (v: number) => {
    const abs = Math.abs(v);
    const sign = v < 0 ? '-' : '';
    if (abs >= 1000) {
      const val = abs / 1000;
      const str = val.toLocaleString('nl-NL', { minimumFractionDigits: 0, maximumFractionDigits: 1 });
      return `${sign}€ ${str}k`;
    }
    return `${sign}€ ${abs.toLocaleString('nl-NL', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
  };

  const renderDayTooltip = ({ active, payload, label }: { active?: boolean; payload?: Array<{ name?: string; value?: number }>; label?: number }) => {
    if (!active || !payload || payload.length === 0) return null;
    const cur = payload.find(p => p.name === String(year))?.value;
    const prev = payload.find(p => p.name === String(year - 1))?.value;
    const diff = cur !== undefined && prev !== undefined ? cur - prev : undefined;
    const pct = diff !== undefined && prev && prev > 0 ? Math.round((diff / prev) * 100) : undefined;
    return (
      <div className="rounded-lg border bg-background px-2.5 py-1.5 text-xs shadow-md min-w-[150px]">
        <div className="font-semibold mb-1">Week {label}</div>
        {cur !== undefined && (
          <div className="flex justify-between gap-4">
            <span className="text-muted-foreground">{year}</span>
            <span className="font-medium tabular-nums">{formatOmzet(cur)}</span>
          </div>
        )}
        {prev !== undefined && (
          <div className="flex justify-between gap-4">
            <span className="text-muted-foreground">{year - 1}</span>
            <span className="font-medium tabular-nums">{formatOmzet(prev)}</span>
          </div>
        )}
        {diff !== undefined && (
          <div className={cn(
            "flex justify-between gap-4 border-t mt-1 pt-1 font-semibold tabular-nums",
            diff > 0 ? "text-emerald-600" : diff < 0 ? "text-red-600" : "text-muted-foreground"
          )}>
            <span>Verschil</span>
            <span>
              {diff > 0 ? '+' : ''}{formatOmzet(diff)}
              {pct !== undefined && ` (${pct > 0 ? '+' : ''}${pct}%)`}
            </span>
          </div>
        )}
      </div>
    );
  };

  const niceTicks = (min: number, max: number): number[] => {
      const range = max - min;
      if (range <= 0) return [min];
      // Kies de kleinste stap waarmee het bereik in 4-10 gelijke stukken verdeeld wordt
      const stepCandidates = [100, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000];
      const step = stepCandidates.find(s => {
        const intervals = range / s;
        return intervals >= 4 && intervals <= 10 && Number.isInteger(intervals);
      }) ?? Math.max(500, Math.round(range / 6 / 500) * 500);
      const ticks: number[] = [];
      for (let v = min; v <= max + step * 0.5; v += step) {
        ticks.push(parseFloat(v.toFixed(10)));
      }
      return ticks;
    };

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main className="container mx-auto max-w-6xl px-4 py-4 space-y-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-4 lg:space-y-0">
        {/* Nieuwe Control Balk boven de Card */}
        <div className="flex flex-wrap items-center gap-6 px-1 lg:col-span-2">
          <div className="flex items-center space-x-2 bg-white px-3 py-1.5 rounded-md border shadow-sm">
            <Checkbox 
              id="compare" 
              checked={showCompare} 
              onCheckedChange={(checked) => setShowCompare(!!checked)} 
            />
            <Label htmlFor="compare" className="text-xs font-bold cursor-pointer select-none">Vergelijk vorig jaar</Label>
          </div>

          <div className="flex items-center gap-2 bg-white px-3 py-1 rounded-md border shadow-sm h-[34px]">
            <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="text-[10px] font-bold uppercase text-muted-foreground mr-1">Jaar:</span>
            <Select value={String(year)} onValueChange={v => setYear(Number(v))}>
              <SelectTrigger className="h-7 w-[70px] text-xs font-bold border-none shadow-none focus:ring-0">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {yearOptions.map(y => (
                  <SelectItem key={y} value={String(y)}>{y}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <Card className="min-w-0 border shadow-sm overflow-hidden">
          <CardHeader className="py-2 px-3 bg-muted/5 border-b">
            <CardTitle className="text-xs font-bold flex items-center gap-1.5 uppercase tracking-wider">
              <TrendingUp className="h-3.5 w-3.5 text-primary" /> Omzet Overzicht
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-[10px] font-sans border-collapse table-fixed" style={{ borderSpacing: 0 }}>
                <thead>
                  <tr className="border-b bg-muted/50 h-[24px]">
                    <th className="px-1 py-0 text-center font-bold w-8 min-w-[32px] max-w-[32px] border-r">Wk</th>
                    <th className="px-0 py-0 text-center font-semibold w-[32px] min-w-[32px] max-w-[32px] border-r" title="Weersomstandigheden (Ma t/m Za)">Weer</th>
                    {DAYS.map(day => (
                      <th key={day} className="px-1 py-0 text-center font-semibold">{DAY_LABELS[day]}</th>
                    ))}
                    <th className="px-1 py-0 text-center font-semibold">Totaal</th>
                  </tr>
                </thead>
                <tbody>
                  {currentYearData.map(row => {
                    const prevRow = prevYearData.find(p => p.week === row.week);
                    const weekEvents = getEventsForWeek(year, row.week).filter(e => e.scope.kind === 'week');
                    const prevWeekEvents = showCompare
                      ? getEventsForWeek(year - 1, row.week).filter(e => e.scope.kind === 'week')
                      : [];
                    
                    const dayWeathers = DAYS.map(day => {
                      const date = getDateFromWeekAndDay(year, row.week, day);
                      const w = getWeatherForDate(date);
                      const temp = w && !isNaN(w.maxTemp) ? w.maxTemp : null;
                      const color = temp !== null ? getTemperatureColor(temp) : 'rgba(0,0,0,0.06)';
                      return { day, temp, color };
                    });

                    const prevDayWeathers = DAYS.map(day => {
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
                      <tr key={row.week} className="border-b">
                        <td className="relative px-1 py-0 text-center font-bold w-8 min-w-[32px] max-w-[32px] border-r tabular-nums align-middle">
                          <div className="h-[12px] leading-[12px] flex items-center justify-center">{row.week}</div>
                          {showCompare && <div className="h-[24px]"></div>}
                          {weekEvents.length > 0 && (
                            <span className="absolute top-0 right-0 z-10 pointer-events-auto">
                              <EventBadges events={weekEvents} size="xs" />
                            </span>
                          )}
                          {prevWeekEvents.length > 0 && (
                            <span className="absolute top-[12px] right-0 z-10 pointer-events-auto">
                              <EventBadges events={prevWeekEvents} size="xs" />
                            </span>
                          )}
                        </td>
                        
                        <td className="px-0 py-0 align-top text-center w-[32px] min-w-[32px] max-w-[32px] border-r whitespace-nowrap">
                          <div className="flex flex-col items-stretch justify-start leading-none">
                            <div className="h-[12px] w-[32px] flex items-stretch gap-0 overflow-hidden">
                                                          {dayWeathers.map((d, idx) => (
                                                            <div
                                                              key={idx}
                                                              className="w-[5px] h-full"
                                                              style={{ backgroundColor: d.color }}
                                                            />
                                                          ))}
                                                        </div>
                                                        {showCompare && (
                                                          <>
                                                            <div className="h-[12px] w-[32px] flex items-stretch gap-0 overflow-hidden border-t border-muted-foreground/10">
                                                              {prevDayWeathers.map((d, idx) => (
                                                                <div
                                                                  key={idx}
                                                                  className="w-[5px] h-full"
                                                                  style={{ backgroundColor: d.color }}
                                                                />
                                                              ))}
                                                            </div>
                                <div className={cn(
                                  "h-[12px] flex items-center justify-center text-[10px] font-bold border-t border-muted-foreground/5",
                                  tempDiff > 0.1 ? "text-orange-500" : tempDiff < -0.1 ? "text-blue-500" : "text-muted-foreground"
                                )}>
                                  {tempDiff > 0 ? '+' : ''}{tempDiff.toFixed(0)}°
                                </div>
                              </>
                            )}
                          </div>
                        </td>

                        {DAYS.map(day => {
                          const val = row[day] as number;
                          const prevVal = prevRow ? (prevRow[day] as number) : 0;
                          const s = dayStats[day];
                          const diff = val - prevVal;
                          const dayIso = getDateFromWeekAndDay(year, row.week, day);
                          const dayEvents = getEventsForDay(dayIso).filter(e => e.scope.kind === 'day');
                          const prevDayIso = getDateFromWeekAndDay(year - 1, row.week, day);
                          const prevDayEvents = showCompare
                            ? getEventsForDay(prevDayIso).filter(e => e.scope.kind === 'day')
                            : [];

                          return (
                            <td 
                              key={day} 
                              className="relative p-0 text-center font-sans align-top"
                            >
                              {dayEvents.length > 0 && (
                                <span className="absolute top-0 right-0 z-10 pointer-events-auto">
                                  <EventBadges events={dayEvents} size="xs" />
                                </span>
                              )}
                              {prevDayEvents.length > 0 && (
                                <span className="absolute top-[12px] right-0 z-10 pointer-events-auto">
                                  <EventBadges events={prevDayEvents} size="xs" />
                                </span>
                              )}
                              <div className="flex flex-col leading-none">
                                <div 
                                  className={cn(
                                    "h-[12px] flex items-center justify-center leading-[12px]",
                                    val > 0 && val === s.min ? "text-red-700 font-bold" : "",
                                    val > 0 && val === s.max ? "text-green-700 font-bold" : ""
                                  )}
                                  style={{ backgroundColor: getCellColor(day, val) }}
                                >
                                  {val > 0 ? formatCurrency(val) : '-'}
                                </div>
                                {showCompare && (
                                  <>
                                    <div className="h-[12px] flex items-center justify-center text-muted-foreground border-t border-muted-foreground/10 bg-white leading-[12px]">
                                      {prevVal > 0 ? formatCurrency(prevVal) : '-'}
                                    </div>
                                    <div className={cn(
                                      "h-[12px] flex items-center justify-center font-semibold border-t border-muted-foreground/5 bg-white leading-[12px]",
                                      diff > 0 ? "text-emerald-600" : diff < 0 ? "text-red-600" : "text-muted-foreground"
                                    )}>
                                      {val > 0 || prevVal > 0 ? (diff > 0 ? '+' : '') + formatCurrency(diff) : ''}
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
                              className={cn(
                                "h-[12px] flex items-center justify-center font-bold leading-[12px]",
                                row.total > 0 && row.total === dayStats.total.min ? "text-red-700" : "",
                                row.total > 0 && row.total === dayStats.total.max ? "text-green-700" : ""
                              )}
                              style={{ backgroundColor: getCellColor('total', row.total) }}
                            >
                              {row.total > 0 ? formatCurrency(row.total) : '-'}
                            </div>
                            {showCompare && (
                              <>
                                <div className="h-[12px] flex items-center justify-center text-muted-foreground font-bold border-t border-muted-foreground/10 bg-white leading-[12px]">
                                  {prevRow && prevRow.total > 0 ? formatCurrency(prevRow.total) : '-'}
                                </div>
                                <div className={cn(
                                  "h-[12px] flex items-center justify-center font-bold border-t border-muted-foreground/5 bg-white leading-[12px]",
                                  (row.total - (prevRow?.total || 0)) > 0 ? "text-emerald-600" : (row.total - (prevRow?.total || 0)) < 0 ? "text-red-600" : "text-muted-foreground"
                                )}>
                                  {row.total > 0 || (prevRow?.total || 0) > 0 ? (row.total - (prevRow?.total || 0) > 0 ? '+' : '') + formatCurrency(row.total - (prevRow?.total || 0)) : ''}
                                </div>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {(() => {
                    const hasData = dayStats.total.avg > 0;
                    if (!hasData) return null;

                    return (
                      <tr className="border-t-2 bg-muted/50 font-bold h-[24px]">
                        <td className="px-1 py-0 text-center font-bold w-8 min-w-[32px] max-w-[32px] border-r">Gem.</td>
                        <td className="px-0 py-0 text-center w-[32px] min-w-[32px] max-w-[32px] border-r"></td>
                        {DAYS.map(day => (
                          <td key={day} className="px-1 py-0 text-center font-sans font-bold">
                            {dayStats[day].avg > 0 ? formatCurrency(dayStats[day].avg) : '-'}
                          </td>
                        ))}
                        <td className="px-1 py-0 text-center font-sans font-bold">{dayStats.total.avg > 0 ? formatCurrency(dayStats.total.avg) : '-'}</td>
                      </tr>
                    );
                  })()}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        {/* Omzet % overzicht */}
        <Card className="min-w-0 border shadow-sm">
          <CardHeader className="py-2 px-3 bg-muted/5 border-b">
            <CardTitle className="text-xs font-bold flex items-center gap-1.5 uppercase tracking-wider"><TrendingUp className="h-3.5 w-3.5 text-primary" /> Omzet % Jaar</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-[10px] font-sans" style={{ borderCollapse: 'collapse' }}>
                <thead>
                  <tr className="border-b bg-muted/50 h-[24px]">
                    <th className="px-1 py-0 text-center font-bold w-8 min-w-[32px] max-w-[32px] border-r">Wk</th>
                    <th className="px-0 py-0 text-center font-semibold w-[32px] min-w-[32px] max-w-[32px] border-r" title="Weersomstandigheden (Ma t/m Za)">Weer</th>
                    {DAYS.map(day => (
                      <th key={day} className="px-1 py-0 text-center font-semibold">{DAY_LABELS[day]}</th>
                    ))}
                    <th className="px-1 py-0 text-center font-semibold">Totaal</th>
                  </tr>
                </thead>
                <tbody>
                  {(() => {
                    const maxPerKey: Record<string, number> = {};
                    const pctPerKey: Record<string, number[]> = {};
                    for (const key of [...DAYS, 'total'] as string[]) {
                      const values = currentYearData
                        .map(r => (key === 'total' ? r.total : r[key]) as number)
                        .filter(v => v > 0);
                      maxPerKey[key] = values.length > 0 ? Math.max(...values) : 0;
                      pctPerKey[key] = values.length > 0 ? values.map(v => Math.round((v / maxPerKey[key]) * 100)) : [];
                    }
                    
                    const minPctPerKey: Record<string, number> = {};
                    const maxPctPerKey: Record<string, number> = {};
                    const avgPctPerKey: Record<string, number> = {};
                    
                    for (const key of [...DAYS, 'total'] as string[]) {
                      const pcts = pctPerKey[key];
                      if (pcts.length > 0) {
                        minPctPerKey[key] = Math.min(...pcts);
                        maxPctPerKey[key] = Math.max(...pcts);
                        avgPctPerKey[key] = pcts.reduce((a, b) => a + b, 0) / pcts.length;
                      } else {
                        minPctPerKey[key] = 0;
                        maxPctPerKey[key] = 100;
                        avgPctPerKey[key] = 0;
                      }
                    }

                    const getPctColor = (pct: number, key: string) => {
                      if (pct <= 0) return '';
                      const avg = avgPctPerKey[key];
                      const lo = minPctPerKey[key];
                      const hi = maxPctPerKey[key];

                      if (pct < avg) {
                        const range = avg - lo;
                        const intensity = range > 0 ? (avg - pct) / range : 0;
                        const gb = Math.round(255 - 135 * intensity);
                        return `rgb(255, ${gb}, ${gb})`;
                      } else if (pct > avg) {
                        const range = hi - avg;
                        const intensity = range > 0 ? (pct - avg) / range : 0;
                        const rb = Math.round(255 - 135 * intensity);
                        return `rgb(${rb}, 255, ${rb})`;
                      }
                      return '';
                    };

                    return currentYearData.map(row => {
                      const totalPct = maxPerKey['total'] > 0 && row.total > 0 ? Math.round((row.total / maxPerKey['total']) * 100) : 0;
                      const weekEvents = getEventsForWeek(year, row.week).filter(e => e.scope.kind === 'week');
                      
                      const dayWeathers = DAYS.map(day => {
                        const date = getDateFromWeekAndDay(year, row.week, day);
                        const w = getWeatherForDate(date);
                        const temp = w && !isNaN(w.maxTemp) ? w.maxTemp : null;
                        const color = temp !== null ? getTemperatureColor(temp) : 'rgba(0,0,0,0.06)';
                        return { day, temp, color };
                      });

                      return (
                        <tr key={row.week} className="border-b h-[12px]">
                          <td className="relative px-1 py-0 text-center font-bold w-8 min-w-[32px] max-w-[32px] border-r tabular-nums leading-[12px]">
                            {row.week}
                            {weekEvents.length > 0 && (
                              <span className="absolute top-0 right-0 z-10 pointer-events-auto">
                                <EventBadges events={weekEvents} size="xs" />
                              </span>
                            )}
                          </td>
                          <td className="px-0 py-0 align-top text-center w-[32px] min-w-[32px] max-w-[32px] border-r whitespace-nowrap">
                            <div className="flex items-stretch h-[12px] w-[32px] mx-auto overflow-hidden">
                                                          {dayWeathers.map((d, idx) => (
                                                            <div
                                                              key={idx}
                                                              className="w-[5px] h-full"
                                                              style={{ backgroundColor: d.color }}
                                                            />
                                                          ))}
                                                        </div>
                          </td>
                          {DAYS.map(day => {
                            const val = row[day] as number;
                            const pct = maxPerKey[day] > 0 && val > 0 ? Math.round((val / maxPerKey[day]) * 100) : 0;
                            const dayIso = getDateFromWeekAndDay(year, row.week, day);
                            const dayEvents = getEventsForDay(dayIso).filter(e => e.scope.kind === 'day');
                            return (
                              <td key={day} className="relative px-1 py-0 text-center font-sans leading-[12px]" style={{ backgroundColor: pct > 0 ? getPctColor(pct, day) : '' }}>
                                {dayEvents.length > 0 && (
                                  <span className="absolute top-0 right-0 z-10 pointer-events-auto">
                                    <EventBadges events={dayEvents} size="xs" />
                                  </span>
                                )}
                                {pct > 0 ? pct : '-'}
                              </td>
                            );
                          })}
                          <td className="px-1 py-0 text-center font-sans font-bold leading-[12px]" style={{ backgroundColor: totalPct > 0 ? getPctColor(totalPct, 'total') : '' }}>
                            {totalPct > 0 ? totalPct : '-'}
                          </td>
                        </tr>
                      );
                    });
                  })()}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        {/* Interactieve grafieken per dag */}
                <div className="grid grid-cols-1 gap-4 lg:col-span-2">
                  {DAYS.map(day => {
                    const currentData = currentYearData.filter(d => d[day] > 0).map(d => ({ week: d.week, value: d[day] }));
                    const prevData = chartPrevYearData.filter(d => d[day] > 0).map(d => ({ week: d.week, value: d[day] }));

            const allValues = [...currentData, ...prevData].map(d => d.value);
            const rawMin = allValues.length > 0 ? Math.min(...allValues) : 0;
            const rawMax = allValues.length > 0 ? Math.max(...allValues) : 1000;
            const range = rawMax - rawMin || 1000;
            const niceStepsArr = [100, 250, 500, 1000, 2500, 5000, 10000];
            const step = niceStepsArr.find(s => range / s <= 6) || Math.ceil(range / 5 / 1000) * 1000;
            const defaultMin = Math.floor(rawMin / step) * step;
            const defaultMax = Math.ceil(rawMax / step) * step;

            const effectiveDomain = yDomains[day] ?? [defaultMin, defaultMax];
                        const rawTicks = niceTicks(effectiveDomain[0], effectiveDomain[1]);
                        const ticks = rawTicks.filter(t => t >= effectiveDomain[0] && t <= effectiveDomain[1]);
                        const yTicks = ticks.length > 0 ? ticks : effectiveDomain;

            return (
                          <Card key={day}>
                            <CardHeader className="py-3 flex flex-row items-center justify-between">
                              <CardTitle className="text-sm font-semibold">{DAY_FULL_LABELS[day]}</CardTitle>
                              <div className="flex items-center gap-2">
                                {day === 'maandag' && (
                                  <Button
                                    variant={showChartCompare ? 'default' : 'outline'}
                                    size="sm"
                                    className="h-7 px-2"
                                    onClick={() => setShowChartCompare(!showChartCompare)}
                                  >
                                    <CalendarSync className={cn(
                                      "h-4 w-4",
                                      showChartCompare ? "text-primary-foreground" : "text-muted-foreground"
                                    )} />
                                  </Button>
                                )}
                                <YAxisSliderPopover
                                  domain={effectiveDomain}
                                  onDomainChange={(d) => setYDomains(prev => ({ ...prev, [day]: d }))}
                                  min={Math.max(0, Math.floor((defaultMin - 3000) / 500) * 500)}
                                  max={Math.ceil((defaultMax + 3000) / 500) * 500}
                                  step={500}
                                  formatValue={formatOmzet}
                                  autoDomain={[defaultMin, defaultMax]}
                                />
                              </div>
                            </CardHeader>
                            <CardContent className="px-3 pb-1 pt-0">
                              <div className="h-72 w-full">
                                <ChartContainer config={chartConfig} className="h-full w-full">
                                  <ComposedChart margin={{ top: 10, right: 10, bottom: 0, left: 0 }}>
                                    <CartesianGrid stroke="hsl(var(--border))" strokeOpacity={0.7} horizontal={true} vertical={true} strokeDasharray="3 3" />
                                    <XAxis dataKey="week" type="number" domain={[1, 53]}
                                      ticks={[1, 5, 9, 13, 17, 21, 25, 29, 33, 37, 41, 45, 49, 53]}
                                      tick={{ fontSize: 10 }}
                                    />
                                    <YAxis dataKey="value" type="number" domain={effectiveDomain}
                                                                          ticks={yTicks} tick={{ fontSize: 10 }} width={44} allowDataOverflow={true}
                                                                          tickFormatter={formatOmzet} />
                                    <ChartTooltip content={renderDayTooltip} />
                                    <Line name={String(year - 1)} data={prevData} type="linear" dataKey="value"
                                      stroke="#cbd5e1" strokeWidth={1.5} dot={false} isAnimationActive={false} />
                                    <Line name={String(year)} data={currentData} type="linear" dataKey="value"
                                      stroke="hsl(var(--primary))" strokeWidth={2}
                                      dot={{ r: 2 }} isAnimationActive={false} />
                                  </ComposedChart>
                                </ChartContainer>
                              </div>
                            </CardContent>
                            {showChartCompare && (
                              <div>
                                <DayYearComparisonChart
                                  day={DAY_FULL_LABELS[day]}
                                  currentData={currentData.map(d => ({ week: d.week, value: d.value }))}
                                  prevData={prevData.map(d => ({ week: d.week, value: d.value }))}
                                />
                              </div>
                            )}
                          </Card>
            );
          })}
        </div>
      </main>
    </div>
  );
};

export default Omzet;
