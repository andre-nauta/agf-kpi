import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { CalendarDays, Euro, Thermometer, Users, Wallet, type LucideIcon } from 'lucide-react';
import { getYearData } from '@/lib/kpi-storage';
import { DAYS, calcBesteding, getWeeksInYear, getMonthForWeek } from '@/lib/kpi-types';
import { getDateFromWeekAndDay } from '@/lib/weather-service';
import { getWeatherForDate } from '@/lib/weather-storage';
import { getTemperatureColor } from '@/lib/weather-colors-storage';
import { getEventsForDay, getEventsForYear } from '@/lib/events-storage';
import { EVENT_ICONS } from '@/lib/events-types';
import { cn } from '@/lib/utils';

/** Zes rijen: maandag t/m zaterdag. Zondag is gesloten en valt weg. */
const ROW_LABELS = ['Ma', 'Di', 'Wo', 'Do', 'Vr', 'Za'];
const MONTHS = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
const MONTHS_FULL = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
const LABEL_W = 12; // breedte van de daglabelkolom
const GAP = 1;      // tussenruimte tussen de blokjes

type DataMode = 'temperatuur' | 'omzet' | 'klanten' | 'besteding';
type CalendarMode = DataMode | null;
type KpiMode = Exclude<DataMode, 'temperatuur'>;

const MODE_OPTIONS: { value: DataMode; label: string; shortLabel: string; icon: LucideIcon }[] = [
  { value: 'temperatuur', label: 'Temperatuur', shortLabel: 'Temp', icon: Thermometer },
  { value: 'omzet', label: 'Omzet', shortLabel: 'Omzet', icon: Euro },
  { value: 'klanten', label: 'Klanten', shortLabel: 'Klanten', icon: Users },
  { value: 'besteding', label: 'Besteding', shortLabel: 'Best.', icon: Wallet },
];

const fmtEuro = (v: number) =>
  '€ ' + v.toLocaleString('nl-NL', { minimumFractionDigits: 0, maximumFractionDigits: 0 });

function fmtKpiValue(mode: KpiMode, value: number): string {
  if (mode === 'klanten') return `${value.toLocaleString('nl-NL', { maximumFractionDigits: 0 })} klanten`;
  if (mode === 'besteding') {
    return `€ ${value.toLocaleString('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} per klant`;
  }
  return fmtEuro(value);
}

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

/**
 * Vloeiend kleurverloop rond het gemiddelde van diezelfde weekdag.
 * Klanten volgt /klanten; besteding gebruikt een versterkte rode schaal.
 */
function getHeatColor(value: number, avg: number, min: number, max: number, mode: KpiMode): string {
  if (!avg || value <= 0) return '';
  if (mode === 'klanten') {
    if (value === avg) return '';
    const range = value < avg ? avg - min : max - avg;
    const intensity = range > 0 ? Math.abs(value - avg) / range : 0;
    const fade = Math.round(255 - 135 * intensity);
    return value < avg ? `rgb(255, ${fade}, ${fade})` : `rgb(${fade}, 255, ${fade})`;
  }
  const dev = (value - avg) / avg;
  if (dev === 0) return 'rgb(255, 255, 255)';
  if (dev < 0) {
    if (mode === 'besteding') {
      const range = avg - min;
      const intensity = range > 0 ? Math.min(1, (avg - value) / range) : Math.min(1, -dev * 4);
      const gb = Math.round(255 - 180 * intensity);
      return `rgb(255, ${gb}, ${gb})`;
    }
    const intensity = Math.min(1, -dev * 4);
    const gb = Math.round(255 - 135 * intensity);
    return `rgb(255, ${gb}, ${gb})`;
  }
  const intensity = Math.min(1, dev * 4);
  const rb = Math.round(255 - 135 * intensity);
  return `rgb(${rb}, 255, ${rb})`;
}

