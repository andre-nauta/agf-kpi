"use client";

import { useMemo } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  Cell,
} from 'recharts';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';

interface DayYearComparisonChartProps {
  day: string;
  currentData: Array<{ week: number; value: number }>;
  prevData: Array<{ week: number; value: number }>;
}

const formatEuro = (value: number) => {
  if (value === 0) return '-';
  if (value >= 1000) {
    const val = value / 1000;
    const str = val.toLocaleString('nl-NL', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    return `€ ${str}k`;
  }
  return `€ ${value.toLocaleString('nl-NL', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
};

export function DayYearComparisonChart({ day, currentData, prevData }: DayYearComparisonChartProps) {
  const chartData = useMemo(() => {
    const combinedWeeks = Array.from(new Set([...currentData.map(d => d.week), ...prevData.map(d => d.week)])).sort((a, b) => a - b);
    return combinedWeeks.map(week => {
      const current = currentData.find(d => d.week === week);
      const prev = prevData.find(d => d.week === week);
      const diff = current ? current.value - (prev?.value || 0) : 0;
      return {
        week: `W${week}`,
        diff,
        current: current?.value || 0,
        prev: prev?.value || 0,
      };
    });
  }, [currentData, prevData]);

  if (chartData.length === 0) {
    return (
      <Card className="h-48">
        <CardContent className="flex items-center justify-center h-full text-muted-foreground text-sm">
          Geen vergelijkbare data
        </CardContent>
      </Card>
    );
  }

  const minDiff = Math.min(...chartData.map(d => d.diff));
  const maxDiff = Math.max(...chartData.map(d => d.diff));
  const range = maxDiff - minDiff;
  const effectiveDomain = range > 0 ? [minDiff, maxDiff] : [0, 100];

  const formatTicks = (value: number) => {
    if (value >= 0) return `+${formatEuro(value)}`;
    return formatEuro(value);
  };

  return (
    <Card className="h-56">
      <CardContent className="p-3">
        <div className="text-xs font-medium mb-2 text-muted-foreground truncate" title={day}>Vergelijking {day}</div>
        <ResponsiveContainer width="100%" height={160}>
          <BarChart
            data={chartData}
            margin={{ top: 2, right: 4, bottom: 4, left: 0 }}
            layout="horizontal"
            barSize={24}
          >
            <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="hsl(var(--border))" />
                        <XAxis
                                      dataKey="week"
                                      fontSize={10}
                                      tickLine={true}
                                      axisLine={true}
                                      interval={0}
                                      height={20}
                                      ticks={[1, 5, 9, 13, 17, 21, 25, 29, 33, 37, 41, 45, 49, 53]}
                                    />
                                    <YAxis
                                      fontSize={10}
                                      tickLine={true}
                                      axisLine={true}
                                      width={40}
                                      tickFormatter={formatTicks}
                                      domain={[0, 'auto']}
                                      scale={range > 0 ? 'linear' : 'band'}
                                    />
            <Tooltip
                          cursor={{ fill: 'hsl(var(--muted))' }}
                          contentStyle={{ fontSize: 11, borderRadius: 8, borderColor: 'hsl(var(--border))', backgroundColor: 'hsl(var(--popover))' }}
                          formatter={(value: number, name: string) => {
                            if (name === 'Verschil') return [formatTicks(value), 'Verschil'];
                            if (name === 'Huidig') return [formatEuro(value), 'Huidig'];
                            if (name === 'Vorig jaar') return [formatEuro(value), 'Vorig jaar'];
                            return [value, name];
                          }}
                        />
                        <Bar
                          dataKey="diff"
                          name="Verschil"
                          radius={[0, 2, 2, 0]}
                          isAnimationActive={false}
                        >
                          {chartData.map((entry, index) => (
                            <Cell
                              key={`cell-${index}`}
                              fill={
                                entry.diff > 0
                                  ? 'hsl(var(--chart-revenue))'
                                  : entry.diff < 0
                                    ? 'hsl(var(--destructive))'
                                    : 'hsl(var(--muted-foreground))'
                              }
                            />
                          ))}
                        </Bar>
          </BarChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}