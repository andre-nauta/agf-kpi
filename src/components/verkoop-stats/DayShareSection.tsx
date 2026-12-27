import { useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Tooltip, Legend } from 'recharts';
import { Percent, CalendarClock } from 'lucide-react';
import { SALE_DAYS, SALE_DAY_LABELS, SaleDay } from '@/lib/article-types';
import { GroupSeries, StatUnit, formatStatValue } from '@/lib/verkoop-stats';

interface Props {
  /** Serie met de actieve paginafilters */
  series: GroupSeries;
  /** Serie met alleen actie-artikelen */
  actieSeries: GroupSeries;
  /** Serie zonder actie-artikelen */
  regulierSeries: GroupSeries;
  unit: StatUnit;
  groupLabel: string;
}

type DayTotals = Record<SaleDay, number>;

function sumDays(series: GroupSeries, group?: string): DayTotals {
  const acc = SALE_DAYS.reduce((a, d) => { a[d] = 0; return a; }, {} as DayTotals);
  for (const w of series.weeks) {
    const src = group ? w.groupDays[group] : w.days;
    if (!src) continue;
    for (const d of SALE_DAYS) acc[d] += src[d] ?? 0;
  }
  return acc;
}

function toShares(t: DayTotals): { shares: DayTotals; total: number } {
  const total = SALE_DAYS.reduce((s, d) => s + t[d], 0);
  const shares = SALE_DAYS.reduce((a, d) => {
    a[d] = total > 0 ? (t[d] / total) * 100 : 0;
    return a;
  }, {} as DayTotals);
  return { shares, total };
}

/** Kleur van wit (laag aandeel) naar groen (hoog aandeel), relatief t.o.v. de rij. */
function shareColor(share: number, max: number): string {
  if (share <= 0 || max <= 0) return 'transparent';
  const ratio = Math.min(1, share / max);
  return `hsla(142, 70%, 45%, ${(ratio * 0.75).toFixed(2)})`;
}

