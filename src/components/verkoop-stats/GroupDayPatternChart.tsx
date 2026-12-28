import { useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Tooltip, Legend } from 'recharts';
import { CalendarDays } from 'lucide-react';
import { SALE_DAYS, SALE_DAY_LABELS } from '@/lib/article-types';
import { GroupSeries, colorForIndex } from '@/lib/verkoop-stats';

interface Props {
  series: GroupSeries;
  groupLabel: string;
}

export function GroupDayPatternChart({ series, groupLabel }: Props) {
  const groups = series.groupNames.slice(0, 10);

  const data = useMemo(() => {
    return SALE_DAYS.map(day => {
      const row: Record<string, number | string> = { name: SALE_DAY_LABELS[day] };
      for (const g of groups) {
        let val = 0, total = 0;
        for (const w of series.weeks) {
          const gd = w.groupDays[g];
          if (!gd) continue;
          val += gd[day] ?? 0;
          for (const d2 of SALE_DAYS) total += gd[d2] ?? 0;
        }
        row[g] = total > 0 ? (val / total) * 100 : 0;
      }
      return row;
    });
  }, [series, groups]);

  if (groups.length === 0) return null;

  return (
    <Card>
      <CardHeader className="py-2 px-3 border-b">
        <CardTitle className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
          <CalendarDays className="h-3.5 w-3.5 text-primary" /> Dagpatroon per {groupLabel} (aandeel van de week)
        </CardTitle>
      </CardHeader>
      <CardContent className="p-2 h-64">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid stroke="hsl(var(--border))" strokeOpacity={0.7} strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="name" fontSize={9} tickLine={false} />
            <YAxis fontSize={9} tickLine={false} tickFormatter={(v: number) => `${v}%`} />
            <Tooltip
              contentStyle={{ fontSize: 10, padding: '4px 6px' }}
              formatter={(v: number, n: string) => [`${v.toFixed(1)}%`, n]}
            />
            <Legend wrapperStyle={{ fontSize: 9 }} iconSize={7} />
            {groups.map((g, i) => (
              <Bar key={g} dataKey={g} fill={colorForIndex(i)} isAnimationActive={false} radius={[2, 2, 0, 0]} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}
