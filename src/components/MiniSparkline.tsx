"use client";

import React from 'react';
import { ResponsiveContainer, AreaChart, Area, YAxis } from 'recharts';

interface MiniSparklineProps {
  data: number[];
  color?: string;
}

export const MiniSparkline = ({ data, color = "#94a3b8" }: MiniSparklineProps) => {
  if (!data || data.length === 0) {
    return <div className="w-full h-full bg-muted/10 rounded" />;
  }

  const chartData = data.map((value) => ({ value }));
  const rawId = React.useId();
  const gradientId = `msg-${rawId.replace(/:/g, '')}`;
  const min = Math.min(...data);
  const max = Math.max(...data);

  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={chartData} margin={{ top: 2, right: 2, bottom: 2, left: 2 }}>
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.25} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <YAxis
          hide
          domain={() => {
            const padding = (max - min) * 0.15 || 0.1;
            return [min - padding, max + padding];
          }}
        />
        <Area
          type="linear"
          dataKey="value"
          stroke={color}
          strokeWidth={1.5}
          fillOpacity={1}
          fill={`url(#${gradientId})`}
          isAnimationActive={false}
          dot={{ r: 2, fill: color, strokeWidth: 0 }}
          activeDot={false}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
};