export function DayShareSection({ series, actieSeries, regulierSeries, unit, groupLabel }: Props) {
  const [sortDay, setSortDay] = useState<SaleDay | null>(null);

  const rows = useMemo(() => {
    const list = series.groupNames.map(g => {
      const { shares, total } = toShares(sumDays(series, g));
      const max = Math.max(...SALE_DAYS.map(d => shares[d]));
      const peak = SALE_DAYS.find(d => shares[d] === max) ?? 'zaterdag';
      return { name: g, shares, total, max, peak: peak as SaleDay };
    }).filter(r => r.total > 0);
    if (sortDay) list.sort((a, b) => b.shares[sortDay] - a.shares[sortDay]);
    return list;
  }, [series, sortDay]);

  const totalRow = useMemo(() => toShares(sumDays(series)), [series]);

  const compareData = useMemo(() => {
    const alles = toShares(sumDays(series));
    const actie = toShares(sumDays(actieSeries));
    const regulier = toShares(sumDays(regulierSeries));
    return SALE_DAYS.map(d => ({
      name: SALE_DAY_LABELS[d],
      Alles: +alles.shares[d].toFixed(1),
      Actie: +actie.shares[d].toFixed(1),
      Regulier: +regulier.shares[d].toFixed(1),
    }));
  }, [series, actieSeries, regulierSeries]);

  if (rows.length === 0) return null;

  return (
    <div className="space-y-4">
      <Card className="border shadow-sm overflow-hidden">
        <CardHeader className="py-2 px-3 bg-muted/5 border-b">
          <CardTitle className="text-xs font-bold flex items-center gap-1.5 uppercase tracking-wider">
            <Percent className="h-3.5 w-3.5 text-primary" /> Dagverdeling per {groupLabel} (% van de week)
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-[10px] font-sans border-collapse">
              <thead>
                <tr className="border-b bg-muted/50 h-[24px]">
                  <th className="px-1 py-0 text-left font-bold min-w-[100px] border-r">{groupLabel}</th>
                  {SALE_DAYS.map(day => (
                    <th
                      key={day}
                      onClick={() => setSortDay(sortDay === day ? null : day)}
                      className={`px-1 py-0 text-center font-semibold cursor-pointer select-none w-[34px] ${sortDay === day ? 'text-primary underline' : ''}`}
                    >
                      {SALE_DAY_LABELS[day]}
                    </th>
                  ))}
                  <th className="px-1 py-0 text-center font-semibold w-[38px] border-l">Piek</th>
                  <th className="px-1 py-0 text-right font-semibold w-[52px] border-l">Totaal</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r.name} className="border-b">
                    <td className="px-1 py-0 border-r truncate max-w-[140px]">
                      <div className="h-[12px] leading-[12px] truncate">{r.name}</div>
                    </td>
                    {SALE_DAYS.map(day => (
                      <td key={day} className="p-0 text-center align-top">
                        <div
                          className="h-[12px] flex items-center justify-center leading-[12px] tabular-nums"
                          style={{ backgroundColor: shareColor(r.shares[day], r.max) }}
                        >
                          {r.shares[day] > 0 ? r.shares[day].toFixed(0) : '-'}
                        </div>
                      </td>
                    ))}
                    <td className="p-0 text-center align-top border-l">
                      <div className="h-[12px] flex items-center justify-center leading-[12px] font-bold">
                        {SALE_DAY_LABELS[r.peak]}
                      </div>
                    </td>
                    <td className="p-0 text-right align-top border-l">
                      <div className="h-[12px] flex items-center justify-end leading-[12px] pr-1 tabular-nums">
                        {formatStatValue(r.total, unit)}
                      </div>
                    </td>
                  </tr>
                ))}
                <tr className="border-b bg-muted/30 font-bold">
                  <td className="px-1 py-0 border-r">
                    <div className="h-[12px] leading-[12px]">Totaal</div>
                  </td>
                  {SALE_DAYS.map(day => (
                    <td key={day} className="p-0 text-center align-top">
                      <div className="h-[12px] flex items-center justify-center leading-[12px] tabular-nums">
                        {totalRow.shares[day].toFixed(0)}
                      </div>
                    </td>
                  ))}
                  <td className="border-l" />
                  <td className="p-0 text-right align-top border-l">
                    <div className="h-[12px] flex items-center justify-end leading-[12px] pr-1 tabular-nums">
                      {formatStatValue(totalRow.total, unit)}
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="px-2 py-1 text-[9px] text-muted-foreground border-t">
            Percentages per rij; klik op een dagkop om te sorteren op die dag.
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="py-2 px-3 border-b">
          <CardTitle className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
            <CalendarClock className="h-3.5 w-3.5 text-primary" /> Dagverdeling: acties vs. reguliere verkoop
          </CardTitle>
        </CardHeader>
        <CardContent className="p-2 h-60">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={compareData} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="hsl(var(--border))" strokeOpacity={0.7} strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="name" fontSize={9} tickLine={false} />
              <YAxis fontSize={9} tickLine={false} tickFormatter={(v: number) => `${v}%`} />
              <Tooltip
                contentStyle={{ fontSize: 10, padding: '4px 6px' }}
                formatter={(v: number, n: string) => [`${v.toFixed(1)}%`, n]}
              />
              <Legend wrapperStyle={{ fontSize: 9 }} iconSize={7} />
              <Bar dataKey="Alles" fill="hsl(var(--muted-foreground))" isAnimationActive={false} radius={[2, 2, 0, 0]} />
              <Bar dataKey="Regulier" fill="hsl(var(--primary))" isAnimationActive={false} radius={[2, 2, 0, 0]} />
              <Bar dataKey="Actie" fill="#f59e0b" isAnimationActive={false} radius={[2, 2, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
    </div>
  );
}
