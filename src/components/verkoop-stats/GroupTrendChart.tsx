import { useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Customized, ResponsiveContainer, Tooltip, Legend } from 'recharts';
import { WeekBoundaryLines } from '@/components/WeekReferenceLines';
import { Layers } from 'lucide-react';
import { GroupSeries, StatUnit, colorForIndex, formatStatValue } from '@/lib/verkoop-stats';

interface Props {
  series: GroupSeries;
  unit: StatUnit;
  groupLabel: string;
}

export function GroupTrendChart({ series, unit, groupLabel }: Props) {
  const [mode, setMode] = useState<'abs' | 'share'>('abs');
  const groups = series.groupNames.slice(0, 10);

  const data = useMemo(() => {
    return series.weeks.map(w => {
      const row: Record<string, number | string> = { week: `W${w.week}` };
      const total = groups.reduce((s, g) => s + (w.groups[g] ?? 0), 0);
      for (const g of groups) {
        const v = w.groups[g] ?? 0;
        row[g] = mode === 'abs' ? v : (total > 0 ? (v / total) * 100 : 0);
      }
      return row;
    });
  }, [series, groups, mode]);

  return (
    <Card>
      <CardHeader className="py-2 px-3 border-b flex-row items-center justify-between space-y-0 gap-2">
        <CardTitle className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
          <Layers className="h-3.5 w-3.5 text-primary" /> Jaarverloop per {groupLabel}
        </CardTitle>
        <div className="flex gap-1">
          <Button size="sm" variant={mode === 'abs' ? 'default' : 'outline'} className="h-6 px-2 text-[10px]" onClick={() => setMode('abs')}>Absoluut</Button>
          <Button size="sm" variant={mode === 'share' ? 'default' : 'outline'} className="h-6 px-2 text-[10px]" onClick={() => setMode('share')}>Aandeel %</Button>
        </div>
      </CardHeader>
      <CardContent className="p-2 h-72">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid stroke="hsl(var(--border))" strokeOpacity={0.7} strokeDasharray="3 3" vertical={false} />
            <Customized component={WeekBoundaryLines} labelFormat="W" />
            <XAxis dataKey="week" fontSize={9} interval={3} tickLine={false} />
            <YAxis
              fontSize={9}
              tickLine={false}
              domain={mode === 'share' ? [0, 100] : undefined}
              tickFormatter={(v: number) => mode === 'share' ? `${v}%` : formatStatValue(v, unit)}
            />
            <Tooltip
              contentStyle={{ fontSize: 10, padding: '4px 6px' }}
              formatter={(v: number, n: string) => [mode === 'share' ? `${v.toFixed(1)}%` : formatStatValue(v, unit), n]}
            />
            <Legend wrapperStyle={{ fontSize: 9 }} iconSize={7} />
            {groups.map((g, i) => (
              <Bar key={g} dataKey={g} stackId="a" fill={colorForIndex(i)} isAnimationActive={false} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}
