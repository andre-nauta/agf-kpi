import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { CalendarDays, X } from 'lucide-react';
import { OosRecord, oosStatusKort } from '@/lib/oos-storage';
import { OosIcon } from '@/components/oos-visuals';
import { ArticleMeta } from '@/lib/article-meta-types';
import { DAYS, DAY_LABELS, getWeeksInYear } from '@/lib/kpi-types';
import { getMonthGroups } from '@/lib/calendar-months';
import { getDateFromWeekAndDay } from '@/lib/weather-service';
import { datumToIsoWeek, oosHeatColor } from '@/lib/oos-overzicht';
import { cn } from '@/lib/utils';

const MONTHS = ['Jan', 'Feb', 'Mrt', 'Apr', 'Mei', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dec'];
const LABEL_W = 40;
const GAP = 1;

interface Props {
  year: number;
  years: number[];
  onYearChange: (year: number) => void;
  records: OosRecord[];
  meta: Record<string, ArticleMeta>;
}

function fmtDateNL(dateStr: string): string {
  const d = new Date(`${dateStr}T12:00:00`);
  return d.toLocaleDateString('nl-NL', { weekday: 'short', day: 'numeric', month: 'short' });
}

function fmtDayDetailDateNL(dateStr: string): string {
  const d = new Date(`${dateStr}T12:00:00`);
  return d.toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'short' });
}

function articleName(nr: string, meta: Record<string, ArticleMeta>): string {
  const m = meta[nr];
  const naam = m?.naamOverride || m?.omschrijving || nr;
  return m?.inhoud ? `${naam} (${m.inhoud})` : naam;
}

export function OosKalender({ year, years, onYearChange, records, meta }: Props) {
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const weeksInYear = useMemo(() => getWeeksInYear(year), [year]);
  const monthGroups = useMemo(() => getMonthGroups(year, weeksInYear), [year, weeksInYear]);

  const todayStr = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }, []);

  const { dayMap, maxPerDay } = useMemo(() => {
    const map = new Map<string, OosRecord[]>();
    for (const r of records) {
      const list = map.get(r.datum);
      if (list) list.push(r);
      else map.set(r.datum, [r]);
    }
    let max = 0;
    for (const list of map.values()) max = Math.max(max, list.length);
    return { dayMap: map, maxPerDay: max };
  }, [records]);

  const containerRef = useRef<HTMLDivElement>(null);
  const [cellSize, setCellSize] = useState(12);
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth;
      if (w <= 0) return;
      const size = Math.max(3, Math.floor((w - LABEL_W - (weeksInYear - 1) * GAP) / weeksInYear));
      setCellSize(size);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [weeksInYear]);

  const gridStyle: CSSProperties = {
    gridTemplateColumns: `${LABEL_W}px repeat(${weeksInYear}, minmax(0, 1fr))`,
    gridTemplateRows: `12px repeat(${DAYS.length}, ${cellSize}px)`,
    columnGap: `${GAP}px`,
    rowGap: `${GAP}px`,
  };

  const selectedRecords = selectedDate ? (dayMap.get(selectedDate) ?? []) : [];
  const selectedWeek = selectedDate ? datumToIsoWeek(selectedDate) : null;

  return (
    <Card>
      <CardHeader className="py-2 px-3 border-b flex-row items-center justify-between space-y-0 gap-2">
        <CardTitle className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
          <CalendarDays className="h-3.5 w-3.5 text-primary" /> OOS kalender
        </CardTitle>
        <Select value={String(year)} onValueChange={v => onYearChange(Number(v))}>
          <SelectTrigger className="w-24 h-7 text-xs"><SelectValue /></SelectTrigger>
          <SelectContent>
            {years.map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}
          </SelectContent>
        </Select>
      </CardHeader>
      <CardContent className="p-2 space-y-2">
        <div ref={containerRef} className="grid" style={gridStyle}>
          <div className="text-right pr-0.5 text-[9px] font-bold leading-none text-foreground self-center" style={{ gridColumn: 1, gridRow: 1 }}>
            {year}
          </div>
          {monthGroups.map(group => (
            <div
              key={`${group.month}-${group.startWeek}`}
              className="overflow-visible whitespace-nowrap text-left text-[8px] font-bold leading-none text-muted-foreground self-center"
              style={{ gridColumn: `${group.gridColumnStart} / ${group.gridColumnEnd}`, gridRow: 1 }}
            >
              {MONTHS[group.month]}
            </div>
          ))}
          {DAYS.map((day, rowIdx) => (
            <div key={day} className="contents">
              <div className="flex items-center justify-end pr-0.5 text-[9px] leading-none font-bold text-muted-foreground">
                {DAY_LABELS[day]}
              </div>
              {Array.from({ length: weeksInYear }, (_, colIdx) => {
                const week = colIdx + 1;
                const dateStr = getDateFromWeekAndDay(year, week, day);
                const dagRecords = dateStr ? (dayMap.get(dateStr) ?? []) : [];
                const count = dagRecords.length;
                const isFuture = !dateStr || dateStr > todayStr;
                const bg = isFuture
                  ? 'hsl(var(--muted-foreground) / 0.10)'
                  : count > 0
                    ? oosHeatColor(count, maxPerDay)
                    : 'hsl(var(--muted-foreground) / 0.18)';
                const title = dateStr
                  ? `${fmtDateNL(dateStr)} · ${count > 0 ? `${count} OOS` : 'geen OOS'}`
                  : '';
                return (
                  <button
                    type="button"
                    key={`${week}-${rowIdx}`}
                    aria-label={title}
                    className={cn(
                      'relative flex w-full items-center justify-center p-0',
                      dateStr === todayStr && 'border border-primary',
                      selectedDate === dateStr && 'ring-2 ring-primary ring-offset-1 z-10'
                    )}
                    style={{ backgroundColor: bg }}
                    title={title}
                    onClick={() => setSelectedDate(current => current === dateStr ? null : dateStr)}
                  >
                    {count > 0 && cellSize >= 14 && (
                      <span className="text-[8px] font-bold text-red-900/80">{count}</span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        {selectedDate ? (
          <div className="rounded-md border p-2">
            <div className="flex items-center justify-between gap-2 mb-1">
              <p className="text-[10px] font-semibold">
                {fmtDayDetailDateNL(selectedDate)}
                {selectedWeek && <span className="font-normal text-muted-foreground"> — week {selectedWeek.week} ({selectedWeek.year})</span>}
              </p>
              <Button variant="ghost" size="icon" className="h-5 w-5" onClick={() => setSelectedDate(null)} aria-label="Sluiten">
                <X className="h-3 w-3" />
              </Button>
            </div>
            {selectedRecords.length === 0 ? (
              <p className="text-[10px] text-muted-foreground">Geen OOS-registraties op deze dag.</p>
            ) : (
              <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-1">
                {selectedRecords
                  .slice()
                  .sort((a, b) => a.artikelNr.localeCompare(b.artikelNr))
                  .map(r => (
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
        ) : (
          <p className="text-[9px] text-muted-foreground px-1">
            Klik op een dag om te zien welke artikelen OOS waren. Rood = meer OOS-meldingen die dag.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
