import { useState, useMemo } from 'react';
import { Header } from '@/components/Header';
import { DAYS, DAY_LABELS, getWeeksInYear, getISOWeek } from '@/lib/kpi-types';
import { getWeekData } from '@/lib/kpi-storage';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { ScatterChart, Scatter, XAxis, YAxis, CartesianGrid } from 'recharts';
import { TrendingUp } from 'lucide-react';
import { Slider } from '@/components/ui/slider';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

// Weer-imports voor de barcode
import { getDateFromWeekAndDay } from '@/lib/weather-service';
import { getWeatherForDate } from '@/lib/weather-storage';
import { getTemperatureColor } from '@/lib/weather-colors-storage';

const DAY_FULL_LABELS: Record<string, string> = {
  maandag: 'Maandag', dinsdag: 'Dinsdag', woensdag: 'Woensdag',
  donderdag: 'Donderdag', vrijdag: 'Vrijdag', zaterdag: 'Zaterdag',
};

const Omzet = () => {
  const now = new Date();
  const currentWeek = getISOWeek(now);
  const [year, setYear] = useState(now.getFullYear());
  const [showCompare, setShowCompare] = useState(false);
  const weeksInYear = getWeeksInYear(year);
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

  const currentYearData = getYearWeeklyData(year, year === now.getFullYear() ? currentWeek : undefined);
  const prevYearData = getYearWeeklyData(year - 1);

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

  const niceTicks = (min: number, max: number, count = 6): number[] => {
    const range = max - min;
    if (range <= 0) return [min];
    const rawStep = range / (count - 1);
    const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
    const niceSteps = [1, 2, 2.5, 5, 10];
    const niceStep = niceSteps.find(s => s * magnitude >= rawStep)! * magnitude;
    const niceMin = Math.floor(min / niceStep) * niceStep;
    const ticks: number[] = [];
    for (let v = niceMin; v <= max + niceStep * 0.5; v += niceStep) {
      ticks.push(parseFloat(v.toFixed(10)));
    }
    return ticks.length > 1 ? ticks : [min, max];
  };

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main className="container mx-auto px-4 py-6 space-y-6">
        <Card>
          <CardHeader className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
              <TrendingUp className="h-4 w-4 text-primary" />Omzet {year}
            </CardTitle>
            
            <div className="flex items-center gap-4">
              <div className="flex items-center space-x-2">
                <Checkbox 
                  id="compare" 
                  checked={showCompare} 
                  onCheckedChange={(checked) => setShowCompare(!!checked)} 
                />
                <Label htmlFor="compare" className="text-xs cursor-pointer select-none">Vergelijk vorig jaar</Label>
              </div>

              <Select value={String(year)} onValueChange={v => setYear(Number(v))}>
                <SelectTrigger className="h-7 w-20 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {[year - 2, year - 1, year, year + 1].map(y => (
                    <SelectItem key={y} value={String(y)}>{y}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-[10px] font-sans" style={{ borderCollapse: 'collapse' }}>
                <thead>
                  <tr className="border-b bg-muted/50">
                    <th className="px-1 py-1 text-center font-bold w-8 min-w-[32px] max-w-[32px] border-r">Wk</th>
                    <th className="px-0 py-1 text-center font-semibold w-[32px] min-w-[32px] max-w-[32px] border-r" title="Weersomstandigheden (Ma t/m Za)">Weer</th>
                    {DAYS.map(day => (
                      <th key={day} className="px-1 py-1 text-center font-semibold">{DAY_LABELS[day]}</th>
                    ))}
                    <th className="px-1 py-1 text-center font-semibold">Totaal</th>
                  </tr>
                </thead>
                <tbody>
                  {currentYearData.map(row => {
                    const prevRow = prevYearData.find(p => p.week === row.week);
                    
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
                        <td className="px-1 py-1 text-center font-bold w-8 min-w-[32px] max-w-[32px] border-r tabular-nums align-middle">
                          {row.week}
                        </td>
                        
                        <td className="px-0 py-1 align-middle text-center w-[32px] min-w-[32px] max-w-[32px] border-r whitespace-nowrap">
                          <div className="flex flex-col gap-1 items-center justify-center">
                            <div className="flex items-center gap-0 h-2.5 w-[30px] mx-auto overflow-hidden rounded-[1px] justify-center">
                              {dayWeathers.map((d, idx) => (
                                <div 
                                  key={idx} 
                                  className="w-[5px] h-full" 
                                  style={{ backgroundColor: d.color }} 
                                  title={`${DAY_LABELS[d.day]}: ${d.temp !== null ? `${Math.round(d.temp)}°C` : 'geen data'}`}
                                />
                              ))}
                            </div>
                            {showCompare && (
                              <>
                                <div className="flex items-center gap-0 h-2.5 w-[30px] mx-auto overflow-hidden rounded-[1px] justify-center border-t border-muted-foreground/10">
                                  {prevDayWeathers.map((d, idx) => (
                                    <div 
                                      key={idx} 
                                      className="w-[5px] h-full" 
                                      style={{ backgroundColor: d.color }} 
                                      title={`${DAY_LABELS[d.day]} (VJ): ${d.temp !== null ? `${Math.round(d.temp)}°C` : 'geen data'}`}
                                    />
                                  ))}
                                </div>
                                <div className={cn(
                                  "text-[8px] font-bold leading-none py-0.5",
                                  tempDiff > 0.1 ? "text-orange-500" : tempDiff < -0.1 ? "text-blue-500" : "text-muted-foreground"
                                )}>
                                  {tempDiff > 0 ? '+' : ''}{tempDiff.toFixed(1)}°
                                </div>
                              </>
                            )}
                          </div>
                        </td>

                        {DAYS.map(day => {
                          const val = row[day] as number;
                          const prevVal = prevRow ? (prevRow[day] as number) : 0;
                          const s = dayStats[day];
                          const diffVal = val - prevVal;

                          return (
                            <td 
                              key={day} 
                              className="p-0 text-center font-sans align-top"
                            >
                              <div className="flex flex-col min-h-full">
                                <div 
                                  className={cn(
                                    "px-1 py-1 leading-tight flex-1 flex items-center justify-center",
                                    val > 0 && val === s.min ? "text-red-700 font-bold" : "",
                                    val > 0 && val === s.max ? "text-green-700 font-bold" : ""
                                  )}
                                  style={{ backgroundColor: getCellColor(day, val) }}
                                >
                                  {val > 0 ? formatCurrency(val) : '-'}
                                </div>
                                {showCompare && (
                                  <>
                                    <div className="px-1 py-1 leading-tight bg-white text-muted-foreground border-t border-muted-foreground/10 flex-1 flex items-center justify-center">
                                      {prevVal > 0 ? formatCurrency(prevVal) : '-'}
                                    </div>
                                    <div className={cn(
                                      "px-1 py-1 leading-tight bg-white font-semibold flex-1 flex items-center justify-center border-t border-muted-foreground/5",
                                      diffVal > 0 ? "text-emerald-600" : diffVal < 0 ? "text-red-600" : "text-muted-foreground"
                                    )}>
                                      {val > 0 || prevVal > 0 ? (diffVal > 0 ? '+' : '') + formatCurrency(diffVal) : ''}
                                    </div>
                                  </>
                                )}
                              </div>
                            </td>
                          );
                        })}
                        
                        <td className="p-0 text-center font-sans align-top">
                          <div className="flex flex-col min-h-full">
                            <div 
                              className={cn(
                                "px-1 py-1 font-bold leading-tight flex-1 flex items-center justify-center",
                                row.total > 0 && row.total === dayStats.total.min ? "text-red-700" : "",
                                row.total > 0 && row.total === dayStats.total.max ? "text-green-700" : ""
                              )}
                              style={{ backgroundColor: getCellColor('total', row.total) }}
                            >
                              {row.total > 0 ? formatCurrency(row.total) : '-'}
                            </div>
                            {showCompare && (
                              <>
                                <div className="px-1 py-1 leading-tight text-muted-foreground font-bold bg-white border-t border-muted-foreground/10 flex-1 flex items-center justify-center">
                                  {prevRow && prevRow.total > 0 ? formatCurrency(prevRow.total) : '-'}
                                </div>
                                <div className={cn(
                                  "px-1 py-1 leading-tight bg-white font-bold flex-1 flex items-center justify-center border-t border-muted-foreground/5",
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
                      <tr className="border-t-2 bg-muted/50 font-bold">
                        <td className="px-1 py-1 text-center font-bold w-8 min-w-[32px] max-w-[32px] border-r">Gem.</td>
                        <td className="px-0 py-1 text-center w-[32px] min-w-[32px] max-w-[32px] border-r"></td>
                        {DAYS.map(day => (
                          <td key={day} className="px-1 py-1 text-center font-sans font-bold">
                            {dayStats[day].avg > 0 ? formatCurrency(dayStats[day].avg) : '-'}
                          </td>
                        ))}
                        <td className="px-1 py-1 text-center font-sans font-bold">{dayStats.total.avg > 0 ? formatCurrency(dayStats.total.avg) : '-'}</td>
                      </tr>
                    );
                  })()}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        {/* De rest van de grafieken blijft ongewijzigd */}
        <Card>
          <CardHeader className="py-2">
            <CardTitle className="text-sm font-semibold flex items-center gap-1.5"><TrendingUp className="h-4 w-4 text-primary" />Omzet % {year}</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-[10px] font-sans" style={{ borderCollapse: 'collapse' }}>
                <thead>
                  <tr className="border-b bg-muted/50">
                    <th className="px-1 py-0.5 text-center font-bold w-8 min-w-[32px] max-w-[32px] border-r">Wk</th>
                    <th className="px-0 py-0.5 text-center font-semibold w-[32px] min-w-[32px] max-w-[32px] border-r" title="Weersomstandigheden (Ma t/m Za)">Weer</th>
                    {DAYS.map(day => (
                      <th key={day} className="px-1 py-0.5 text-center font-semibold">{DAY_LABELS[day]}</th>
                    ))}
                    <th className="px-1 py-0.5 text-center font-semibold">Totaal</th>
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
                      
                      const dayWeathers = DAYS.map(day => {
                        const date = getDateFromWeekAndDay(year, row.week, day);
                        const w = getWeatherForDate(date);
                        const temp = w && !isNaN(w.maxTemp) ? w.maxTemp : null;
                        const color = temp !== null ? getTemperatureColor(temp) : 'rgba(0,0,0,0.06)';
                        return { day, temp, color };
                      });

                      return (
                        <tr key={row.week} className="border-b">
                          <td className="px-1 py-px text-center font-bold w-8 min-w-[32px] max-w-[32px] border-r tabular-nums leading-none">
                            {row.week}
                          </td>
                          <td className="px-0 py-px align-middle text-center w-[32px] min-w-[32px] max-w-[32px] border-r whitespace-nowrap">
                            <div className="flex items-center gap-0 h-3 w-[30px] mx-auto overflow-hidden rounded-[1px] justify-center">
                              {dayWeathers.map((d, idx) => (
                                <div 
                                  key={idx} 
                                  className="w-[5px] h-full" 
                                  style={{ backgroundColor: d.color }} 
                                  title={`${DAY_LABELS[d.day]}: ${d.temp !== null ? `${Math.round(d.temp)}°C` : 'geen data'}`}
                                />
                              ))}
                            </div>
                          </td>
                          {DAYS.map(day => {
                            const val = row[day] as number;
                            const pct = maxPerKey[day] > 0 && val > 0 ? Math.round((val / maxPerKey[day]) * 100) : 0;
                            return (
                              <td key={day} className="px-1 py-px text-center font-sans leading-none" style={{ backgroundColor: pct > 0 ? getPctColor(pct, day) : '' }}>
                                {pct > 0 ? pct : '-'}
                              </td>
                            );
                          })}
                          <td className="px-1 py-px text-center font-sans font-bold leading-none" style={{ backgroundColor: totalPct > 0 ? getPctColor(totalPct, 'total') : '' }}>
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

        <div className="grid grid-cols-1 gap-4">
          {DAYS.map(day => {
            const currentData = currentYearData.filter(d => d[day] > 0).map(d => ({ week: d.week, value: d[day] }));
            const prevData = prevYearData.filter(d => d[day] > 0).map(d => ({ week: d.week, value: d[day] }));

            const allValues = [...currentData, ...prevData].map(d => d.value);
            const rawMin = allValues.length > 0 ? Math.min(...allValues) : 0;
            const rawMax = allValues.length > 0 ? Math.max(...allValues) : 1000;
            const range = rawMax - rawMin || 1000;
            const niceStepsArr = [100, 250, 500, 1000, 2500, 5000, 10000];
            const step = niceStepsArr.find(s => range / s <= 6) || Math.ceil(range / 5 / 1000) * 1000;
            const defaultMin = Math.floor(rawMin / step) * step;
            const defaultMax = Math.ceil(rawMax / step) * step;

            const effectiveDomain = yDomains[day] ?? [defaultMin, defaultMax];
            const ticks = niceTicks(effectiveDomain[0], effectiveDomain[1]);

            return (
              <Card key={day}>
                <CardHeader className="py-3">
                  <CardTitle className="text-sm font-semibold">{DAY_FULL_LABELS[day]}</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="h-72 w-full">
                    <ChartContainer config={chartConfig} className="h-full w-full">
                      <ScatterChart margin={{ top: 10, right: 10, bottom: 20, left: 10 }}>
                        <CartesianGrid horizontal={true} vertical={true} strokeDasharray="3 3" />
                        <XAxis dataKey="week" type="number" domain={[1, 53]}
                          ticks={[1, 5, 9, 13, 17, 21, 25, 29, 33, 37, 41, 45, 49, 53]}
                          tick={{ fontSize: 10 }}
                          label={{ value: 'Week', position: 'bottom', fontSize: 10, offset: 0 }} />
                        <YAxis dataKey="value" type="number" domain={effectiveDomain}
                          ticks={ticks} tick={{ fontSize: 10 }} width={50} allowDataOverflow={true} />
                        <ChartTooltip content={<ChartTooltipContent />} />
                        <Scatter name={String(year - 1)} data={prevData} fill="hsl(var(--muted-foreground))" opacity={0.5} />
                        <Scatter name={String(year)} data={currentData} fill="hsl(var(--primary))" />
                      </ScatterChart>
                    </ChartContainer>
                  </div>
                  <div className="mt-2 px-2 space-y-1">
                    <div className="flex justify-between text-[10px] text-muted-foreground">
                      <span>€{formatCurrency(effectiveDomain[0])}</span>
                      <span>Y-as bereik</span>
                      <span>€{formatCurrency(effectiveDomain[1])}</span>
                    </div>
                    <Slider
                      min={Math.max(0, defaultMin - 3000)}
                      max={defaultMax + 3000}
                      step={1000}
                      value={[effectiveDomain[0], effectiveDomain[1]]}
                      onValueChange={(val) => setYDomains(prev => ({ ...prev, [day]: [val[0], val[1]] }))}
                      minStepsBetweenThumbs={1}
                    />
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </main>
    </div>
  );
};

export default Omzet;