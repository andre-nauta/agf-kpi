import { useState } from 'react';
import { AppMenu } from '@/components/AppMenu';
import { DAYS, DAY_LABELS, getWeeksInYear, getISOWeek } from '@/lib/kpi-types';
import { getWeekData } from '@/lib/kpi-storage';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { ScatterChart, Scatter, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Legend } from 'recharts';
import { Users } from 'lucide-react';

const DAY_FULL_LABELS: Record<string, string> = {
  maandag: 'Maandag',
  dinsdag: 'Dinsdag',
  woensdag: 'Woensdag',
  donderdag: 'Donderdag',
  vrijdag: 'Vrijdag',
  zaterdag: 'Zaterdag',
};

const Klanten = () => {
  const now = new Date();
  const currentWeek = getISOWeek(now);
  const [year, setYear] = useState(now.getFullYear());
  const weeksInYear = getWeeksInYear(year);
  const weeksInPrevYear = getWeeksInYear(year - 1);

  // Get data for all weeks
  const getYearWeeklyData = (y: number, maxWeek?: number) => {
    const weeks = getWeeksInYear(y);
    const limit = maxWeek ?? weeks;
    const data = [];
    for (let w = 1; w <= limit; w++) {
      const weekData = getWeekData(y, w);
      let total = 0;
      const dayValues: Record<string, number> = {};
      for (const day of DAYS) {
        dayValues[day] = weekData.days[day].klanten;
        total += weekData.days[day].klanten;
      }
      data.push({ week: w, ...dayValues, total });
    }
    return data;
  };

  const currentYearData = getYearWeeklyData(year, year === now.getFullYear() ? currentWeek : undefined);
  const prevYearData = getYearWeeklyData(year - 1);

  // Compute min/max per day column for color coding
  const dayStats: Record<string, { min: number; max: number }> = {};
  for (const key of [...DAYS, 'total'] as string[]) {
    const values = currentYearData
      .map(r => (key === 'total' ? r.total : r[key]) as number)
      .filter(v => v > 0);
    if (values.length > 0) {
      dayStats[key] = { min: Math.min(...values), max: Math.max(...values) };
    } else {
      dayStats[key] = { min: 0, max: 0 };
    }
  }

  const getCellColor = (key: string, value: number, stats: Record<string, { min: number; max: number }>) => {
    const s = stats[key];
    if (!s || s.min === s.max || value <= 0) return '';
    const ratio = (value - s.min) / (s.max - s.min);
    if (ratio <= 0.5) {
      const t = ratio / 0.5;
      const r = 255;
      const g = Math.round(200 * t + 50 * (1 - t));
      const b = Math.round(200 * t + 50 * (1 - t));
      return `rgb(${r},${g},${b})`;
    } else {
      const t = (ratio - 0.5) / 0.5;
      const r = Math.round(200 * (1 - t) + 50 * t);
      const g = Math.round(200 + 55 * t);
      const b = Math.round(200 * (1 - t) + 50 * t);
      return `rgb(${r},${g},${b})`;
    }
  };


  const getChartData = (day: typeof DAYS[number]) => {
    const data: { week: number; current?: number; previous?: number }[] = [];
    
    for (let w = 1; w <= Math.max(weeksInYear, weeksInPrevYear); w++) {
      const currentVal = currentYearData.find(d => d.week === w)?.[day];
      const prevVal = prevYearData.find(d => d.week === w)?.[day];
      
      if (currentVal !== undefined && currentVal > 0) {
        data.push({ week: w, current: currentVal });
      }
      if (prevVal !== undefined && prevVal > 0) {
        data.push({ week: w, previous: prevVal });
      }
    }
    return data;
  };

  const chartConfig = {
    current: { label: String(year), color: 'hsl(var(--primary))' },
    previous: { label: String(year - 1), color: 'hsl(var(--muted-foreground))' },
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b bg-card">
        <div className="container mx-auto flex items-center justify-between px-4 py-2">
          <div className="flex items-center gap-3">
            <Users className="h-4 w-4 md:h-5 md:w-5 text-primary shrink-0" />
            <div>
              <h1 className="text-base md:text-xl font-bold tracking-tight">Klanten Overzicht</h1>
              <p className="text-xs text-muted-foreground">Aantal klanten per dag per week</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Select value={String(year)} onValueChange={v => setYear(Number(v))}>
              <SelectTrigger className="h-7 w-20 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[year - 2, year - 1, year, year + 1].map(y => (
                  <SelectItem key={y} value={String(y)}>{y}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <AppMenu />
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-6 space-y-6">
        {/* Table */}
        <Card>
          <CardHeader className="py-2">
            <CardTitle className="text-sm font-semibold">Weekoverzicht {year}</CardTitle>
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
                  {currentYearData.map(row => (
                    <tr key={row.week} className="border-b">
                      <td className="px-1.5 py-0.5 font-medium">{row.week}</td>
                      {DAYS.map(day => {
                        const val = row[day] as number;
                        const bg = val > 0 ? getCellColor(day, val, dayStats) : '';
                        return (
                          <td key={day} className="px-1 py-0.5 text-center font-mono" style={{ backgroundColor: bg }}>
                            {val || '-'}
                          </td>
                        );
                      })}
                      {(() => {
                        const bg = row.total > 0 ? getCellColor('total', row.total, dayStats) : '';
                        return (
                          <td className="px-1 py-0.5 text-center font-mono font-bold" style={{ backgroundColor: bg }}>
                            {row.total || '-'}
                          </td>
                        );
                      })()}
                    </tr>
                  ))}
                  {(() => {
                    const filledRows = currentYearData.filter(r => r.total > 0);
                    const count = filledRows.length;
                    if (count === 0) return null;
                    const avgPerDay: Record<string, number> = {};
                    for (const day of DAYS) {
                      const vals = filledRows.filter(r => (r[day] as number) > 0);
                      avgPerDay[day] = vals.length > 0 ? Math.round(vals.reduce((s, r) => s + (r[day] as number), 0) / vals.length) : 0;
                    }
                    const avgTotal = Math.round(filledRows.reduce((s, r) => s + r.total, 0) / count);
                    return (
                      <tr className="border-t-2 bg-muted/50 font-bold">
                        <td className="px-1.5 py-1 font-bold">Gem.</td>
                        {DAYS.map(day => (
                          <td key={day} className="px-1 py-1 text-center font-mono font-bold">
                            {avgPerDay[day] || '-'}
                          </td>
                        ))}
                        <td className="px-1 py-1 text-center font-mono font-bold">{avgTotal || '-'}</td>
                      </tr>
                    );
                  })()}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        {/* Charts - one per day */}
        <div className="grid grid-cols-1 gap-4">
          {DAYS.map(day => {
            const currentData = currentYearData
              .filter(d => d[day] > 0)
              .map(d => ({ week: d.week, value: d[day] }));
            const prevData = prevYearData
              .filter(d => d[day] > 0)
              .map(d => ({ week: d.week, value: d[day] }));

            // Calculate nice round min/max for Y-axis domain
            const allValues = [...currentData, ...prevData].map(d => d.value);
            const rawMin = allValues.length > 0 ? Math.min(...allValues) : 0;
            const rawMax = allValues.length > 0 ? Math.max(...allValues) : 100;
            const range = rawMax - rawMin || 100;
            const niceSteps = [10, 25, 50, 100, 250, 500, 1000];
            const step = niceSteps.find(s => range / s <= 6) || Math.ceil(range / 5 / 100) * 100;
            const minValue = Math.floor(rawMin / step) * step;
            const maxValue = Math.ceil(rawMax / step) * step;
            const ticks: number[] = [];
            for (let v = minValue; v <= maxValue; v += step) ticks.push(v);

            return (
              <Card key={day}>
                <CardHeader className="py-3">
                  <CardTitle className="text-sm font-semibold">{DAY_FULL_LABELS[day]}</CardTitle>
                </CardHeader>
                <CardContent className="aspect-square">
                  <ChartContainer config={chartConfig} className="h-full w-full">
                    <ScatterChart margin={{ top: 10, right: 10, bottom: 20, left: 10 }}>
                      <CartesianGrid horizontal={true} vertical={true} strokeDasharray="3 3" />
                      <XAxis 
                        dataKey="week" 
                        type="number" 
                        domain={[1, 53]} 
                        ticks={[1, 5, 9, 13, 17, 21, 25, 29, 33, 37, 41, 45, 49, 53]}
                        tick={{ fontSize: 10 }}
                        label={{ value: 'Week', position: 'bottom', fontSize: 10, offset: 0 }}
                      />
                      <YAxis 
                        dataKey="value" 
                        type="number"
                        domain={[minValue, maxValue]}
                        ticks={ticks}
                        tick={{ fontSize: 10 }}
                        width={40}
                      />
                      <ChartTooltip content={<ChartTooltipContent />} />
                      <Scatter 
                        name={String(year - 1)} 
                        data={prevData} 
                        fill="hsl(var(--muted-foreground))"
                        opacity={0.5}
                      />
                      <Scatter 
                        name={String(year)} 
                        data={currentData} 
                        fill="hsl(var(--primary))"
                      />
                    </ScatterChart>
                  </ChartContainer>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </main>
    </div>
  );
};

export default Klanten;
