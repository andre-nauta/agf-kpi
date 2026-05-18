import { useState, useMemo, useEffect } from 'react';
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
import { LoadingScreen } from '@/components/LoadingScreen';

const DAY_FULL_LABELS: Record<string, string> = {
  maandag: 'Maandag', dinsdag: 'Dinsdag', woensdag: 'Woensdag',
  donderdag: 'Donderdag', vrijdag: 'Vrijdag', zaterdag: 'Zaterdag',
};

const Besteding = () => {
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
          let sumOmzet = 0, totalKlanten = 0;
          const dayValues: Record<string, number> = {};
          for (const day of DAYS) {
            const besteding = calcBesteding(wd.days[day].omzet, wd.days[day].klanten);
            dayValues[day] = Math.round(besteding * 100) / 100;
            sumOmzet += wd.days[day].omzet;
            totalKlanten += wd.days[day].klanten;
          }
          const totalOmzet = (wd.weekOmzet && wd.weekOmzet > 0) ? wd.weekOmzet : sumOmzet;
          result.push({ week: w, ...dayValues, total: Math.round(calcBesteding(totalOmzet, totalKlanten) * 100) / 100 });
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
      const values = data.current.map(r => (key === 'total' ? r.total : r[key]) as number).filter(v => v > 0);
      stats[key] = values.length > 0 ? { min: Math.min(...values), max: Math.max(...values), avg: values.reduce((a, b) => a + b, 0) / values.length } : { min: 0, max: 0, avg: 0 };
    }
    return stats;
  }, [data]);

  const getCellColor = (key: string, value: number) => {
    const s = dayStats[key];
    if (!s || value <= 0 || s.avg === 0) return '';
    if (value < s.avg) {
      const range = s.avg - s.min;
      const intensity = range > 0 ? (s.avg - value) / range : 0;
      return `rgb(255, ${Math.round(255 - 135 * intensity)}, ${Math.round(255 - 135 * intensity)})`;
    } else if (value > s.avg) {
      const range = s.max - s.avg;
      const intensity = range > 0 ? (value - s.avg) / range : 0;
      return `rgb(${Math.round(255 - 135 * intensity)}, 255, ${Math.round(255 - 135 * intensity)})`;
    }
    return '';
  };

  if (loading || !data) return <LoadingScreen message="Besteding-data inladen..." />;

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="container mx-auto px-4 py-2 flex items-center justify-between"><NavBar /><AppMenu /></div>
        <LogoBanner />
      </header>
      <main className="container mx-auto px-4 py-6 space-y-6">
        <Card>
          <CardHeader className="py-2 flex flex-row items-center justify-between">
            <CardTitle className="text-sm font-semibold flex items-center gap-1.5"><ShoppingCart className="h-4 w-4 text-primary" />Besteding {year}</CardTitle>
            <Select value={String(year)} onValueChange={v => setYear(Number(v))}>
              <SelectTrigger className="h-7 w-20 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>{[year - 2, year - 1, year, year + 1].map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}</SelectContent>
            </Select>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-xs" style={{ borderCollapse: 'collapse' }}>
                <thead><tr className="border-b bg-muted/50"><th className="px-1.5 py-1 text-left font-semibold w-10">Wk</th>{DAYS.map(day => <th key={day} className="px-1 py-1 text-center font-semibold">{DAY_LABELS[day]}</th>)}<th className="px-1 py-1 text-center font-semibold">Gem.</th></tr></thead>
                <tbody>
                  {data.current.map(row => (
                    <tr key={row.week} className="border-b">
                      <td className="px-1.5 py-0.5 font-medium">{row.week}</td>
                      {DAYS.map(day => <td key={day} className={cn("px-1 py-0.5 text-center font-mono", row[day] > 0 && row[day] === dayStats[day].min && "text-red-700 font-bold", row[day] > 0 && row[day] === dayStats[day].max && "text-green-700 font-bold")} style={{ backgroundColor: getCellColor(day, row[day]) }}>{row[day] > 0 ? `€${row[day].toFixed(2)}` : '-'}</td>)}
                      <td className={cn("px-1 py-0.5 text-center font-mono font-bold", row.total > 0 && row.total === dayStats.total.min && "text-red-700", row.total > 0 && row.total === dayStats.total.max && "text-green-700")} style={{ backgroundColor: getCellColor('total', row.total) }}>{row.total > 0 ? `€${row.total.toFixed(2)}` : '-'}</td>
                    </tr>
                  ))}
                  <tr className="border-t-2 bg-muted/50 font-bold">
                    <td className="px-1.5 py-1 font-bold">Gem.</td>
                    {DAYS.map(day => <td key={day} className="px-1 py-1 text-center font-mono font-bold">{dayStats[day].avg > 0 ? `€${dayStats[day].avg.toFixed(2)}` : '-'}</td>)}
                    <td className="px-1 py-1 text-center font-mono font-bold">{dayStats.total.avg > 0 ? `€${dayStats.total.avg.toFixed(2)}` : '-'}</td>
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
            const rawMin = allValues.length > 0 ? Math.min(...allValues) : 0, rawMax = allValues.length > 0 ? Math.max(...allValues) : 50;
            const range = rawMax - rawMin || 50, step = [1, 2, 5, 10, 25, 50].find(s => range / s <= 6) || 10;
            const defaultMin = Math.floor(rawMin / step) * step, defaultMax = Math.ceil(rawMax / step) * step;
            const effectiveDomain = yDomains[day] ?? [defaultMin, defaultMax];

            return (
              <Card key={day}>
                <CardHeader className="py-3"><CardTitle className="text-sm font-semibold">{DAY_FULL_LABELS[day]}</CardTitle></CardHeader>
                <CardContent className="aspect-square">
                  <ChartContainer config={{current:{label:String(year), color:'hsl(var(--primary))'}, previous:{label:String(year-1), color:'hsl(var(--muted-foreground))'}}} className="h-full w-full">
                    <ScatterChart margin={{ top: 10, right: 10, bottom: 20, left: 10 }}>
                      <CartesianGrid horizontal={true} vertical={true} strokeDasharray="3 3" /><XAxis dataKey="week" type="number" domain={[1, 53]} ticks={[1, 5, 9, 13, 17, 21, 25, 29, 33, 37, 41, 45, 49, 53]} tick={{ fontSize: 10 }} label={{ value: 'Week', position: 'bottom', fontSize: 10, offset: 0 }} /><YAxis dataKey="value" type="number" domain={effectiveDomain} tick={{ fontSize: 10 }} width={40} allowDataOverflow={true} /><ChartTooltip content={<ChartTooltipContent />} /><Scatter name={String(year - 1)} data={prevData} fill="hsl(var(--muted-foreground))" opacity={0.5} /><Scatter name={String(year)} data={currentData} fill="hsl(var(--primary))" />
                    </ScatterChart>
                  </ChartContainer>
                  <div className="mt-2 px-2 space-y-1"><div className="flex justify-between text-[10px] text-muted-foreground"><span>€{effectiveDomain[0].toFixed(2)}</span><span>Y-as bereik</span><span>€{effectiveDomain[1].toFixed(2)}</span></div><Slider min={Math.max(0, defaultMin - 0.75)} max={defaultMax + 0.75} step={0.25} value={[effectiveDomain[0], effectiveDomain[1]]} onValueChange={(val) => setYDomains(prev => ({ ...prev, [day]: [val[0], val[1]] }))} /></div>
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