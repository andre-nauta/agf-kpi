"use client";

import React from 'react';

interface MiniSparklineProps {
  data: number[];
  width?: number;
  height?: number;
}

export const MiniSparkline = ({ data, width = 50, height = 14 }: MiniSparklineProps) => {
  if (!data || data.length === 0) {
    return <div style={{ width, height }} className="bg-muted/10 rounded" />;
  }

  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;

  const paddingX = 2;
  const paddingY = 2;
  const chartWidth = width - paddingX * 2;
  const chartHeight = height - paddingY * 2;

  const pointsCount = data.length;
  const stepX = pointsCount > 1 ? chartWidth / (pointsCount - 1) : chartWidth;

  const points = data.map((val, i) => {
    const x = paddingX + i * stepX;
    // Invert Y so higher value is at the top
    const y = paddingY + chartHeight - ((val - min) / range) * chartHeight;
    return { x, y };
  });

  const linePath = points.length > 0 
    ? `M ${points[0].x} ${points[0].y} ` + points.slice(1).map(p => `L ${p.x} ${p.y}`).join(" ")
    : "";

  const areaPath = points.length > 0
    ? `${linePath} L ${points[points.length - 1].x} ${height - paddingY} L ${points[0].x} ${height - paddingY} Z`
    : "";

  return (
    <svg width={width} height={height} className="overflow-visible select-none">
      <defs>
        <linearGradient id="miniSparkGradient" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#94a3b8" stopOpacity={0.2} />
          <stop offset="100%" stopColor="#94a3b8" stopOpacity={0} />
        </linearGradient>
      </defs>

      {/* Fill Area */}
      {areaPath && (
        <path d={areaPath} fill="url(#miniSparkGradient)" />
      )}

      {/* Main Line */}
      {linePath && (
        <path
          d={linePath}
          fill="none"
          stroke="#94a3b8"
          strokeWidth={1.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}

      {/* Dots */}
      {points.map((p, i) => (
        <circle
          key={i}
          cx={p.x}
          cy={p.y}
          r={1.2}
          fill="#94a3b8"
        />
      ))}
    </svg>
  );
};