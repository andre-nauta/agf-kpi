import { useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { TrendingUp } from 'lucide-react';
import { MiniSparkline } from '@/components/MiniSparkline';
import { GroupSeries, StatUnit, formatStatValue } from '@/lib/verkoop-stats';
import { cn } from '@/lib/utils';

interface Props {
  series: GroupSeries;
  unit: StatUnit;
  groupLabel: string;
}

export function GroupGrowthTable({ series, unit, groupLabel }: Props) {
  const [periode, setPeriode] = useState(4);

  const rows = useMemo(() => {
    const weeks = series.weeks.filter(w => w.total > 0);
    const cur = weeks.slice(-periode);
    const prev = weeks.slice(-periode * 2, -periode);
    return series.groupNames.map(g => {
      const c = cur.reduce((s, w) => s + (w.groups[g] ?? 0), 0);
      const p = prev.reduce((s, w) => s + (w.groups[g] ?? 0), 0);
      const idx = p > 0 ? (c / p) * 100 : 0;
      return {
        name: g,
        cur: c,
        prev: p,
        diff: c - p,
        idx,
        spark: weeks.map(w => w.groups[g] ?? 0),
      };
    }).sort((a, b) => b.cur - a.cur);
  }, [series, periode]);

  const weekCount = series.weeks.filter(w => w.total > 0).length;

  return (
    <Card className="overflow-hidden">
      <CardHeader className="py-2 px-3 border-b flex-row items-center justify-between space-y-0 gap-2">
        <CardTitle className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
          <TrendingUp className="h-3.5 w-3.5 text-primary" /> Groei per {groupLabel}
        </CardTitle>
        <Select value={String(periode)} onValueChange={v => setPeriode(Number(v))}>
          <SelectTrigger className="w-28 h-6 text-[10px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            {[4, 8, 13].map(n => <SelectItem key={n} value={String(n)}>{n} weken</SelectItem>)}
          </SelectContent>
        </Select>
      </CardHeader>
      <CardContent className="p-0">
        {weekCount < periode * 2 && (
          <p className="px-3 py-1 text-[10px] text-muted-foreground">
            Slechts {weekCount} weken met data — vergelijking is mogelijk onvolledig.
          </p>
        )}
        <div className="overflow-x-auto">
          <table className="w-full text-[10px] font-sans border-collapse">
            <thead>
              <tr className="border-b bg-muted/50 h-[22px]">
                <th className="px-1 text-left font-bold">{groupLabel}</th>
                <th className="px-1 text-right font-semibold">Laatste {periode}w</th>
                <th className="px-1 text-right font-semibold">Vorige {periode}w</th>
                <th className="px-1 text-right font-semibold">Verschil</th>
                <th className="px-1 text-right font-semibold">Index</th>
                <th className="px-1 text-center font-semibold w-24">Verloop</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(r => {
                const up = r.idx >= 100;
                return (
                  <tr key={r.name} className="border-b">
                    <td className="px-1 py-0 h-[16px] font-medium truncate max-w-[120px]">{r.name}</td>
                    <td className="px-1 text-right tabular-nums">{formatStatValue(r.cur, unit)}</td>
                    <td className="px-1 text-right tabular-nums text-muted-foreground">{formatStatValue(r.prev, unit)}</td>
                    <td className={cn('px-1 text-right tabular-nums font-semibold', r.diff >= 0 ? 'text-accent' : 'text-destructive')}>
                      {r.diff >= 0 ? '+' : '-'}{formatStatValue(Math.abs(r.diff), unit)}
                    </td>
                    <td className={cn('px-1 text-right tabular-nums font-bold', r.idx === 0 ? 'text-muted-foreground' : up ? 'text-accent' : 'text-destructive')}>
                      {r.idx > 0 ? r.idx.toFixed(1) : '-'}
                    </td>
                    <td className="p-0">
                      <div className="h-[16px] w-24 mx-auto"><MiniSparkline data={r.spark} /></div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
