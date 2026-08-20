import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Flame } from 'lucide-react';
import { GroupSeries, StatUnit, formatStatValue } from '@/lib/verkoop-stats';

interface Props {
  series: GroupSeries;
  unit: StatUnit;
  groupLabel: string;
}

/** Index 100 = jaargemiddelde van die groep. Rood = onder, groen = boven. */
function indexColor(idx: number): string {
  if (!Number.isFinite(idx) || idx <= 0) return '';
  const dev = Math.max(-50, Math.min(50, idx - 100)) / 50; // -1..1
  const i = Math.abs(dev);
  const fade = Math.round(255 - 135 * i);
  return dev < 0 ? `rgb(255, ${fade}, ${fade})` : `rgb(${fade}, 255, ${fade})`;
}

export function GroupSeasonHeatmap({ series, unit, groupLabel }: Props) {
  const weeks = series.weeks.filter(w => w.total > 0);
  const groups = series.groupNames;
  if (weeks.length === 0 || groups.length === 0) return null;

  return (
    <Card className="border shadow-sm overflow-hidden">
      <CardHeader className="py-2 px-3 bg-muted/5 border-b">
        <CardTitle className="text-xs font-bold flex items-center gap-1.5 uppercase tracking-wider">
          <Flame className="h-3.5 w-3.5 text-primary" /> Seizoenspatroon per {groupLabel} (index t.o.v. eigen jaargemiddelde)
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="text-[10px] font-sans border-collapse w-full">
            <thead>
              <tr className="border-b bg-muted/50 h-[22px]">
                <th className="px-1 text-left font-bold sticky left-0 bg-muted/50 min-w-[92px] border-r">{groupLabel}</th>
                {weeks.map(w => (
                  <th key={w.week} className="px-0 text-center font-semibold min-w-[20px]">{w.week}</th>
                ))}
                <th className="px-1 text-right font-semibold border-l min-w-[48px]">Totaal</th>
              </tr>
            </thead>
            <tbody>
              {groups.map(g => {
                const vals = weeks.map(w => w.groups[g] ?? 0);
                const nonZero = vals.filter(v => v > 0);
                const avg = nonZero.length > 0 ? nonZero.reduce((a, b) => a + b, 0) / nonZero.length : 0;
                const total = vals.reduce((a, b) => a + b, 0);
                return (
                  <tr key={g} className="border-b">
                    <td className="px-1 py-0 font-medium truncate max-w-[110px] sticky left-0 bg-background border-r">
                      <div className="h-[12px] leading-[12px]">{g}</div>
                    </td>
                    {vals.map((v, i) => {
                      const idx = avg > 0 && v > 0 ? (v / avg) * 100 : 0;
                      return (
                        <td key={i} className="p-0 text-center">
                          <div
                            className="h-[12px] leading-[12px] tabular-nums"
                            style={{ backgroundColor: indexColor(idx) }}
                            title={`W${weeks[i].week}: ${formatStatValue(v, unit)} (index ${idx.toFixed(1)})`}
                          >
                            {idx > 0 ? Math.round(idx) : ''}
                          </div>
                        </td>
                      );
                    })}
                    <td className="px-1 text-right font-bold tabular-nums border-l">
                      <div className="h-[12px] leading-[12px]">{formatStatValue(total, unit)}</div>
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
