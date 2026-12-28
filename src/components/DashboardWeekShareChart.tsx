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
import { Percent, Users } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DAYS, DAY_LABELS, Day, getWeeksInYear } from '@/lib/kpi-types';
import { getWeekData } from '@/lib/kpi-storage';
import { cn } from '@/lib/utils';

type ShareMetric = 'omzet' | 'klanten';

interface DashboardWeekShareChartProps {
  year: number;
  /** Welke waarde verdeeld wordt over de dagen; standaard de omzet. */
  metric?: ShareMetric;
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

const AXIS_TITLES: Record<ShareMetric, string> = {
  omzet: 'Aandeel van de weekomzet per dag',
  klanten: 'Aandeel van de klanten per dag',
};

type ShareRow = { week: string } & Partial<Record<Day, number | null>>;

function ShareTooltip({ active, payload, label }: {
  active?: boolean;
  payload?: Array<{ dataKey: Day; value: number; color: string }>;
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;

  const ordered = [...payload]
    .filter((entry) => entry.value > 0)
    .sort((a, b) => DAYS.indexOf(a.dataKey) - DAYS.indexOf(b.dataKey));
  if (ordered.length === 0) return null;

  const total = ordered.reduce((sum, entry) => sum + entry.value, 0);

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
          <span className="font-semibold tabular-nums">
            {entry.value.toFixed(1).replace('.', ',')}%
          </span>
        </div>
      ))}
      <div className="mt-0.5 flex items-center justify-between gap-3 border-t pt-0.5 font-bold">
        <span>Totaal</span>
        <span className="tabular-nums">{total.toFixed(1).replace('.', ',')}%</span>
      </div>
    </div>
  );
}

export function DashboardWeekShareChart({ year, metric = 'omzet', className }: DashboardWeekShareChartProps) {
  const [hiddenDays, setHiddenDays] = useState<Day[]>([]);

  const data = useMemo<ShareRow[]>(() => {
    const weeks = getWeeksInYear(year);

    return Array.from({ length: weeks }, (_, index) => {
      const week = index + 1;
      const days = getWeekData(year, week).days;
      const total = DAYS.reduce((sum, day) => sum + Math.max(0, days[day][metric]), 0);

      const row: ShareRow = { week: `W${week}` };
      for (const day of DAYS) {
        const value = days[day][metric];
        row[day] = total > 0 && value > 0 ? (value / total) * 100 : null;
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

  const Icon = metric === 'omzet' ? Percent : Users;

  return (
    <Card className={className}>
      <CardHeader className="space-y-1 border-b px-3 py-2">
        <CardTitle className="flex items-center gap-2 text-xs font-bold">
          <Icon className="h-3.5 w-3.5 text-primary" />
          {AXIS_TITLES[metric]} — {year}
        </CardTitle>
      </CardHeader>
      <CardContent className="px-1 pb-2 pt-4 sm:px-3">
        <div className="h-64 sm:h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data}
              margin={{ top: 4, right: 4, bottom: 0, left: 2 }}
              stackOffset="expand"
            >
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
                width={34}
                domain={[0, 1]}
                tickFormatter={(value: number) => `${Math.round(value * 100)}%`}
              />
              <Tooltip
                cursor={{ fill: 'hsl(var(--muted))' }}
                content={<ShareTooltip />}
              />
              <Legend content={renderLegend} />
              {DAYS.map((day) => (
                <Bar
                  key={day}
                  dataKey={day}
                  name={DAY_LABELS[day]}
                  stackId={`share-${metric}`}
                  fill={DAY_COLORS[day]}
                  hide={hiddenDays.includes(day)}
                  maxBarSize={22}
                  isAnimationActive={false}
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
        <p className="px-1 text-[9px] text-muted-foreground">
          Elke kolom is 100% van die week; zo zie je welk aandeel elke dag bijdraagt.
        </p>
      </CardContent>
    </Card>
  );
}
