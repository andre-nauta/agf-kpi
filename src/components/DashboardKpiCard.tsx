"use client";

import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { AreaChart, Area, ResponsiveContainer, YAxis, ReferenceLine } from 'recharts';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { cn } from '@/lib/utils';

interface DashboardKpiCardProps {
  title: string;
  icon: React.ElementType;
  value: string;
  wowPercentage?: number;
  sparkData: { value: number }[];
  currentAvg: string;
  prevAvg: string;
  index: string;
  selectedWeek: number;
  variant?: 'green' | 'blue' | 'orange' | 'red' | 'gray';
  inverseColors?: boolean;
  targetValue?: number;
  prevWeekVal?: string;
  diffVal?: string;
  isDiffPositive?: boolean;
}

const DashboardKpiCard = ({ 
  title, 
  icon: Icon, 
  value, 
  wowPercentage = 0, 
  sparkData, 
  currentAvg,
  prevAvg,
  index,
  selectedWeek,
  variant = 'gray',
  inverseColors = false,
  targetValue,
  prevWeekVal,
  diffVal,
  isDiffPositive
}: DashboardKpiCardProps) => {
  
  // Trend logic
  const isUp = wowPercentage > 0.01;
  const isDown = wowPercentage < -0.01;
  
  let trendColor = "text-slate-400";
  if (isUp) trendColor = inverseColors ? "text-red-500" : "text-emerald-500";
  if (isDown) trendColor = inverseColors ? "text-emerald-500" : "text-red-500";

  const TrendIcon = isUp ? TrendingUp : isDown ? TrendingDown : Minus;
  
  const variantStyles = {
    green: "bg-white border-slate-200",
    blue: "bg-white border-slate-200",
    orange: "bg-white border-slate-200",
    red: "bg-white border-slate-200",
    gray: "bg-white border-slate-200",
  };

  const strokeColor = "#94a3b8";
  const gradientId = `color-gray-${title.replace(/\s+/g, '-').toLowerCase()}`;

  const indexVal = parseFloat(index.replace(',', '.'));
  const isIndexGood = inverseColors ? indexVal < 100 : indexVal >= 100;

  const diffColorClass = isDiffPositive === undefined ? "" : 
    (inverseColors ? (isDiffPositive ? "text-red-500" : "text-emerald-500") : 
    (isDiffPositive ? "text-emerald-500" : "text-red-500"));

  // Target performance logic
  const parsedMainValue = parseFloat(value.replace('%', '').replace(',', '.'));
  const parsedAvgValue = parseFloat(currentAvg.replace('%', '').replace(',', '.'));
  
  const isMainMeetingTarget = targetValue !== undefined ? parsedMainValue <= targetValue : true;
  const isAvgMeetingTarget = targetValue !== undefined ? parsedAvgValue <= targetValue : true;

  const mainValueColorClass = targetValue !== undefined 
    ? (isMainMeetingTarget ? "text-emerald-600" : "text-red-600") 
    : "text-foreground";

  const avgValueColorClass = targetValue !== undefined
    ? (isAvgMeetingTarget ? "text-emerald-600 font-bold" : "text-red-600 font-bold")
    : "font-semibold";

  const targetBadgeClass = targetValue !== undefined
    ? (isAvgMeetingTarget ? "bg-emerald-100 text-emerald-700 border-emerald-200" : "bg-red-100 text-red-700 border-red-200")
    : "";

  return (
    <Card className={cn("overflow-hidden shadow-sm border h-full", variantStyles[variant])}>
      <CardContent className="px-2 py-3 flex flex-col h-full">
        {/* Header */}
                <div className="flex items-start justify-between mb-1">
                                  <div className="flex items-center gap-1.5 text-muted-foreground overflow-hidden">
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <p className="text-[10px] font-bold uppercase tracking-wider truncate">{title}</p>
                  </div>
                  <div className="flex flex-col items-end">
                    <TrendIcon className={cn("h-3.5 w-3.5", trendColor)} />
                    <span className={cn("text-[10px] font-bold", trendColor)}>
                      {wowPercentage >= 0 ? '+' : ''}{wowPercentage.toFixed(1)}%
                    </span>
                  </div>
                </div>
        
                {/* Value */}
                <div className="mb-1">
                  <h3 className={cn("text-[1.05rem] font-extrabold tracking-tight whitespace-nowrap overflow-hidden text-ellipsis", mainValueColorClass)}>
                    {value}
                  </h3>
                </div>

        {/* Sparkline with dots and straight lines */}
        <div className="h-12 -mx-3 mb-2 mt-auto relative">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={sparkData}>
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={strokeColor} stopOpacity={0.3}/>
                  <stop offset="95%" stopColor="#ebedf0" stopOpacity={0.15}/>
                </linearGradient>
              </defs>
              <YAxis 
                hide 
                domain={([dataMin, dataMax]) => {
                  // Voorkom NaN fouten als data leeg is of ongeldig
                  const minVal = isFinite(dataMin) ? dataMin : 0;
                  const maxVal = isFinite(dataMax) ? dataMax : 10;
                  
                  if (targetValue !== undefined) {
                    const finalMin = Math.min(minVal, targetValue);
                    const finalMax = Math.max(maxVal, targetValue);
                    const padding = (finalMax - finalMin) * 0.2 || 0.1;
                    return [finalMin - padding, finalMax + padding];
                  }
                  const padding = (maxVal - minVal) * 0.1 || 0.1;
                  return [minVal - padding, maxVal + padding];
                }} 
              />
              {targetValue !== undefined && (
                <ReferenceLine 
                  y={targetValue} 
                  stroke="#ef4444" 
                  strokeDasharray="3 3" 
                  strokeOpacity={0.8}
                  strokeWidth={1}
                />
              )}
              <Area 
                type="linear" 
                dataKey="value" 
                stroke={strokeColor} 
                strokeWidth={1.5} 
                fillOpacity={1} 
                fill={`url(#${gradientId})`} 
                isAnimationActive={false}
                dot={{ r: 2, fill: strokeColor, strokeWidth: 0 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Comparison Stats */}
                <div className="flex flex-col gap-0.5">
          {prevWeekVal && (
            <>
              <div className="flex justify-between items-center text-[9px]">
                <span className="text-muted-foreground">Vorige week</span>
                <span className="font-semibold">{prevWeekVal}</span>
              </div>
              <div className="flex justify-between items-center text-[9px]">
                <span className="text-muted-foreground">Verschil</span>
                <span className={cn("font-bold", diffColorClass)}>{diffVal}</span>
              </div>
            </>
          )}
          <div className="flex justify-between items-center text-[9px]">
            <span className="text-muted-foreground">Gem. dit jaar</span>
            <div className="flex items-center gap-1.5">
              {targetValue !== undefined && (
                <span className={cn("text-[7px] font-extrabold px-1 rounded-sm border", targetBadgeClass)}>
                  NORM: {targetValue.toFixed(1)}%
                </span>
              )}
              <span className={cn("tabular-nums", avgValueColorClass)}>{currentAvg}</span>
            </div>
          </div>
          <div className="flex justify-between items-center text-[9px]">
            <span className="text-muted-foreground">Gem. vorig jaar</span>
            <span className="font-semibold tabular-nums text-muted-foreground/70">{prevAvg}</span>
          </div>
        </div>

        <div className="h-px bg-slate-100 w-full mb-2" />

        {/* Footer Index */}
        <div className="space-y-1">
          <div className="flex justify-between items-center text-[10px] pt-0.5">
            <span className="font-bold">Index</span>
            <span className={cn(
              "px-1.5 py-0.5 rounded-sm text-[9px] font-bold min-w-[32px] text-center",
              isIndexGood ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"
            )}>
              {index}
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default DashboardKpiCard;