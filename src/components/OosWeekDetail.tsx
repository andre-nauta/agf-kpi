import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { CalendarDays } from 'lucide-react';
import { OosRecord, oosStatusKort } from '@/lib/oos-storage';
import { OosIcon } from '@/components/oos-visuals';
import { ArticleMeta } from '@/lib/article-meta-types';
import { DAYS, DAY_LABELS, type Day } from '@/lib/kpi-types';
import { getDateFromWeekAndDay } from '@/lib/weather-service';
import { compareOosRecords } from '@/lib/oos-overzicht';
import { cn } from '@/lib/utils';

interface Props {
  weekKey: string;
  onWeekKeyChange: (key: string) => void;
  options: { key: string; label: string }[];
  records: OosRecord[];
  meta: Record<string, ArticleMeta>;
}

function fmtDateNL(dateStr: string): string {
  const d = new Date(`${dateStr}T12:00:00`);
  return d.toLocaleDateString('nl-NL', { weekday: 'short', day: 'numeric', month: 'short' });
}

function articleName(nr: string, meta: Record<string, ArticleMeta>): string {
  const m = meta[nr];
  const naam = m?.naamOverride || m?.omschrijving || nr;
  return m?.inhoud ? `${naam} (${m.inhoud})` : naam;
}

export function OosWeekDetail({ weekKey, onWeekKeyChange, options, records, meta }: Props) {
  const [year, week] = weekKey.split('-W').map(Number);
  const days: { day: Day; date: string; records: OosRecord[] }[] = DAYS.map(day => {
    const date = getDateFromWeekAndDay(year, week, day);
    return {
      day,
      date,
      records: records
        .filter(r => r.datum === date)
        .sort(compareOosRecords),
    };
  });
  const totaalArtikelen = new Set(records.map(r => r.artikelNr)).size;

  return (
    <Card>
      <CardHeader className="py-2 px-3 border-b flex-row items-center justify-between space-y-0 gap-2">
        <CardTitle className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
          <CalendarDays className="h-3.5 w-3.5 text-primary" /> OOS per week — detail
        </CardTitle>
        <Select value={weekKey} onValueChange={onWeekKeyChange}>
          <SelectTrigger className="w-36 h-7 text-xs"><SelectValue placeholder="Kies week" /></SelectTrigger>
          <SelectContent>
            {options.map(o => <SelectItem key={o.key} value={o.key}>{o.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </CardHeader>
      <CardContent className="p-2 space-y-2">
        <p className="text-[10px] text-muted-foreground px-1">
          {records.length} OOS-dagen, {totaalArtikelen} artikelen in week {week} ({year})
        </p>
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2">
          {days.map(({ day, date, records: dagRecords }) => (
            <div key={day} className={cn('rounded-md border p-2 min-h-[64px]', dagRecords.length > 0 && 'border-red-200 bg-red-50/40 dark:border-red-900 dark:bg-red-950/20')}>
              <p className="text-[10px] font-bold mb-1 flex items-center gap-1 flex-wrap">
                {DAY_LABELS[day]} <span className="font-normal text-muted-foreground">{date ? fmtDateNL(date) : ''}</span>
                {dagRecords.length > 0 && (
                  <span className="ml-auto rounded bg-red-100 px-1 text-[9px] font-bold text-red-700 dark:bg-red-900/40 dark:text-red-300">
                    {dagRecords.length} OOS
                  </span>
                )}
              </p>
              {dagRecords.length === 0 ? (
                <p className="text-[9px] text-muted-foreground">Geen OOS</p>
              ) : (
                <ul className="space-y-1">
                  {dagRecords.map(r => (
                    <li key={r.key} className="flex items-center gap-1 text-[10px]">
                      <OosIcon status={r.status} label={oosStatusKort(r.status)} className="size-3 shrink-0" />
                      <span className="truncate font-medium" title={articleName(r.artikelNr, meta)}>
                        {articleName(r.artikelNr, meta)}
                      </span>
                      <span className="ml-auto shrink-0 text-[9px] text-muted-foreground">{oosStatusKort(r.status)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
