import { useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  ResponsiveContainer, ScatterChart, Scatter, XAxis, YAxis, CartesianGrid, Tooltip,
  Line, ComposedChart, BarChart, Bar, Cell,
} from 'recharts';
import { Thermometer } from 'lucide-react';
import { GroupSeries, StatUnit, formatStatValue, pearson, linearFit, TEMP_BUCKETS, bucketFor } from '@/lib/verkoop-stats';
import { getTemperatureColor } from '@/lib/weather-colors-storage';
import { cn } from '@/lib/utils';

interface Props {
  series: GroupSeries;
  unit: StatUnit;
  groupLabel: string;
}

const ALL = '__all__';

export function TempEffectSection({ series, unit, groupLabel }: Props) {
  const [group, setGroup] = useState<string>(ALL);

  const points = useMemo(() => {
    return series.weeks
      .filter(w => w.temp !== null && w.total > 0)
      .map(w => ({
        week: w.week,
        temp: Math.round((w.temp as number) * 10) / 10,
        value: group === ALL ? w.total : (w.groups[group] ?? 0),
      }))
      .filter(p => p.value > 0);
  }, [series, group]);

  const corr = pearson(points.map(p => p.temp), points.map(p => p.value));
  const fit = linearFit(points.map(p => p.temp), points.map(p => p.value));

  const scatterData = useMemo(() => {
    return points.map(p => ({
      ...p,
      trend: fit ? fit.intercept + fit.slope * p.temp : undefined,
    })).sort((a, b) => a.temp - b.temp);
  }, [points, fit]);

  const bucketData = useMemo(() => {
    return TEMP_BUCKETS.map(b => {
      const inB = points.filter(p => bucketFor(p.temp).label === b.label);
      const avg = inB.length > 0 ? inB.reduce((s, p) => s + p.value, 0) / inB.length : 0;
      return { label: b.label, avg, n: inB.length, color: getTemperatureColor(b.mid) };
    }).filter(b => b.n > 0);
  }, [points]);

  const sensitivity = useMemo(() => {
    const weeks = series.weeks.filter(w => w.temp !== null && w.total > 0);
    if (weeks.length < 4) return [];
    const temps = weeks.map(w => w.temp as number);
    const sorted = [...temps].sort((a, b) => a - b);
    const coldLimit = sorted[Math.floor(sorted.length / 3)];
    const warmLimit = sorted[Math.floor((sorted.length * 2) / 3)];
    return series.groupNames.map(g => {
      const vals = weeks.map(w => w.groups[g] ?? 0);
      const r = pearson(temps, vals);
      const cold = weeks.filter((w, i) => (w.temp as number) <= coldLimit && vals[i] > 0);
      const warm = weeks.filter((w, i) => (w.temp as number) >= warmLimit && vals[i] > 0);
      const avgOf = (arr: typeof weeks) => arr.length > 0 ? arr.reduce((s, w) => s + (w.groups[g] ?? 0), 0) / arr.length : 0;
      const c = avgOf(cold), wm = avgOf(warm);
      return { name: g, r, cold: c, warm: wm, idx: c > 0 ? (wm / c) * 100 : 0 };
    }).sort((a, b) => Math.abs(b.r ?? 0) - Math.abs(a.r ?? 0));
  }, [series]);

  const corrLabel = (r: number | null) => r === null ? '-' : r.toFixed(2);
  const corrClass = (r: number | null) => r === null ? 'text-muted-foreground' : r > 0.2 ? 'text-accent' : r < -0.2 ? 'text-destructive' : 'text-muted-foreground';

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="py-2 px-3 border-b flex-row items-center justify-between space-y-0 gap-2">
            <CardTitle className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
              <Thermometer className="h-3.5 w-3.5 text-primary" /> Temperatuur vs. verkoop per week
            </CardTitle>
            <Select value={group} onValueChange={setGroup}>
              <SelectTrigger className="w-40 h-6 text-[10px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Alle groepen</SelectItem>
                {series.groupNames.map(g => <SelectItem key={g} value={g}>{g}</SelectItem>)}
              </SelectContent>
            </Select>
          </CardHeader>
          <CardContent className="p-2">
            <p className="text-[10px] text-muted-foreground px-1 pb-1">
              Correlatie: <span className={cn('font-bold', corrClass(corr))}>{corrLabel(corr)}</span>
              {fit && <> · per +1°C {formatStatValue(Math.abs(fit.slope), unit)} {fit.slope >= 0 ? 'meer' : 'minder'}</>}
              {' '}· {points.length} weken
            </p>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={scatterData} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="hsl(var(--border))" strokeOpacity={0.7} strokeDasharray="3 3" />
                  <XAxis dataKey="temp" type="number" fontSize={9} tickLine={false} unit="°" domain={['dataMin - 1', 'dataMax + 1']} />
                  <YAxis fontSize={9} tickLine={false} tickFormatter={(v: number) => formatStatValue(v, unit)} />
                  <Tooltip
                    contentStyle={{ fontSize: 10, padding: '4px 6px' }}
                    formatter={(v: number, n: string) => [formatStatValue(v, unit), n === 'trend' ? 'Trend' : 'Verkoop']}
                    labelFormatter={(l) => `${l}°C`}
                  />
                  <Scatter dataKey="value" fill="hsl(var(--primary))" isAnimationActive={false} />
                  {fit && <Line dataKey="trend" stroke="hsl(var(--muted-foreground))" strokeDasharray="4 3" dot={false} isAnimationActive={false} />}
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="py-2 px-3 border-b">
            <CardTitle className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
              <Thermometer className="h-3.5 w-3.5 text-primary" /> Gemiddelde week per temperatuurklasse
            </CardTitle>
          </CardHeader>
          <CardContent className="p-2 h-[268px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={bucketData} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="hsl(var(--border))" strokeOpacity={0.7} strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" fontSize={9} tickLine={false} />
                <YAxis fontSize={9} tickLine={false} tickFormatter={(v: number) => formatStatValue(v, unit)} />
                <Tooltip
                  contentStyle={{ fontSize: 10, padding: '4px 6px' }}
                  formatter={(v: number, _n, p: any) => [`${formatStatValue(v, unit)} (${p.payload.n} wk)`, 'Gemiddeld']}
                />
                <Bar dataKey="avg" radius={[3, 3, 0, 0]} isAnimationActive={false}>
                  {bucketData.map((b, i) => <Cell key={i} fill={b.color} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {sensitivity.length > 0 && (
        <Card className="overflow-hidden">
          <CardHeader className="py-2 px-3 border-b">
            <CardTitle className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
              <Thermometer className="h-3.5 w-3.5 text-primary" /> Weersgevoeligheid per {groupLabel}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-[10px] font-sans border-collapse">
                <thead>
                  <tr className="border-b bg-muted/50 h-[22px]">
                    <th className="px-1 text-left font-bold">{groupLabel}</th>
                    <th className="px-1 text-right font-semibold">Correlatie</th>
                    <th className="px-1 text-right font-semibold">Koude weken</th>
                    <th className="px-1 text-right font-semibold">Warme weken</th>
                    <th className="px-1 text-right font-semibold">Index warm/koud</th>
                  </tr>
                </thead>
                <tbody>
                  {sensitivity.map(s => (
                    <tr key={s.name} className="border-b h-[16px]">
                      <td className="px-1 font-medium truncate max-w-[140px]">{s.name}</td>
                      <td className={cn('px-1 text-right tabular-nums font-bold', corrClass(s.r))}>{corrLabel(s.r)}</td>
                      <td className="px-1 text-right tabular-nums text-muted-foreground">{formatStatValue(s.cold, unit)}</td>
                      <td className="px-1 text-right tabular-nums">{formatStatValue(s.warm, unit)}</td>
                      <td className={cn('px-1 text-right tabular-nums font-semibold', s.idx === 0 ? 'text-muted-foreground' : s.idx >= 100 ? 'text-accent' : 'text-destructive')}>
                        {s.idx > 0 ? s.idx.toFixed(1) : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
