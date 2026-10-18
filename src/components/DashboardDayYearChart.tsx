"use client";

import { useMemo, useState } from 'react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DAYS, DAY_LABELS, Day, getWeeksInYear } from '@/lib/kpi-types';
import { getWeekData } from '@/lib/kpi-storage';
import { cn } from '@/lib/utils';

interface DashboardDayYearChartProps {
  year: number;
}

const formatEuro = (value: number) => `€ ${Math.round(value).toLocaleString('nl-NL')}`;
const formatCustomers = (value: number) => Math.round(value).toLocaleString('nl-NL');

export function DashboardDayYearChart({ year }: DashboardDayYearChartProps) {
  const [selectedDay, setSelectedDay] = useState<Day>('maandag');

  const data = useMemo(() => {
    const weeks = getWeeksInYear(year);

    return Array.from({ length: weeks }, (_, index) => {
      const week = index + 1;
      const dayData = getWeekData(year, week).days[selectedDay];
      const hasData = dayData.omzet > 0 || dayData.klanten > 0;

      return {
        week: `W${week}`,
        omzet: hasData && dayData.omzet > 0 ? dayData.omzet : null,
        klanten: hasData && dayData.klanten > 0 ? dayData.klanten : null,
      };
    });
  }, [selectedDay, year]);

  return (
    <Card>
      <CardHeader className="space-y-2 border-b px-3 py-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-xs font-bold">
            <BarChart3 className="h-3.5 w-3.5 text-primary" />
            Omzet & klanten per {selectedDay} — {year}
          </CardTitle>
          <div className="flex items-center gap-0.5 rounded-md bg-muted p-0.5" aria-label="Kies een weekdag">
            {DAYS.map((day) => (
              <Button
                key={day}
                type="button"
                variant="ghost"
                size="sm"
                className={cn(
                                  'h-7 min-w-8 px-2 text-[10px] font-bold',
                                  selectedDay === day
                                    ? 'bg-blue-600 text-white shadow-sm hover:bg-blue-700'
                                    : 'text-muted-foreground hover:bg-blue-50 hover:text-blue-600',
                                )}
                aria-pressed={selectedDay === day}
                onClick={() => setSelectedDay(day)}
              >
                {DAY_LABELS[day]}
              </Button>
            ))}
          </div>
        </div>
      </CardHeader>
      <CardContent className="h-72 px-1 pb-3 pt-5 sm:h-80 sm:px-3">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 4, right: 2, bottom: 0, left: 2 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
            <XAxis
              dataKey="week"
              fontSize={9}
              interval={3}
              tickLine={false}
              axisLine={false}
            />
            <YAxis
              yAxisId="omzet"
              fontSize={9}
              tickLine={false}
              axisLine={false}
              width={48}
              tickFormatter={(value: number) => `€${Math.round(value / 1000)}k`}
            />
            <YAxis
              yAxisId="klanten"
              orientation="right"
              fontSize={9}
              tickLine={false}
              axisLine={false}
              width={34}
              tickFormatter={(value: number) => formatCustomers(value)}
            />
            <Tooltip
              cursor={{ fill: 'hsl(var(--muted))' }}
              contentStyle={{
                fontSize: 11,
                borderRadius: 8,
                borderColor: 'hsl(var(--border))',
                backgroundColor: 'hsl(var(--popover))',
              }}
              formatter={(value: number, name: string) => [
                name === 'Omzet' ? formatEuro(value) : formatCustomers(value),
                name,
              ]}
            />
            <Legend wrapperStyle={{ fontSize: 10 }} iconSize={8} />
            <Bar
                          yAxisId="omzet"
                          dataKey="omzet"
                          name="Omzet"
                          fill="hsl(var(--muted))"
                          radius={[3, 3, 0, 0]}
                          maxBarSize={18}
                          isAnimationActive={false}
                        />
                        <Line
                          yAxisId="klanten"
                          type="linear"
                          dataKey="klanten"
                          name="Klanten"
                          stroke="hsl(var(--muted-foreground))"
                          strokeWidth={2}
                          dot={false}
                          activeDot={{ r: 3 }}
                          connectNulls={false}
                          isAnimationActive={false}
                        />
          </ComposedChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}