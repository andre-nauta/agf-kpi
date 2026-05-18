import { useState, useMemo, useEffect } from 'react';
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
import { LoadingScreen } from '@/components/LoadingScreen';

const DAY_FULL_LABELS: Record<string, string> = {
  maandag: 'Maandag', dinsdag: 'Dinsdag', woensdag: 'Woensdag',
  donderdag: 'Donderdag', vrijdag: 'Vrijdag', zaterdag: 'Zaterdag',
};

const Omzet = () => {
  const now = new Date();
  const currentWeek = getISOWeek(now);
  const [year, setYear] = useState(now.getFullYear());
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<{ current: any[], prev: any[] } | null>(null);
  const [yDomains, setYDomains] = useState<Record<string, [number, number]>>({});

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      
      const fetchData = async (y: number, maxW: number) => {
        const result = [];
        for (let w = 1; w <= maxW; w++) {
          const wd = await getWeekData(y, w);
          let sumDays = 0;
          const dayValues: Record<string, number> = {};
          for (const day of DAYS) {
            dayValues[day] = wd.days[day].omzet;
            sumDays += wd.days[day].omzet;
          }
          const total = (wd.weekOmzet && wd.weekOmzet > 0) ? wd.weekOmzet : sumDays;
          result.push({ week: w, ...dayValues, total });
        }
        return result;
      };

      const curr = await fetchData(year, year === now.getFullYear() ? currentWeek : getWeeksInYear(year));
      const prev = await fetchData(year - 1, getWeeksInYear(year - 1));
      
      setData({ current: curr, prev });
      setLoading(false);
    };

    loadData();
  }, [year]);

  const dayStats = useMemo(() => {
    if (!data) return {};
    const stats: Record<string, { min: number; max: number; avg: number }> = {};
    for (const key of [...DAYS, 'total'] as string[]) {
      const values = data.current
        .map(r => (key === 'total' ? r.total : r[key]) as number)
        .filter(v => v > 0);
      
      const sum = values.reduce((a, b) => a + b, 0);
      stats[key] = values.length > 0
        ? { min: Math.min(...values), max: Math.max(...values), avg: sum / values.length }
        : { min: 0, max: 0, avg: 0 };
    }
    return stats;
  }, [data]);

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
    for (let v = niceMin; v <= max + niceStep * 0.5; v += niceStep) ticks.push(parseFloat(v.toFixed(10)));
    return ticks.length > 1 ? ticks : [min, max];
  };

  if (loading || !data) return <LoadingScreen message="Omzetcijfers inladen..." />;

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
              <SelectContent>{[year - 2, year - 1, year, year + 1].map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}</SelectContent>
            </Select>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-xs" style={{ borderCollapse: 'collapse' }}>
                <thead>
                  <tr className="border-b bg-muted/50">
                    <th className="px-1.5 py-1 text-left font-semibold w-10">Wk</th>
                    {DAYS.map(day => <th key={day} className="px-1 py-1 text-center font-semibold">{DAY_LABELS[day]}</th>)}
                    <th className="px-1 py-1 text-center font-semibold">Totaal</th>
                  </tr>
                </thead>
                <tbody>
                  {data.current.map(row => (
                    <tr key={row.week} className="border-b">
                      <td className="px-1.5 py-0.5 font-medium">{row.week}</td>
                      {DAYS.map(day => (
                        <td key={day} className={cn("px-1 py-0.5 text-center font-mono", row[day] > 0 && row[day] === dayStats[day].min && "text-red-700 font-bold", row[day] > 0 && row[day] === dayStats[day].max && "text-green-700 font-bold")} style={{ backgroundColor: getCellColor(day, row[day]) }}>
                          {row[day] > 0 ? formatCurrency(row[day]) : '-'}
                        </td>
                      ))}
                      <td className={cn("px-1 py-0.5 text-center font-mono font-bold", row.total > 0 && row.total === dayStats.total.min && "text-red-700", row.total > 0 && row.total === dayStats.total.max && "text-green-700")} style={{ backgroundColor: getCellColor('total', row.total) }}>
                        {row.total > 0 ? formatCurrency(row.total) : '-'}
                      </td>
                    </tr>
                  ))}
                  <tr className="border-t-2 bg-muted/50 font-bold">
                    <td className="px-1.5 py-1 font-bold">Gem.</td>
                    {DAYS.map(day => <td key={day} className="px-1 py-1 text-center font-mono font-bold">{dayStats[day].avg > 0 ? formatCurrency(dayStats[day].avg) : '-'}</td>)}
                    <td className="px-1 py-1 text-center font-mono font-bold">{dayStats.total.avg > 0 ? formatCurrency(dayStats.total.avg) : '-'}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 gap-4">
          {DAYS.map(day => {
            const currentData = data.current.filter(d => d[day] > 0).map(d => ({ week: d.week, value: d[day] }));
            const prevData = data.prev.filter(d => d[day] > 0).map(d => ({ week: d.week, value: d[day] }));
            const allValues = [...currentData, ...prevData].map(d => d.value);
            const rawMin = allValues.length > 0 ? Math.min(...allValues) : 0;
            const rawMax = allValues.length > 0 ? Math.max(...allValues) : 1000;
            const range = rawMax - rawMin || 1000;
            const niceStepsArr = [100, 250, 500, 1000, 2500, 5000, 10000];
            const step = niceStepsArr.find(s => range / s <= 6) || Math.ceil(range / 5 / 1000) * 1000;
            const defaultMin = Math.floor(rawMin / step) * step;
            const defaultMax = Math.ceil(rawMax / step) * step;
            const effectiveDomain = yDomains[day] ?? [defaultMin, defaultMax];

            return (
              <Card key={day}>
                <CardHeader className="py-3"><CardTitle className="text-sm font-semibold">{DAY_FULL_LABELS[day]}</CardTitle></CardHeader>
                <CardContent className="aspect-square">
                  <ChartContainer config={{current:{label:String(year), color:'hsl(var(--primary))'}, previous:{label:String(year-1), color:'hsl(var(--muted-foreground))'}}} className="h-full w-full">
                    <ScatterChart margin={{ top: 10, right: 10, bottom: 20, left: 10 }}>
                      <CartesianGrid horizontal={true} vertical={true} strokeDasharray="3 3" />
                      <XAxis dataKey="week" type="number" domain={[1, 53]} ticks={[1, 5, 9, 13, 17, 21, 25, 29, 33, 37, 41, 45, 49, 53]} tick={{ fontSize: 10 }} label={{ value: 'Week', position: 'bottom', fontSize: 10, offset: 0 }} />
                      <YAxis dataKey="value" type="number" domain={effectiveDomain} ticks={niceTicks(effectiveDomain[0], effectiveDomain[1])} tick={{ fontSize: 10 }} width={50} allowDataOverflow={true} />
                      <ChartTooltip content={<ChartTooltipContent />} />
                      <Scatter name={String(year - 1)} data={prevData} fill="hsl(var(--muted-foreground))" opacity={0.5} />
                      <Scatter name={String(year)} data={currentData} fill="hsl(var(--primary))" />
                    </ScatterChart>
                  </ChartContainer>
                  <div className="mt-2 px-2 space-y-1">
                    <div className="flex justify-between text-[10px] text-muted-foreground"><span>€{formatCurrency(effectiveDomain[0])}</span><span>Y-as bereik</span><span>€{formatCurrency(effectiveDomain[1])}</span></div>
                    <Slider min={Math.max(0, defaultMin - 3000)} max={defaultMax + 3000} step={1000} value={[effectiveDomain[0], effectiveDomain[1]]} onValueChange={(val) => setYDomains(prev => ({ ...prev, [day]: [val[0], val[1]] }))} />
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