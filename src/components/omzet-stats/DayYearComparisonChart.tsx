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
  Legend,
  Cell,
} from 'recharts';
import { Card, CardContent } from '@/components/ui/card';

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
      const curVal = current?.value || 0;
      const prevVal = prev?.value || 0;

      // Bepaal de waarden voor de vergelijking
      // Als er huidige jaar data is, toon het verschil ten opzichte van vorig jaar
      // Als er alleen vorig jaar data is, toon de vorige waarde ten opzichte van 0
      // Als er geen van beide data is, toon null (geen balk)
      let diff: number | null;
      let displayValue: number;

      if (curVal > 0 && prevVal > 0) {
        // Beide hebben data: toon verschil
        diff = curVal - prevVal;
        displayValue = curVal;
      } else if (curVal > 0 && prevVal === 0) {
        // Huidig jaar heeft data, vorig jaar niet
        diff = curVal;
        displayValue = curVal;
      } else if (curVal === 0 && prevVal > 0) {
        // Huidig jaar nog geen data, vorig jaar wel: toon vorige waarde ten opzichte van 0
        // Gebruik negatieve waarde om "geen groei" aan te duiden, maar niet langdurig rood
        diff = -prevVal;
        displayValue = prevVal;
      } else {
        // Geen van beide heeft data
        diff = null;
        displayValue = 0;
      }

      return {
        week: `W${week}`,
        diff,
        current: curVal,
        prev: prevVal,
        displayValue, // Waarde die we weergeven
      };
    });
  }, [currentData, prevData]);

  // Filter out entries with null diff for domain calculation, but keep them in data
  const validData = chartData.filter(d => d.diff !== null);

  if (validData.length === 0) {
    return (
      <Card className="h-48">
        <CardContent className="flex items-center justify-center h-full text-muted-foreground text-sm">
          Geen vergelijkbare data
        </CardContent>
      </Card>
    );
  }

  const minDiff = Math.min(...validData.map(d => d.diff as number));
  const maxDiff = Math.max(...validData.map(d => d.diff as number));
  const range = maxDiff - minDiff;
  // Zorg ervoor dat de ondergrens altijd <= 0 is (voor de 0-lijn)
  const effectiveMin = Math.min(0, minDiff);
  const effectiveMax = Math.max(0, maxDiff);
  const effectiveDomain = [effectiveMin, effectiveMax];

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
              type="number"
              domain={[1, 53]}
              ticks={[1, 5, 9, 13, 17, 21, 25, 29, 33, 37, 41, 45, 49, 53]}
              fontSize={10}
              tickLine={true}
              axisLine={true}
              stroke="hsl(var(--muted-foreground))"
              height={20}
            />
            <YAxis
              fontSize={10}
              tickLine={true}
              axisLine={true}
              stroke="hsl(var(--muted-foreground))"
              width={40}
              tickFormatter={formatTicks}
              domain={effectiveDomain}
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
            <Legend wrapperStyle={{ fontSize: 9 }} iconSize={7} />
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
                    entry.diff !== null && entry.diff > 0
                      ? 'hsl(var(--chart-revenue))'
                      : entry.diff !== null && entry.diff < 0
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