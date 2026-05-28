"use client";

import React from 'react';

interface SparklineData {
  omzet: number;
  derving: number;
}

interface CompositeSparklineProps {
  data: SparklineData[];
  width?: number;
  height?: number;
}

export const CompositeSparkline = ({ data, width = 90, height = 24 }: CompositeSparklineProps) => {
  if (!data || data.length === 0) {
    return <div style={{ width, height }} className="bg-muted/10 rounded" />;
  }

  const maxOmzet = Math.max(...data.map(d => d.omzet), 1);
  const maxDerving = Math.max(...data.map(d => d.derving), 1);

  const paddingX = 2;
  const paddingY = 2;
  const chartWidth = width - paddingX * 2;
  const chartHeight = height - paddingY * 2;

  const pointsCount = data.length;
  const stepX = pointsCount > 1 ? chartWidth / (pointsCount - 1) : chartWidth;
  const barWidth = Math.max(1.5, Math.min(6, (chartWidth / pointsCount) * 0.6));

  // Generate bar coordinates for Omzet
  const bars = data.map((d, i) => {
    const x = paddingX + i * (chartWidth / pointsCount) + (chartWidth / pointsCount - barWidth) / 2;
    const barHeight = (d.omzet / maxOmzet) * chartHeight;
    const y = paddingY + chartHeight - barHeight;
    return { x, y, width: barWidth, height: barHeight };
  });

  // Generate line path coordinates for Derving
  const linePoints = data.map((d, i) => {
    const x = paddingX + i * stepX;
    const y = paddingY + chartHeight - (d.derving / maxDerving) * chartHeight;
    return { x, y };
  });

  let linePath = "";
  if (linePoints.length > 0) {
    linePath = `M ${linePoints[0].x} ${linePoints[0].y} ` + 
               linePoints.slice(1).map(p => `L ${p.x} ${p.y}`).join(" ");
  }

  return (
    <svg width={width} height={height} className="overflow-visible select-none">
      {/* Omzet Bars (Blue) */}
      {bars.map((b, i) => (
        <rect
          key={i}
          x={b.x}
          y={b.y}
          width={b.width}
          height={Math.max(1, b.height)}
          fill="#3b82f6"
          opacity={0.65}
          rx={0.5}
        />
      ))}

      {/* Derving Trend Line (Red) */}
      {linePath && (
        <path
          d={linePath}
          fill="none"
          stroke="#ef4444"
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}

      {/* Derving Points */}
      {linePoints.map((p, i) => (
        <circle
          key={i}
          cx={p.x}
          cy={p.y}
          r={1.5}
          fill="#ef4444"
        />
      ))}
    </svg>
  );
};