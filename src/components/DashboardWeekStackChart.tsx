"use client";

import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Customized,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { WeekBoundaryLines } from '@/components/WeekReferenceLines';
import { Layers, Users } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DAYS, DAY_LABELS, Day, getWeeksInYear } from '@/lib/kpi-types';
import { getWeekData } from '@/lib/kpi-storage';
import { cn } from '@/lib/utils';

type StackMetric = 'omzet' | 'klanten';

interface DashboardWeekStackChartProps {
  year: number;
  /** Welke waarde gestapeld wordt; standaard de weekomzet. */
  metric?: StackMetric;
  className?: string;
}

const DAY_COLORS: Record<Day, string> = {
  maandag: 'hsl(var(--chart-day-ma))',
  dinsdag: 'hsl(var(--chart-day-di))',
  woensdag: 'hsl(var(--chart-day-wo))',
  donderdag: 'hsl(var(--chart-day-do))',
  vrijdag: 'hsl(var(--chart-day-vr))',
  zaterdag: 'hsl(var(--chart-day-za))',
};

const formatEuro = (value: number) => `€ ${Math.round(value).toLocaleString('nl-NL')}`;
const formatKlanten = (value: number) => Math.round(value).toLocaleString('nl-NL');

const AXIS_TITLES: Record<StackMetric, string> = {
  omzet: 'Weekomzet per dag',
  klanten: 'Klanten per dag per week',
};

const formatAxisValue = (metric: StackMetric, value: number) =>
  metric === 'omzet'
    ? `€${Math.round(value / 1000)}k`
    : value >= 10000
      ? `${Math.round(value / 1000)}k`
      : `${Math.round(value)}`;

type StackRow = { week: string } & Partial<Record<Day, number | null>>;

function StackTooltip({ active, payload, label, metric = 'omzet' }: {
  active?: boolean;
  payload?: Array<{ dataKey: Day; value: number; color: string }>;
  label?: string;
  metric?: StackMetric;
}) {
  if (!active || !payload || payload.length === 0) return null;

  const format = metric === 'omzet' ? formatEuro : formatKlanten;
  const ordered = [...payload].sort(
    (a, b) => DAYS.indexOf(a.dataKey) - DAYS.indexOf(b.dataKey),
  );
  const total = ordered.reduce((sum, entry) => sum + (entry.value || 0), 0);

  return (
    <div
      className="rounded-lg border bg-popover px-2 py-1.5 shadow-md"
      style={{ borderColor: 'hsl(var(--border))', fontSize: 10 }}
    >
      <div className="mb-0.5 font-bold">{label}</div>
      {ordered.map((entry) => (
        <div key={entry.dataKey} className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1">
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: entry.color }}
            />
            {DAY_LABELS[entry.dataKey]}
          </span>
          <span className="font-semibold tabular-nums">{format(entry.value)}</span>
        </div>
      ))}
      <div className="mt-0.5 flex items-center justify-between gap-3 border-t pt-0.5 font-bold">
        <span>Totaal</span>
        <span className="tabular-nums">{format(total)}</span>
      </div>
    </div>
  );
}

export function DashboardWeekStackChart({ year, metric = 'omzet', className }: DashboardWeekStackChartProps) {
  const [hiddenDays, setHiddenDays] = useState<Day[]>([]);

  const data = useMemo<StackRow[]>(() => {
    const weeks = getWeeksInYear(year);

    return Array.from({ length: weeks }, (_, index) => {
      const week = index + 1;
      const days = getWeekData(year, week).days;
      const hasData = DAYS.some((day) => days[day][metric] > 0);

      const row: StackRow = { week: `W${week}` };
      for (const day of DAYS) {
        row[day] = hasData && days[day][metric] > 0 ? days[day][metric] : null;
      }
      return row;
    });
  }, [metric, year]);

  const toggleDay = (day: Day) => {
    setHiddenDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]));
  };

  const renderLegend = () => (
    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 pt-1">
      {DAYS.map((day) => {
        const off = hiddenDays.includes(day);
        return (
          <button
            key={day}
            type="button"
            onClick={() => toggleDay(day)}
            aria-pressed={!off}
            className={cn(
              'flex items-center gap-1 text-[9px] font-bold uppercase tracking-wide transition-opacity',
              off && 'opacity-35',
            )}
          >
            <span
              className="h-2 w-2 rounded-sm"
              style={{ backgroundColor: DAY_COLORS[day] }}
            />
            {DAY_LABELS[day]}
          </button>
        );
      })}
    </div>
  );

  const Icon = metric === 'omzet' ? Layers : Users;

  return (
    <Card className={className}>
      <CardHeader className="space-y-1 border-b px-3 py-2">
        <CardTitle className="flex items-center gap-2 text-xs font-bold">
          <Icon className="h-3.5 w-3.5 text-primary" />
          {AXIS_TITLES[metric]} — {year}
        </CardTitle>
      </CardHeader>
      <CardContent className="px-1 pb-2 pt-4 sm:px-3">
        <div className="h-72 sm:h-80">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: 2 }}>
              <CartesianGrid stroke="hsl(var(--border))" strokeOpacity={0.7} strokeDasharray="3 3" vertical={false} />
              <Customized component={WeekBoundaryLines} labelFormat="W" />
              <XAxis
                dataKey="week"
                fontSize={9}
                interval={3}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                fontSize={9}
                tickLine={false}
                axisLine={false}
                width={44}
                tickFormatter={(value: number) => formatAxisValue(metric, value)}
              />
              <Tooltip
                cursor={{ fill: 'hsl(var(--muted))' }}
                content={<StackTooltip metric={metric} />}
              />
              <Legend content={renderLegend} />
              {DAYS.map((day) => (
                <Bar
                  key={day}
                  dataKey={day}
                  name={DAY_LABELS[day]}
                  stackId={`week-${metric}`}
                  fill={DAY_COLORS[day]}
                  hide={hiddenDays.includes(day)}
                  maxBarSize={22}
                  isAnimationActive={false}
                  radius={day === 'zaterdag' ? [3, 3, 0, 0] : undefined}
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
        <p className="px-1 text-[9px] text-muted-foreground">
          Klik op een dag in de legenda om die dag uit de stapel te halen.
        </p>
      </CardContent>
    </Card>
  );
}
