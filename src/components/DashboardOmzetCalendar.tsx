import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { CalendarDays } from 'lucide-react';
import { getYearData } from '@/lib/kpi-storage';
import { DAYS, getWeeksInYear, getMonthForWeek } from '@/lib/kpi-types';
import { getDateFromWeekAndDay } from '@/lib/weather-service';

/** Zes rijen: maandag t/m zaterdag. Zondag is gesloten en valt weg. */
const ROW_LABELS = ['Ma', 'Di', 'Wo', 'Do', 'Vr', 'Za'];
const MONTHS = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
const LABEL_W = 12; // breedte van de daglabelkolom
const GAP = 1;      // tussenruimte tussen de blokjes

const fmtEuro = (v: number) =>
  '€ ' + v.toLocaleString('nl-NL', { minimumFractionDigits: 0, maximumFractionDigits: 0 });

/** ISO-datum (YYYY-MM-DD) plus n dagen. */
function addDays(dateStr: string, n: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** NL-notatie voor de cel-tooltip, bijv. "za 12 mrt". */
function fmtDateNL(dateStr: string): string {
  const d = new Date(`${dateStr}T12:00:00`);
  return d.toLocaleDateString('nl-NL', { weekday: 'short', day: 'numeric', month: 'short' });
}

/** Heatmap-kleur t.o.v. het gemiddelde van diezelfde weekdag, zelfde stijl als /omzet: rood onder, groen boven. */
function getHeatColor(value: number, s: { min: number; max: number; avg: number }): string {
  if (!s || value <= 0 || s.avg === 0) return '';
  if (value < s.avg) {
    const range = s.avg - s.min;
    const intensity = range > 0 ? (s.avg - value) / range : 0;
    const gb = Math.round(255 - 135 * intensity);
    return `rgb(255, ${gb}, ${gb})`;
  }
  if (value > s.avg) {
    const range = s.max - s.avg;
    const intensity = range > 0 ? (value - s.avg) / range : 0;
    const rb = Math.round(255 - 135 * intensity);
    return `rgb(${rb}, 255, ${rb})`;
  }
  return 'rgb(255, 255, 255)';
}

export default function DashboardOmzetCalendar({ year }: { year: number }) {
  const weeksInYear = useMemo(() => getWeeksInYear(year), [year]);
  const columns = weeksInYear;

  const todayStr = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }, []);

  const { weekMap, statsByDay, monthLabels } = useMemo(() => {
    // Omzet per dag per week uit de KPI-data
    const weekMap = new Map<number, Record<string, number>>();
    for (const wd of getYearData(year)) {
      const days: Record<string, number> = {};
      for (const d of DAYS) days[d] = wd.days[d]?.omzet ?? 0;
      weekMap.set(wd.week, days);
    }

    // Statistieken per weekdag (net als /omzet): elke dag vergelijkt met zijn eigen daggemiddelde
    const statsByDay: Record<string, { min: number; max: number; avg: number }> = {};
    for (const d of DAYS) {
      const values: number[] = [];
      for (const days of weekMap.values()) {
        const v = days[d];
        if (v > 0) values.push(v);
      }
      statsByDay[d] = values.length > 0
        ? {
            min: Math.min(...values),
            max: Math.max(...values),
            avg: values.reduce((s, v) => s + v, 0) / values.length,
          }
        : { min: 0, max: 0, avg: 0 };
    }

    // Maandlabel bij de eerste week van elke maand
    const monthLabels: (string | null)[] = [];
    let prevMonth = -1;
    for (let w = 1; w <= weeksInYear; w++) {
      const m = getMonthForWeek(year, w);
      monthLabels.push(m !== prevMonth ? MONTHS[m] : null);
      prevMonth = m;
    }
    return { weekMap, statsByDay, monthLabels };
  }, [year, weeksInYear]);

  // Celgrootte meten: de rijhoogte krijgt exact deze waarde, zodat de blokjes
  // vierkant zijn en er geen extra ruimte boven of onder ontstaat.
  const containerRef = useRef<HTMLDivElement>(null);
  const [cellSize, setCellSize] = useState(12);
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth;
      if (w <= 0) return;
      const size = Math.max(3, Math.floor((w - LABEL_W - (columns - 1) * GAP) / columns));
      setCellSize(size);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [columns]);

  const gridStyle: CSSProperties = {
    gridTemplateColumns: `${LABEL_W}px repeat(${columns}, minmax(0, 1fr))`,
    gridTemplateRows: `10px 8px repeat(${ROW_LABELS.length}, ${cellSize}px)`,
    columnGap: `${GAP}px`,
    rowGap: `${GAP}px`,
  };

  return (
    <Card className="border shadow-sm">
      <CardHeader className="py-2 px-3 bg-muted/5 border-b">
        <CardTitle className="text-xs font-bold flex items-center gap-1.5 uppercase tracking-wider">
          <CalendarDays className="h-3.5 w-3.5 text-primary" /> Omzet per dag — {year}
        </CardTitle>
      </CardHeader>
      <CardContent className="px-1.5 pb-2 pt-2">
        <div ref={containerRef} className="grid" style={gridStyle}>
          {/* Rij 1: maandlabels */}
          <div />
          {monthLabels.map((label, i) => (
            <div
              key={`m-${i}`}
              className="text-[8px] leading-none font-bold text-muted-foreground whitespace-nowrap overflow-visible self-center"
            >
              {label}
            </div>
          ))}

          {/* Rij 2: weeknummers elke 4 weken */}
          <div />
          {Array.from({ length: columns }, (_, i) => {
            const week = i + 1;
            const show = (week - 1) % 4 === 0 || week === columns;
            return (
              <div
                key={`w-${i}`}
                className="text-[6px] leading-none text-muted-foreground/80 text-center whitespace-nowrap overflow-visible self-center"
              >
                {show ? week : ''}
              </div>
            );
          })}

          {/* Dagrijen */}
          {ROW_LABELS.map((rowLabel, rowIdx) => {
            const dayKey = DAYS[rowIdx];
            return (
              <div key={rowLabel} className="contents">
                <div className="flex items-center justify-end pr-0.5 text-[7px] leading-none font-bold text-muted-foreground">
                  {rowLabel}
                </div>
                {Array.from({ length: columns }, (_, colIdx) => {
                  const week = colIdx + 1;
                  const monday = getDateFromWeekAndDay(year, week, 'maandag');
                  const dateStr = monday ? addDays(monday, rowIdx) : '';
                  const isToday = dateStr === todayStr;
                  const isFuture = dateStr > todayStr;
                  const omzet = dayKey ? (weekMap.get(week)?.[dayKey] ?? 0) : 0;
                  const hasOmzet = omzet > 0;

                  let bg = '';
                  if (isToday) {
                    bg = 'hsl(var(--primary))';
                  } else if (isFuture || !dateStr) {
                    bg = 'hsl(var(--muted) / 0.35)';
                  } else if (hasOmzet) {
                    bg = getHeatColor(omzet, dayKey ? statsByDay[dayKey] : { min: 0, max: 0, avg: 0 });
                  } else {
                    bg = 'hsl(var(--muted))';
                  }

                  const titleParts: string[] = [];
                  if (dateStr) titleParts.push(fmtDateNL(dateStr));
                  if (hasOmzet) titleParts.push(fmtEuro(omzet));
                  if (isToday) titleParts.push('vandaag');
                  else if (isFuture) titleParts.push('geen gegevens (toekomst)');
                  else if (!hasOmzet) titleParts.push('gesloten / geen omzet');

                  return (
                    <div
                      key={`${week}-${rowIdx}`}
                      className="w-full"
                      style={{ backgroundColor: bg }}
                      title={titleParts.join(' · ')}
                    />
                  );
                })}
              </div>
            );
          })}
        </div>

        {/* Legenda */}
        <div className="flex flex-wrap items-center gap-3 mt-2 px-0.5">
          <div className="flex items-center gap-1">
            <span className="text-[8px] text-muted-foreground font-semibold uppercase">Minder</span>
            <span className="h-2 w-2" style={{ backgroundColor: 'rgb(255, 120, 120)' }} />
            <span className="h-2 w-2" style={{ backgroundColor: 'rgb(255, 187, 187)' }} />
            <span className="h-2 w-2" style={{ backgroundColor: 'rgb(255, 255, 255)' }} />
            <span className="h-2 w-2" style={{ backgroundColor: 'rgb(187, 255, 187)' }} />
            <span className="h-2 w-2" style={{ backgroundColor: 'rgb(120, 255, 120)' }} />
            <span className="text-[8px] text-muted-foreground font-semibold uppercase">Meer</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="h-2 w-2" style={{ backgroundColor: 'hsl(var(--primary))' }} />
            <span className="text-[8px] text-muted-foreground font-semibold uppercase">Vandaag</span>
          </div>
          <span className="text-[8px] text-muted-foreground">
            Kleur per weekdag t.o.v. het eigen daggemiddelde: rood onder, groen boven
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
