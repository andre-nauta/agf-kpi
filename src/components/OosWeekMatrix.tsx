import { useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table2 } from 'lucide-react';
import { OosRecord, oosStatusKort } from '@/lib/oos-storage';
import { OosIcon, OOS_STATUS_STYLES } from '@/components/oos-visuals';
import { ArticleMeta } from '@/lib/article-meta-types';
import { DAYS, DAY_LABELS } from '@/lib/kpi-types';
import { getDateFromWeekAndDay } from '@/lib/weather-service';
import { computeOosWeekMatrix } from '@/lib/oos-overzicht';
import { cn } from '@/lib/utils';

interface Props {
  weekKey: string;
  records: OosRecord[];
  meta: Record<string, ArticleMeta>;
}

export function OosWeekMatrix({ weekKey, records, meta }: Props) {
  const [year, week] = weekKey.split('-W').map(Number);

  const dates = useMemo(
    () => DAYS.map(day => getDateFromWeekAndDay(year, week, day)),
    [year, week],
  );

  const rows = useMemo(
    () => computeOosWeekMatrix(
      records.map(r => ({ artikelNr: r.artikelNr, datum: r.datum, status: r.status })),
      dates,
      meta,
    ),
    [records, dates, meta],
  );

  return (
    <Card>
      <CardHeader className="py-2 px-3 border-b">
        <CardTitle className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
          <Table2 className="h-3.5 w-3.5 text-primary" /> OOS matrix — week {week} ({year})
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0 overflow-auto max-h-[50vh]">
        <table className="w-full text-[10px] border-collapse">
          <thead>
            <tr className="bg-muted/50 border-b sticky top-0 z-10">
              <th className="bg-card px-2 py-2 text-left font-semibold">Artikel</th>
              {DAYS.map((day, i) => (
                <th key={day} className="bg-card px-1 py-2 text-center font-semibold border-l" title={dates[i] ?? ''}>
                  {DAY_LABELS[day]}
                </th>
              ))}
              <th className="bg-card px-1 py-2 text-right font-semibold border-l">Totaal</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr key={row.artikelNr} className="border-b hover:bg-muted/30">
                <td className="px-2 py-1 font-medium max-w-[220px] truncate" title={`${row.artikelNr} — ${row.omschrijving}`}>
                  {row.omschrijving}
                  {row.inhoud && <span className="text-muted-foreground"> ({row.inhoud})</span>}
                  <span className="ml-1 text-muted-foreground">{row.artikelNr}</span>
                </td>
                {row.dagen.map((status, i) => (
                  <td key={i} className="px-1 py-1 text-center border-l">
                    {status ? (
                      <span
                        className={cn('inline-flex items-center gap-1 rounded px-1 py-0.5', OOS_STATUS_STYLES[status]?.bg)}
                        title={oosStatusKort(status)}
                      >
                        <OosIcon status={status} className="size-3" />
                        <span className={cn('text-[9px] font-semibold', OOS_STATUS_STYLES[status]?.color)}>
                          {oosStatusKort(status)}
                        </span>
                      </span>
                    ) : (
                      <span className="text-muted-foreground">-</span>
                    )}
                  </td>
                ))}
                <td className="px-1 py-1 text-right border-l font-bold">{row.totaal}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={8} className="px-2 py-4 text-muted-foreground">Geen OOS-registraties in deze week.</td></tr>
            )}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}
