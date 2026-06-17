import { useState, useMemo } from 'react';
import { AppMenu } from '@/components/AppMenu';
import { NavBar } from '@/components/NavBar';
import { LogoBanner } from '@/components/LogoBanner';
import { DAYS, DAY_LABELS, getWeeksInYear, getISOWeek, calcBesteding } from '@/lib/kpi-types';
import { getWeekData } from '@/lib/kpi-storage';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { ScatterChart, Scatter, XAxis, YAxis, CartesianGrid } from 'recharts';
import { ShoppingCart } from 'lucide-react';
import { Slider } from '@/components/ui/slider';
import { cn } from '@/lib/utils';

const DAY_FULL_LABELS: Record<string, string> = {
  maandag: 'Maandag', dinsdag: 'Dinsdag', woensdag: 'Woensdag',
  donderdag: 'Donderdag', vrijdag: 'Vrijdag', zaterdag: 'Zaterdag',
};

const Besteding = () => {
  const now = new Date();
  const currentWeek = getISOWeek(now);
  const [year, setYear] = useState(now.getFullYear());
  const weeksInYear = getWeeksInYear(year);
  const weeksInPrevYear = getWeeksInYear(year - 1);
  const [yDomains, setYDomains] = useState<Record<string, [number, number]>>({});

  const getYearWeeklyData = (y: number, maxWeek?: number) => {
    const weeks = getWeeksInYear(y);
    const limit = maxWeek ?? weeks;
    const data = [];
    for (let w = 1; w <= limit; w++) {
      const weekData = getWeekData(y, w);
      let sumOmzet = 0, totalKlanten = 0;
      const dayValues: Record<string, number> = {};
      for (const day of DAYS) {
        const besteding = calcBesteding(weekData.days[day].omzet, weekData.days[day].klanten);
        dayValues[day] = Math.round(besteding * 100) / 100;
        sumOmzet += weekData.days[day].omzet;
        totalKlanten += weekData.days[day].klanten;
      }
      const totalOmzet = (weekData.weekOmzet && weekData.weekOmzet > 0) ? weekData.weekOmzet : sumOmzet;
      const totalBesteding = calcBesteding(totalOmzet, totalKlanten);
      data.push({ week: w, ...dayValues, total: Math.round(totalBesteding * 100) / 100 });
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

  const formatCurrency = (v: number) => `€${v.toFixed(2)}`;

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
      <header className="border-b bg-card">
        <LogoBanner />
        <div className="container mx-auto px-4 py-2 flex items-center justify-between">
          <NavBar />
          <AppMenu />
        </div>
      </header>

      <main className="container mx-auto px-4 py-6 space-y-6">
        <Card>
          <CardHeader className="py-2 flex flex-row items-center justify-between">
            <CardTitle className="text-sm font-semibold flex items-center gap-1.5"><ShoppingCart className="h-4 w-4 text-primary" />Besteding {year}</CardTitle>
            <Select value={String(year)} onValueChange={v => setYear(Number(v))}>
              <SelectTrigger className="h-7 w-20 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {[year - 2, year - 1, year, year + 1].map(y => (
                  <SelectItem key={y} value={String(y)}>{y}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-[10px] font-sans" style={{ borderCollapse: 'collapse' }}>
                <thead>
                  <tr className="border-b bg-muted/50">
                    <th className="px-1 py-0.5 text-left font-semibold w-10">Wk</th>
                    {DAYS.map(day => (
                      <th key={day} className="px-1 py-0.5 text-center font-semibold">{DAY_LABELS[day]}</th>
                    ))}
                    <th className="px-1 py-0.5 text-center font-semibold">Gem.</th>
                  </tr>
                </thead>
                <tbody>
                  {currentYearData.map(row => (
                    <tr key={row.week} className="border-b">
                      <td className="px-1 py-px font-medium">{row.week}</td>
                      {DAYS.map(day => {
                        const val = row[day] as number;
                        const s = dayStats[day];

                        return (
                          <td 
                            key={day} 
                            className={cn(
                              "px-1 py-px text-center font-sans",
                              val > 0 && val === s.min ? "text-red-700 font-bold" : "",
                              val > 0 && val === s.max ? "text-green-700 font-bold" : ""
                            )}
                            style={{ backgroundColor: getCellColor(day, val) }}
                          >
                            {val > 0 ? formatCurrency(val) : '-'}
                          </td>
                        );
                      })}
                      <td 
                        className={cn(
                          "px-1 py-px text-center font-sans font-bold",
                          row.total > 0 && row.total === dayStats.total.min ? "text-red-700" : "",
                          row.total > 0 && row.total === dayStats.total.max ? "text-green-700" : ""
                        )}
                        style={{ backgroundColor: getCellColor('total', row.total) }}
                      >
                        {row.total > 0 ? formatCurrency(row.total) : '-'}
                      </td>
                    </tr>
                  ))}
                  {(() => {
                    const hasData = dayStats.total.avg > 0;
                    if (!hasData) return null;

                    return (
                      <tr className="border-t-2 bg-muted/50 font-bold">
                        <td className="px-1 py-0.5 font-bold">Gem.</td>
                        {DAYS.map(day => (
                          <td key={day} className="px-1 py-0.5 text-center font-sans font-bold">
                            {dayStats[day].avg > 0 ? formatCurrency(dayStats[day].avg) : '-'}
                          </td>
                        ))}
                        <td className="px-1 py-0.5 text-center font-sans font-bold">{dayStats.total.avg > 0 ? formatCurrency(dayStats.total.avg) : '-'}</td>
                      </tr>
                    );
                  })()}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="py-2">
            <CardTitle className="text-sm font-semibold flex items-center gap-1.5"><ShoppingCart className="h-4 w-4 text-primary" />Besteding % {year}</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-[10px] font-sans" style={{ borderCollapse: 'collapse' }}>
                <thead>
                  <tr className="border-b bg-muted/50">
                    <th className="px-1 py-0.5 text-left font-semibold w-10">Wk</th>
                    {DAYS.map(day => (
                      <th key={day} className="px-1 py-0.5 text-center font-semibold">{DAY_LABELS[day]}</th>
                    ))}
                    <th className="px-1 py-0.5 text-center font-semibold">Gem.</th>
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
                      return (
                        <tr key={row.week} className="border-b">
                          <td className="px-1 py-px font-medium">{row.week}</td>
                          {DAYS.map(day => {
                            const val = row[day] as number;
                            const pct = maxPerKey[day] > 0 && val > 0 ? Math.round((val / maxPerKey[day]) * 100) : 0;
                            return (
                              <td key={day} className="px-1 py-px text-center font-sans" style={{ backgroundColor: pct > 0 ? getPctColor(pct, day) : '' }}>
                                {pct > 0 ? pct : '-'}
                              </td>
                            );
                          })}
                          <td className="px-1 py-px text-center font-sans font-bold" style={{ backgroundColor: totalPct > 0 ? getPctColor(totalPct, 'total') : '' }}>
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
            const rawMax = allValues.length > 0 ? Math.max(...allValues) : 50;
            const range = rawMax - rawMin || 50;
            const niceStepsArr = [1, 2, 5, 10, 25, 50];
            const step = niceStepsArr.find(s => range / s <= 6) || Math.ceil(range / 5 / 10) * 10;
            const defaultMin = Math.floor(rawMin / step) * step;
            const defaultMax = Math.ceil(rawMax / step) * step;

            const effectiveDomain = yDomains[day] ?? [defaultMin, defaultMax];
            const ticks = niceTicks(effectiveDomain[0], effectiveDomain[1]);

            return (
              <Card key={day}>
                <CardHeader className="py-3">
                  <CardTitle className="text-sm font-semibold">{DAY_FULL_LABELS[day]}</CardTitle>
                </CardHeader>
                <CardContent className="aspect-square">
                  <ChartContainer config={chartConfig} className="h-full w-full">
                    <ScatterChart margin={{ top: 10, right: 10, bottom: 20, left: 10 }}>
                      <CartesianGrid horizontal={true} vertical={true} strokeDasharray="3 3" />
                      <XAxis dataKey="week" type="number" domain={[1, 53]}
                        ticks={[1, 5, 9, 13, 17, 21, 25, 29, 33, 37, 41, 45, 49, 53]}
                        tick={{ fontSize: 10 }}
                        label={{ value: 'Week', position: 'bottom', fontSize: 10, offset: 0 }} />
                      <YAxis dataKey="value" type="number" domain={effectiveDomain}
                        ticks={ticks} tick={{ fontSize: 10 }} width={40} allowDataOverflow={true} />
                      <ChartTooltip content={<ChartTooltipContent />} />
                      <Scatter name={String(year - 1)} data={prevData} fill="hsl(var(--muted-foreground))" opacity={0.5} />
                      <Scatter name={String(year)} data={currentData} fill="hsl(var(--primary))" />
                    </ScatterChart>
                  </ChartContainer>
                  <div className="mt-2 px-2 space-y-1">
                    <div className="flex justify-between text-[10px] text-muted-foreground">
                      <span>{formatCurrency(effectiveDomain[0])}</span>
                      <span>Y-as bereik</span>
                      <span>{formatCurrency(effectiveDomain[1])}</span>
                    </div>
                    <Slider
                      min={Math.max(0, defaultMin - 0.75)}
                      max={defaultMax + 0.75}
                      step={0.25}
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

export default Besteding;