export default function DashboardOmzetCalendar({ year }: { year: number }) {
  const [mode, setMode] = useState<CalendarMode>('temperatuur');
  const [showEvents, setShowEvents] = useState(true);
  const weeksInYear = useMemo(() => getWeeksInYear(year), [year]);
  const columns = weeksInYear;

  const todayStr = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }, []);

  const { weekMap, avgByDay, minByDay, maxByDay, monthLabels, monthGroups } = useMemo(() => {
    // KPI-waarde per dag per week uit de KPI-data
    const weekMap = new Map<number, Record<string, number>>();
    for (const wd of getYearData(year)) {
      const days: Record<string, number> = {};
      for (const d of DAYS) {
        const omzet = wd.days[d]?.omzet ?? 0;
        const klanten = wd.days[d]?.klanten ?? 0;
        if (!mode) days[d] = 0;
        else if (mode === 'klanten') days[d] = klanten;
        else if (mode === 'besteding') days[d] = calcBesteding(omzet, klanten);
        else days[d] = omzet;
      }
      weekMap.set(wd.week, days);
    }

    // Gemiddelde per weekdag voor de geselecteerde KPI
    const avgByDay: Record<string, number> = {};
    const minByDay: Record<string, number> = {};
    const maxByDay: Record<string, number> = {};
    for (const d of DAYS) {
      const values: number[] = [];
      for (const days of weekMap.values()) {
        const v = days[d];
        if (v > 0) values.push(v);
      }
      avgByDay[d] = values.length > 0 ? values.reduce((s, v) => s + v, 0) / values.length : 0;
      minByDay[d] = values.length > 0 ? Math.min(...values) : 0;
      maxByDay[d] = values.length > 0 ? Math.max(...values) : 0;
    }

    // Maandlabel bij de eerste week van elke maand
    const monthLabels: (string | null)[] = [];
    const monthGroups: { month: number; startWeek: number; endWeek: number }[] = [];
    let prevMonth = -1;
    for (let w = 1; w <= weeksInYear; w++) {
      const m = getMonthForWeek(year, w);
      if (m !== prevMonth) {
        monthLabels.push(MONTHS[m]);
        monthGroups.push({ month: m, startWeek: w, endWeek: w });
      } else {
        monthLabels.push(null);
        monthGroups[monthGroups.length - 1].endWeek = w;
      }
      prevMonth = m;
    }
    return { weekMap, avgByDay, minByDay, maxByDay, monthLabels, monthGroups };
  }, [year, weeksInYear, mode]);

  const yearEvents = useMemo(() => getEventsForYear(year, weeksInYear, DAYS), [year, weeksInYear]);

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
    gridTemplateRows: `var(--calendar-month-row-size, 10px) repeat(${ROW_LABELS.length}, ${cellSize}px) 8px`,
    columnGap: `${GAP}px`,
    rowGap: `${GAP}px`,
  };

  return (
    <Card className="border shadow-sm lg:grid lg:grid-cols-[168px_minmax(0,1fr)]">
      <CardHeader className="py-1.5 px-2 bg-muted/5 border-b flex flex-row flex-nowrap items-center justify-between gap-1 space-y-0 lg:flex-col lg:items-stretch lg:justify-start lg:gap-3 lg:rounded-l-xl lg:border-r lg:border-b-0 lg:p-3">
        <div className="hidden lg:mb-1 lg:block lg:text-[10px] lg:font-bold lg:uppercase lg:tracking-wider lg:text-muted-foreground">Kalender</div>
        <div className="grid min-w-0 flex-1 grid-cols-4 gap-0.5 lg:flex lg:flex-none lg:flex-col lg:gap-1.5" role="group" aria-label="Kalenderweergave">
          {MODE_OPTIONS.map(({ value, label, shortLabel, icon: Icon }) => (
            <Button
              key={value}
              type="button"
              size="sm"
              variant={mode === value ? 'default' : 'outline'}
              className={cn(
                'h-5 min-w-0 justify-center gap-0.5 px-1 text-[8px] sm:px-1.5 sm:text-[9px] lg:h-7 lg:w-full lg:justify-start lg:gap-2 lg:px-2 lg:text-[10px]',
                mode === value && 'lg:border-primary/30 lg:bg-primary/10 lg:text-primary'
              )}
              aria-pressed={mode === value}
              title={mode === value ? `${label} uitzetten` : `${label} tonen`}
              onClick={() => setMode(current => current === value ? null : value)}
            >
              <Icon className="!h-3.5 !w-3.5 shrink-0" />
              <span className="truncate sm:hidden">{shortLabel}</span>
              <span className="hidden truncate sm:inline">{label}</span>
            </Button>
          ))}
        </div>
        <div className="flex shrink-0 items-center gap-1 lg:mt-auto lg:w-full lg:justify-between lg:border-t lg:pt-3">
          <div className="flex items-center gap-1">
            <CalendarDays className="!h-3.5 !w-3.5 shrink-0 text-foreground" aria-hidden="true" />
            <label htmlFor="dashboard-events" className="text-[8px] font-medium leading-none sm:text-[9px] lg:text-[10px]">Events</label>
          </div>
          <Switch
            id="dashboard-events"
            checked={showEvents}
            onCheckedChange={setShowEvents}
            className="scale-75"
            aria-label="Events tonen"
          />
        </div>
      </CardHeader>
      <CardContent className="px-1.5 pb-2 pt-2 lg:min-w-0 lg:p-3">
        <div ref={containerRef} className="grid lg:[--calendar-month-row-size:0px]" style={gridStyle}>
          {/* Rij 1: maandlabels */}
          <div className="lg:hidden" />
          {monthLabels.map((label, i) => (
            <div
              key={`m-${i}`}
              className="text-[8px] leading-none font-bold text-muted-foreground whitespace-nowrap overflow-visible self-center lg:hidden"
            >
              {label}
            </div>
          ))}

          {/* Dagrijen */}
          {ROW_LABELS.map((rowLabel, rowIdx) => {
            const dayKey = DAYS[rowIdx];
            return (
              <div key={rowLabel} className="contents">
                <div className="flex items-center justify-end pr-0.5 text-[7px] lg:text-[9px] leading-none font-bold text-muted-foreground">
                  {rowLabel}
                </div>
                {Array.from({ length: columns }, (_, colIdx) => {
                  const week = colIdx + 1;
                  const monday = getDateFromWeekAndDay(year, week, 'maandag');
                  const dateStr = monday ? addDays(monday, rowIdx) : '';
                  const isToday = dateStr === todayStr;
                  const isFuture = dateStr > todayStr;
                  const value = dayKey ? (weekMap.get(week)?.[dayKey] ?? 0) : 0;
                  const hasValue = value > 0;
                  const weather = mode === 'temperatuur' && dateStr ? getWeatherForDate(dateStr) : undefined;
                  const temperature = weather && Number.isFinite(weather.maxTemp) ? weather.maxTemp : null;
                  const events = showEvents && dateStr ? getEventsForDay(dateStr) : [];
                  const primaryEvent = events[0];
                  const EventIcon = primaryEvent ? EVENT_ICONS[primaryEvent.icon] || EVENT_ICONS.Star : null;
                  const eventIconSize = Math.max(3, cellSize - 2);

                  let bg = '';
                  if (primaryEvent) {
                    bg = primaryEvent.bgColor;
                  } else if (!mode) {
                    bg = isFuture || !dateStr ? 'hsl(var(--muted-foreground) / 0.10)' : 'hsl(var(--muted-foreground) / 0.18)';
                  } else if (mode === 'temperatuur') {
                    if (temperature !== null) {
                      bg = getTemperatureColor(temperature);
                    } else if (isFuture || !dateStr) {
                      bg = 'hsl(var(--muted-foreground) / 0.10)';
                    } else {
                      bg = 'hsl(var(--muted-foreground) / 0.18)';
                    }
                  } else if (isFuture || !dateStr) {
                    bg = 'hsl(var(--muted-foreground) / 0.10)';
                  } else if (hasValue) {
                    bg = getHeatColor(
                      value,
                      dayKey ? avgByDay[dayKey] ?? 0 : 0,
                      dayKey ? minByDay[dayKey] ?? 0 : 0,
                      dayKey ? maxByDay[dayKey] ?? 0 : 0,
                      mode
                    );
                  } else {
                    bg = 'hsl(var(--muted-foreground) / 0.18)';
                  }

                  const titleParts: string[] = [];
                  if (dateStr) titleParts.push(fmtDateNL(dateStr));
                  if (mode) {
                    if (mode === 'temperatuur') {
                      if (temperature !== null) {
                        titleParts.push(`${temperature.toFixed(1).replace('.', ',')}°C${isFuture ? ' (verwachting)' : ''}`);
                      } else {
                        titleParts.push(isFuture ? 'geen temperatuur gegevens (toekomst)' : 'geen temperatuur gegevens');
                      }
                      if (isToday) titleParts.push('vandaag');
                    } else {
                      if (hasValue) titleParts.push(fmtKpiValue(mode, value));
                      if (isToday) titleParts.push('vandaag');
                      else if (isFuture) titleParts.push('geen gegevens (toekomst)');
                      else if (!hasValue) titleParts.push(mode === 'omzet' ? 'gesloten / geen omzet' : 'gesloten / geen gegevens');
                    }
                  } else if (isToday) {
                    titleParts.push('vandaag');
                  }
                  for (const event of events) {
                    titleParts.push(`${event.label}${event.note ? `: ${event.note}` : ''}`);
                  }

                  return (
                    <div
                      key={`${week}-${rowIdx}`}
                      className={cn('relative flex w-full items-center justify-center', isToday && 'border border-primary')}
                      style={{ backgroundColor: bg }}
                      title={titleParts.join(' · ')}
                    >
                      {primaryEvent && EventIcon && (
                        <>
                          <EventIcon
                            className="pointer-events-none shrink-0 lg:[--calendar-event-icon-size:8px]"
                            style={{
                              width: `var(--calendar-event-icon-size, ${eventIconSize}px)`,
                              height: `var(--calendar-event-icon-size, ${eventIconSize}px)`,
                              color: primaryEvent.textColor,
                            }}
                            strokeWidth={2.5}
                            aria-hidden="true"
                          />
                          {events.length > 1 && (
                            <span
                              className="pointer-events-none absolute right-0 top-0 font-bold leading-none"
                              style={{
                                color: primaryEvent.textColor,
                                fontSize: Math.max(4, Math.min(6, cellSize / 2))
                              }}
                            >
                              +{events.length - 1}
                            </span>
                          )}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}

          {/* Weeknummers onder de dagcellen */}
          <div />
          {Array.from({ length: columns }, (_, i) => {
            const week = i + 1;
            const show = (week - 1) % 4 === 0 || week === columns;
            return (
              <div
                key={`w-${i}`}
                className="text-[6px] lg:text-[8px] leading-none text-muted-foreground/80 text-center whitespace-nowrap overflow-visible self-center"
              >
                {show ? week : ''}
              </div>
            );
          })}
        </div>

        <div
          className="mt-4 hidden border-t pt-3 lg:grid"
          style={{
            gridTemplateColumns: `${LABEL_W}px repeat(${columns}, minmax(0, 1fr))`,
            columnGap: `${GAP}px`,
          }}
        >
          <div style={{ gridColumn: 1, gridRow: 1 }} />
          {monthGroups.map(group => (
            <div
              key={group.month}
              className="whitespace-nowrap text-center text-[11px] font-semibold text-muted-foreground"
              style={{ gridColumn: `${group.startWeek + 1} / ${group.endWeek + 2}`, gridRow: 1 }}
            >
              {MONTHS_FULL[group.month]}
            </div>
          ))}
        </div>

        {showEvents && yearEvents.length > 0 && (
          <section className="mt-4 hidden border-t pt-3 lg:block" aria-label={`Events in ${year}`}>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Events {year}</h3>
              <span className="text-[9px] text-muted-foreground">{yearEvents.length}</span>
            </div>
            <div className="grid grid-cols-4 gap-x-3 gap-y-2 xl:grid-cols-5">
              {yearEvents.map(({ event, date }) => {
                const Icon = EVENT_ICONS[event.icon] || EVENT_ICONS.Star;
                return (
                  <div key={`${event.id}-${date}`} className="flex min-w-0 items-center gap-2">
                    <span
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md"
                      style={{ backgroundColor: event.bgColor, color: event.textColor }}
                    >
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-[9px] leading-tight text-muted-foreground">{fmtDateNL(date)}</div>
                      <div
                        className="truncate text-[10px] font-medium leading-tight"
                        title={event.note ? `${event.label} · ${event.note}` : event.label}
                      >
                        {event.label}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </CardContent>
    </Card>
  );
}
