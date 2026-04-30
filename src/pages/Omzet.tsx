import { useState } from 'react';
import { AppMenu } from '@/components/AppMenu';
import { NavBar } from '@/components/NavBar';
import { LogoBanner } from '@/components/LogoBanner';
import { DAYS, DAY_LABELS, getWeeksInYear, getISOWeek } from '@/lib/kpi-types';
import { getWeekData } from '@/lib/kpi-storage';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { ScatterChart, Scatter, XAxis, YAxis, CartesianGrid } from 'recharts';
import { TrendingUp } from 'lucide-react';
import { Slider } from '@/components/ui/slider';
import { cn } from '@/lib/utils';

const DAY_FULL_LABELS: Record<string, string> = {
  maandag: 'Maandag', dinsdag: 'Dinsdag', woensdag: 'Woensdag',
  donderdag: 'Donderdag', vrijdag: 'Vrijdag', zaterdag: 'Zaterdag',
};

const Omzet = () => {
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

  const dayStats: Record<string, { min: number; max: number }> = {};
  for (const key of [...DAYS, 'total'] as string[]) {
    const values = currentYearData
      .map(r => (key === 'total' ? r.total : r[key]) as number)
      .filter(v => v > 0);
    dayStats[key] = values.length > 0
      ? { min: Math.min(...values), max: Math.max(...values) }
      : { min: 0, max: 0 };
  };

  const getCellColor = (key: string, value: number, avg: number) => {
    // Guard – if there is no data or the value is empty, keep no background
    if (!dayStats[key] || value <= 0) return '';

    // Determine colour based on distance from the day-average
    const lowerThreshold = avg * 0.9;   // below 90 % of avg → red
    const upperThreshold = avg * 1.1;   // above 110 % of avg → green

    if (value <= lowerThreshold) {
      // The lower the value, the darker the red (linear mapping)
      const intensity = 1 - value / lowerThreshold; // 0 → 1
      const r = 255;
      const g = Math.round(180 + 75 * intensity);
      const b = Math.round(180 + 75 * intensity);
      return `rgb(${r},${g},${b})`;
    }
    if (value >= upperThreshold) {
      // The higher the value, the darker the green (linear mapping)
      const intensity = (value - upperThreshold) / (dayStats[key].max - upperThreshold);
      const r = Math.round(255 - 111 * intensity);
      const g = Math.round(255 - 17 * intensity);
      const b = Math.round(255 - 111 * intensity);
      return `rgb(${r},${g},${b})`;
    }
    // Values inside the 90‑110 % band stay neutral (no extra class)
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
      <header className="border-b bg-card">
        <div className="container mx-auto px-4 py-2 flex items-center justify-between">
          <NavBar />
          <AppMenu />
        </div>
        <LogoBanner />
      </header>

      <main className="container mx-auto px-4 py-6 space-y-6">
        <Card>
          <CardHeader className="py-2 flex flex-row items-center justify-between">
            <CardTitle className="text-sm font-semibold flex items-center gap-1.5"><TrendingUp className="h-4 w-4 text-primary" />Omzet {year}</CardTitle>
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
              <table className="w-full text-xs" style={{ borderCollapse: 'collapse' }}>
                <thead>
                  <tr className="border-b bg-muted/50">
                    <th className="px-1.5 py-1 text-left font-semibold w-10">Wk</th>
                    {DAYS.map(day => (
                      <th key={day} className="px-1 py-1 text-center font-semibold">{DAY_LABELS[day]}</th>
                    ))}
                    <th className="px-1 py-1 text-center font-semibold">Totaal</th>
                  </tr>
                </thead>
                <tbody>
                  {currentYearData.map(row => {
                    // Calculate day averages for this row
                    const dayAverages: Record<string, number> = {};
                    for (const day of DAYS) {
                      const dayValues = currentYearData
                        .map(r => (r[day] as number))
                        .filter(v => v > 0);
                      dayAverages[day] = dayValues.length > 0 
                        ? dayValues.reduce((a, b) => a + b, 0) / dayValues.length 
                        : 0;
                    }
                    const totalValues = currentYearData
                      .map(r => r.total as number)
                      .filter(v => v > 0);
                    dayAverages.total = totalValues.length > 0 
                      ? totalValues.reduce((a, b) => a + b, 0) / totalValues.length 
                      : 0;

                    return (
                      <tr key={row.week} className="border-b">
                        <td className="px-1.5 py-0.5 font-medium">{row.week}</td>
                        {DAYS.map(day => {
                          const val = row[day] as number;
                          const avg = dayAverages[day];
                          const dayValues = currentYearData
                            .map(r => (r[day] as number))
                            .filter(v => v > 0);
                          const minVal = dayValues.length > 0 ? Math.min(...dayValues) : 0;
                          const maxVal = dayValues.length > 0 ? Math.max(...dayValues) : 0;

                          return (
                            <td 
                              key={day} 
                              className={cn(
                                "px-1 py-0.5 text-center font-mono",
                                val > 0 && val === minVal ? "text-red-600 font-medium" : "",
                                val > 0 && val === maxVal ? "text-green-600 font-medium" : ""
                              )}
                              style={{ backgroundColor: val > 0 ? getCellColor(day, val, avg) : '' }}
                            >
                              {val > 0 ? formatCurrency(val) : '-'}
                            </td>
                          );
                        })}
                        <td 
                          className={cn(
                            "px-1 py-0.5 text-center font-mono font-bold",
                            row.total > 0 && row.total === Math.min(...totalValues) ? "text-red-600 font-medium" : "",
                            row.total > 0 && row.total === Math.max(...totalValues) ? "text-green-600 font-medium" : ""
                          )}
                          style={{ backgroundColor: row.total > 0 ? getCellColor('total', row.total, dayAverages.total) : '' }}
                        >
                          {row.total > 0 ? formatCurrency(row.total) : '-'}
                        </td>
                      </tr>
                    );
                  })}
                  {(() => {
                    const filledRows = currentYearData.filter(r => r.total > 0);
                    const count = filledRows.length;
                    if (count === 0) return null;
                    
                    // Calculate averages for the footer
                    const avgPerDay: Record<string, number> = {};
                    for (const day of DAYS) {
                      const vals = filledRows.filter(r => (r[day] as number) > 0);
                      avgPerDay[day] = vals.length > 0 ? vals.reduce((s, r) => s + (r[day] as number), 0) / vals.length : 0;
                    }
                    const avgTotal = filledRows.reduce((s, r) => s + r.total, 0) / count;

                    return (
                      <tr className="border-t-2 bg-muted/50 font-bold">
                        <td className="px-1.5 py-1 font-bold">Gem.</td>
                        {DAYS.map(day => (
                          <td key={day} className="px-1 py-1 text-center font-mono font-bold">
                            {avgPerDay[day] > 0 ? formatCurrency(avgPerDay[day]) : '-'}
                          </td>
                        ))}
                        <td className="px-1 py-1 text-center font-mono font-bold">{avgTotal > 0 ? formatCurrency(avgTotal) : '-'}</td>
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
            <CardTitle className="text-sm font-semibold flex items-center gap-1.5"><TrendingUp className="h-4 w-4 text-primary" />Omzet % {year}</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-xs" style={{ borderCollapse: 'collapse' }}>
                <thead>
                  <tr className="border-b bg-muted/50">
                    <th className="px-1.5 py-1 text-left font-semibold w-10">Wk</th>
                    {DAYS.map(day => (
                      <th key={day} className="px-1 py-1 text-center font-semibold">{DAY_LABELS[day]}</th>
                    ))}
                    <th className="px-1 py-1 text-center font-semibold">Totaal</th>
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
                    for (const key of [...DAYS, 'total'] as string[]) {
                      const pcts = pctPerKey[key];
                      minPctPerKey[key] = pcts.length > 0 ? Math.min(...pcts) : 0;
                      maxPctPerKey[key] = pcts.length > 0 ? Math.max(...pcts) : 100;
                    }

                    const getPctColor = (pct: number, key: string) => {
                      if (pct <= 0) return '';
                      const lo = minPctPerKey[key];
                      const hi = maxPctPerKey[key];
                      const ratio = hi > lo ? (pct - lo) / (hi - lo) : 1;
                      if (ratio <= 0.5) {
                        const t = ratio / 0.5;
                        const r = 255;
                        const g = Math.round(180 + 75 * t);
                        const b = Math.round(180 + 75 * t);
                        return `rgb(${r},${g},${b})`;
                      } else {
                        const t = (ratio - 0.5) / 0.5;
                        const r = Math.round(255 - 111 * t);
                        const g = Math.round(255 - 17 * t);
                        const b = Math.round(255 - 111 * t);
                        return `rgb(${r},${g},${b})`;
                      }
                    };

                    return currentYearData.map(row => {
                      const totalPct = maxPerKey['total'] > 0 && row.total > 0 ? Math.round((row.total / maxPerKey['total']) * 100) : 0;
                      return (
                        <tr key={row.week} className="border-b">
                          <td className="px-1.5 py-0.5 font-medium">{row.week}</td>
                          {DAYS.map(day => {
                            const val = row[day] as number;
                            const pct = maxPerKey[day] > 0 && val > 0 ? Math.round((val / maxPerKey[day]) * 100) : 0;
                            return (
                              <td key={day} className="px-1 py-0.5 text-center font-mono" style={{ backgroundColor: pct > 0 ? getPctColor(pct, day) : '' }}>
                                {pct > 0 ? pct : '-'}
                              </td>
                            );
                          })}
                          <td className="px-1 py-0.5 text-center font-mono font-bold" style={{ backgroundColor: totalPct > 0 ? getPctColor(totalPct, 'total') : '' }}>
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
                <CardContent className="aspect-square">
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