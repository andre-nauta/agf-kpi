import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { CalendarDays, Euro, Thermometer, Users, Wallet, type LucideIcon } from 'lucide-react';
import { getYearData, getWeekData } from '@/lib/kpi-storage';
import { DAYS, calcBesteding, getWeeksInYear, type Day } from '@/lib/kpi-types';
import { getCalendarQuarterGroups, getMonthGroups } from '@/lib/calendar-months';
import { EVENT_QUARTER_LABELS, getEventQuarters } from '@/lib/calendar-event-quarters';
import { getDateFromWeekAndDay } from '@/lib/weather-service';
import { getWeatherForDate } from '@/lib/weather-storage';
import { getTemperatureColor } from '@/lib/weather-colors-storage';
import { getEventsForDay, getEventsForYear } from '@/lib/events-storage';
import { EVENT_ICONS, type EventItem } from '@/lib/events-types';
import { cn } from '@/lib/utils';

/** Zes rijen: maandag t/m zaterdag. Zondag is gesloten en valt weg. */
const ROW_LABELS = ['Maandag', 'Dinsdag', 'Woensdag', 'Donderdag', 'Vrijdag', 'Zaterdag'];
const ROW_SHORT_LABELS = ['Ma', 'Di', 'Wo', 'Do', 'Vr', 'Za'];
const MONTHS = ['Jan', 'Feb', 'Mrt', 'Apr', 'Mei', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dec'];
const LABEL_W = 12; // breedte van de daglabelkolom
const DESKTOP_LABEL_W = 56;
const GAP = 1;      // tussenruimte tussen de blokjes

type DataMode = 'temperatuur' | 'omzet' | 'klanten' | 'besteding';
type CalendarMode = DataMode | null;
type KpiMode = Exclude<DataMode, 'temperatuur'>;

interface SelectedDay {
  date: string;
  week: number;
  dayKey: Day;
  omzet: number;
  klanten: number;
  besteding: number;
  bg: string;
  temperature: number | null;
  events: EventItem[];
  mode: CalendarMode;
}

type MetricStats = Record<KpiMode, {
  avg: Record<string, number>;
  min: Record<string, number>;
  max: Record<string, number>;
}>;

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

function fmtDayDetailDateNL(dateStr: string): string {
  const d = new Date(`${dateStr}T12:00:00`);
  return d.toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'short' });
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

export default function DashboardOmzetCalendar({
  year,
  selectedWeek,
  onWeekChange,
}: {
  year: number;
  selectedWeek: number;
  onWeekChange: (week: number) => void;
}) {
  const [mode, setMode] = useState<CalendarMode>('temperatuur');
  const [showEvents, setShowEvents] = useState(true);
  const [selectedDay, setSelectedDay] = useState<SelectedDay | null>(null);
  const [hoveredDates, setHoveredDates] = useState<string[]>([]);
  const [isDesktop, setIsDesktop] = useState(false);
  const weeksInYear = useMemo(() => getWeeksInYear(year), [year]);
  const columns = weeksInYear;

  const todayStr = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }, []);

  const { weekMap, avgByDay, minByDay, maxByDay } = useMemo(() => {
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

    return { weekMap, avgByDay, minByDay, maxByDay };
  }, [year, weeksInYear, mode]);

  const metricStats = useMemo<MetricStats>(() => {
    const stats: MetricStats = {
      omzet: { avg: {}, min: {}, max: {} },
      klanten: { avg: {}, min: {}, max: {} },
      besteding: { avg: {}, min: {}, max: {} },
    };
    const yearData = getYearData(year);

    for (const day of DAYS) {
      const values: Record<KpiMode, number[]> = { omzet: [], klanten: [], besteding: [] };
      for (const weekData of yearData) {
        const dayData = weekData.days[day];
        const omzet = dayData?.omzet ?? 0;
        const klanten = dayData?.klanten ?? 0;
        const besteding = calcBesteding(omzet, klanten);
        if (omzet > 0) values.omzet.push(omzet);
        if (klanten > 0) values.klanten.push(klanten);
        if (besteding > 0) values.besteding.push(besteding);
      }

      for (const metric of ['omzet', 'klanten', 'besteding'] as const) {
        const metricValues = values[metric];
        stats[metric].avg[day] = metricValues.length > 0
          ? metricValues.reduce((sum, value) => sum + value, 0) / metricValues.length
          : 0;
        stats[metric].min[day] = metricValues.length > 0 ? Math.min(...metricValues) : 0;
        stats[metric].max[day] = metricValues.length > 0 ? Math.max(...metricValues) : 0;
      }
    }

    return stats;
  }, [year]);

  const monthGroups = useMemo(() => getMonthGroups(year, weeksInYear), [year, weeksInYear]);
  const calendarQuarterGroups = useMemo(() => getCalendarQuarterGroups(year, weeksInYear), [year, weeksInYear]);
  const yearEvents = useMemo(() => getEventsForYear(year, weeksInYear, DAYS), [year, weeksInYear]);
  const eventQuarters = useMemo(() => getEventQuarters(yearEvents), [yearEvents]);

  useEffect(() => {
    const media = window.matchMedia('(min-width: 1024px)');
    const update = () => setIsDesktop(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  const activeSelectedDay = selectedDay?.date.startsWith(`${year}-`) ? selectedDay : null;
  const getSelectedMetricColor = (metric: DataMode) => {
    if (!activeSelectedDay) return 'transparent';
    if (metric === 'temperatuur') {
      return activeSelectedDay.temperature !== null
        ? getTemperatureColor(activeSelectedDay.temperature)
        : 'hsl(var(--muted-foreground) / 0.18)';
    }
    const value = metric === 'omzet'
      ? activeSelectedDay.omzet
      : metric === 'klanten'
        ? activeSelectedDay.klanten
        : activeSelectedDay.besteding;
    const stats = metricStats[metric];
    const dayKey = activeSelectedDay.dayKey;
    const color = getHeatColor(
      value,
      stats.avg[dayKey] ?? 0,
      stats.min[dayKey] ?? 0,
      stats.max[dayKey] ?? 0,
      metric
    );
    if (color) return color;
    return value > 0 ? 'rgb(255, 255, 255)' : 'hsl(var(--muted-foreground) / 0.18)';
  };

  const selectedValues: { mode: DataMode; label: string; value: string; color: string }[] = activeSelectedDay ? [
    {
      mode: 'temperatuur',
      label: 'Temperatuur',
      value: activeSelectedDay.temperature !== null
        ? `${activeSelectedDay.temperature.toFixed(1).replace('.', ',')}°C`
        : '—',
      color: getSelectedMetricColor('temperatuur'),
    },
    { mode: 'omzet', label: 'Omzet', value: fmtEuro(activeSelectedDay.omzet), color: getSelectedMetricColor('omzet') },
    {
      mode: 'klanten',
      label: 'Klanten',
      value: Math.round(activeSelectedDay.klanten).toLocaleString('nl-NL'),
      color: getSelectedMetricColor('klanten'),
    },
    {
      mode: 'besteding',
      label: 'Besteding p.p.',
      value: `€ ${activeSelectedDay.besteding.toLocaleString('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      color: getSelectedMetricColor('besteding'),
    },
  ] : [];

  const labelWidth = isDesktop ? DESKTOP_LABEL_W : LABEL_W;
  const gap = isDesktop ? 2 : GAP;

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
      const size = Math.max(3, Math.floor((w - labelWidth - (columns - 1) * gap) / columns));
      setCellSize(size);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [columns, labelWidth, gap]);

  const gridStyle: CSSProperties = {
    gridTemplateColumns: `${labelWidth}px repeat(${columns}, minmax(0, 1fr))`,
    gridTemplateRows: `${isDesktop ? 12 : 10}px repeat(${ROW_LABELS.length}, ${cellSize}px) ${isDesktop ? 12 : 8}px`,
    columnGap: `${gap}px`,
    rowGap: `${gap}px`,
  };

  return (
    <Card className="border shadow-sm lg:grid lg:grid-cols-[168px_minmax(0,1fr)]">
      <CardHeader className="py-1.5 px-2 bg-muted/5 border-b flex flex-row flex-nowrap items-center justify-between gap-1 space-y-0 lg:flex-col lg:items-stretch lg:justify-start lg:gap-3 lg:rounded-l-xl lg:border-r lg:border-b-0 lg:p-3">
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
        <div className="flex shrink-0 items-center gap-1 lg:mt-2 lg:w-full lg:justify-between lg:border-t lg:pt-3">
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
        <div className="hidden lg:mt-2 lg:block lg:border-t lg:pt-3">
          <h3 className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Dagdetails</h3>
          {activeSelectedDay ? (
            <div className="mt-2 space-y-2">
              <div>
                <p className="text-[10px] font-semibold">{fmtDayDetailDateNL(activeSelectedDay.date)}</p>
                <p className="text-[9px] text-muted-foreground">Week {activeSelectedDay.week}</p>
              </div>
              {activeSelectedDay.events.length > 0 && (
                <div className="space-y-1.5">
                  {activeSelectedDay.events.map(event => {
                    const Icon = EVENT_ICONS[event.icon] || EVENT_ICONS.Star;
                    return (
                      <div key={event.id} className="flex items-start gap-1.5">
                        <span
                          className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded"
                          style={{ backgroundColor: event.bgColor, color: event.textColor }}
                        >
                          <Icon className="h-2.5 w-2.5" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[9px] font-medium" title={event.label}>{event.label}</p>
                          {event.note && (
                            <p className="truncate text-[8px] text-muted-foreground" title={event.note}>{event.note}</p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              <div className="border-t pt-2">
                <div className="space-y-1">
                  {selectedValues.map(item => (
                    <div key={item.mode} className="flex items-center justify-between gap-1 text-[9px]">
                      <span className="flex items-center gap-1 text-muted-foreground">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full border border-black/5"
                          style={{ backgroundColor: item.color }}
                          aria-hidden="true"
                        />
                        {item.label}
                      </span>
                      <span className="text-right font-semibold">{item.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <p className="mt-2 text-[9px] leading-relaxed text-muted-foreground">
              Selecteer een dag in de kalender om de waarde en events te zien.
            </p>
          )}
        </div>
      </CardHeader>
      <CardContent className="px-1.5 pb-2 pt-2 lg:min-w-0 lg:p-3">
        <div ref={containerRef} className="grid" style={gridStyle}>
          {/* Rij 1: maandlabels */}
          <div
            className="overflow-visible whitespace-nowrap pr-0.5 text-right text-[8px] font-bold leading-none text-foreground self-center lg:self-start lg:text-[10px]"
            style={{ gridColumn: 1, gridRow: 1 }}
          >
            <span className="hidden lg:inline">{year}</span>
          </div>
          {monthGroups.map(group => (
            <div
              key={`${group.month}-${group.startWeek}`}
              className="overflow-visible whitespace-nowrap text-left text-[8px] font-bold leading-none text-muted-foreground self-center lg:hidden"
              style={{ gridColumn: `${group.gridColumnStart} / ${group.gridColumnEnd}`, gridRow: 1 }}
            >
              {MONTHS[group.month]}
            </div>
          ))}
          {calendarQuarterGroups.map(group => (
            <div
              key={group.quarter}
              className="hidden overflow-visible whitespace-nowrap text-left text-[9px] font-bold uppercase leading-none tracking-wider text-muted-foreground self-start lg:block"
              style={{ gridColumn: `${group.gridColumnStart} / ${group.gridColumnEnd}`, gridRow: 1 }}
            >
              {EVENT_QUARTER_LABELS[group.quarter].toUpperCase()}
            </div>
          ))}

          {/* Dagrijen */}
          {ROW_LABELS.map((rowLabel, rowIdx) => {
            const dayKey = DAYS[rowIdx];
            return (
              <div key={rowLabel} className="contents">
                <div className="flex items-center justify-end pr-0.5 text-[7px] lg:text-[9px] leading-none font-bold text-muted-foreground">
                  <span className="lg:hidden">{ROW_SHORT_LABELS[rowIdx]}</span>
                  <span className="hidden lg:inline">{rowLabel}</span>
                </div>
                {Array.from({ length: columns }, (_, colIdx) => {
                  const week = colIdx + 1;
                  const monday = getDateFromWeekAndDay(year, week, 'maandag');
                  const dateStr = monday ? addDays(monday, rowIdx) : '';
                  const isToday = dateStr === todayStr;
                  const isFuture = dateStr > todayStr;
                  const value = dayKey ? (weekMap.get(week)?.[dayKey] ?? 0) : 0;
                  const hasValue = value > 0;
                  const weather = dateStr ? getWeatherForDate(dateStr) : undefined;
                  const temperature = weather && Number.isFinite(weather.maxTemp) ? weather.maxTemp : null;
                  const dayEvents = dateStr ? getEventsForDay(dateStr) : [];
                  const events = showEvents ? dayEvents : [];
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
                  const isHovered = hoveredDates.includes(dateStr);
                  const isSelectedWeek = week === selectedWeek;

                  return (
                    <button
                      type="button"
                      key={`${week}-${rowIdx}`}
                      disabled={!isDesktop}
                      aria-pressed={activeSelectedDay?.date === dateStr}
                      aria-label={titleParts.join(' · ')}
                      className={cn(
                        'relative flex w-full items-center justify-center p-0 disabled:cursor-default',
                        isSelectedWeek && !isHovered && 'outline outline-1 outline-offset-[-1px] outline-primary/40',
                        isToday && 'border border-primary',
                        activeSelectedDay?.date === dateStr && !isHovered && 'lg:ring-2 lg:ring-primary lg:ring-offset-1',
                        isHovered && 'lg:z-20 lg:ring-2 lg:ring-amber-400 lg:ring-offset-1'
                      )}
                      style={{ backgroundColor: bg }}
                      title={titleParts.join(' · ')}
                      onClick={() => {
                        const dayData = dayKey ? getWeekData(year, week).days[dayKey] : undefined;
                        const omzet = dayData?.omzet ?? 0;
                        const klanten = dayData?.klanten ?? 0;
                        setSelectedDay({
                          date: dateStr,
                          dayKey: dayKey ?? DAYS[0],
                          week,
                          omzet,
                          klanten,
                          besteding: calcBesteding(omzet, klanten),
                          bg,
                          temperature,
                          events: dayEvents,
                          mode,
                        });
                      }}
                    >
                      {primaryEvent && EventIcon && (
                        <>
                          <EventIcon
                            className="pointer-events-none shrink-0 lg:[--calendar-event-icon-size:10px] lg:drop-shadow-sm"
                            style={{
                              width: `var(--calendar-event-icon-size, ${eventIconSize}px)`,
                              height: `var(--calendar-event-icon-size, ${eventIconSize}px)`,
                              color: primaryEvent.textColor,
                            }}
                            strokeWidth={isDesktop ? 2 : 2.5}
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
                    </button>
                  );
                })}
              </div>
            );
          })}

          {/* Weeknummers onder de dagcellen */}
          <div />
          {Array.from({ length: columns }, (_, i) => {
            const week = i + 1;
            const isSelected = week === selectedWeek;
            const show = (week - 1) % 4 === 0 || week === columns || isSelected;
            return (
              <button
                type="button"
                key={`w-${i}`}
                aria-label={`Week ${week} selecteren`}
                aria-pressed={isSelected}
                title={`Dashboard week ${week} tonen`}
                className={cn(
                  'flex h-full w-full items-center justify-center self-center overflow-visible whitespace-nowrap rounded-sm p-0 text-[6px] font-bold leading-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 lg:self-end lg:text-[8px]',
                  isSelected
                    ? 'text-primary lg:bg-primary lg:text-primary-foreground lg:shadow-sm'
                    : 'text-muted-foreground/80 hover:bg-accent hover:text-accent-foreground',
                  !show && 'invisible lg:visible'
                )}
                onClick={() => {
                  onWeekChange(week);
                  setSelectedDay(null);
                }}
              >
                {week}
              </button>
            );
          })}
        </div>

        {yearEvents.length > 0 && (
          <section className="mt-4 hidden border-t pt-3 lg:block" aria-label={`Events in ${year}`}>
            <div className="grid grid-cols-4 gap-3">
              {eventQuarters.map(quarter => (
                <div key={quarter.label} className="min-w-0">
                  <h4 className="mb-2 border-b pb-1 text-[9px] font-bold uppercase tracking-wider text-muted-foreground">{quarter.label}</h4>
                  <div className="space-y-2">
                    {quarter.events.length === 0 ? (
                      <span className="text-[9px] text-muted-foreground/60">—</span>
                    ) : (
                      quarter.events.map(({ event, date, dates }) => {
                        const Icon = EVENT_ICONS[event.icon] || EVENT_ICONS.Star;
                        const dateLabel = dates.length > 1
                          ? `${fmtDateNL(dates[0])} – ${fmtDateNL(dates[dates.length - 1])}`
                          : fmtDateNL(date);
                        const occurrenceKey = `${event.id}-${date}`;
                        return (
                          <div
                            key={occurrenceKey}
                            tabIndex={0}
                            aria-label={`${event.label}, ${dateLabel}`}
                            className="flex min-w-0 cursor-default items-center gap-2 rounded-sm outline-none transition-colors focus-visible:bg-accent/60"
                            onMouseEnter={() => setHoveredDates(dates)}
                            onMouseLeave={() => setHoveredDates([])}
                            onFocus={() => setHoveredDates(dates)}
                            onBlur={() => setHoveredDates([])}
                          >
                            <span
                              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md"
                              style={{ backgroundColor: event.bgColor, color: event.textColor }}
                            >
                              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                            </span>
                            <div className="min-w-0">
                              <div className="text-[9px] leading-tight text-muted-foreground">{dateLabel}</div>
                              <div
                                className="truncate text-[10px] font-medium leading-tight"
                                title={event.note ? `${event.label} · ${event.note}` : event.label}
                              >
                                {event.label}
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </CardContent>
    </Card>
  );
}
