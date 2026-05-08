"use client";

import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { AreaChart, Area, ResponsiveContainer, YAxis, ReferenceLine } from 'recharts';
import { TrendingUp, TrendingDown, Minus, Target } from 'lucide-react';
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
  
  // All backgrounds now white as requested
  const variantStyles = {
    green: "bg-white border-emerald-100",
    blue: "bg-white border-blue-100",
    orange: "bg-white border-orange-100",
    red: "bg-white border-red-100",
    gray: "bg-white border-slate-100",
  };

  const strokeColor = "#94a3b8";
  const gradientId = `color-gray-${title.replace(/\s+/g, '-').toLowerCase()}`;

  const indexVal = parseFloat(index.replace(',', '.'));
  const isIndexGood = inverseColors ? indexVal < 100 : indexVal >= 100;

  // Diff color logic
  const diffColorClass = isDiffPositive === undefined ? "" : 
    (inverseColors ? (isDiffPositive ? "text-red-500" : "text-emerald-500") : 
    (isDiffPositive ? "text-emerald-500" : "text-red-500"));

  return (
    <Card className={cn("overflow-hidden shadow-sm border h-full", variantStyles[variant])}>
      <CardContent className="p-3 flex flex-col h-full">
        {/* Header */}
        <div className="flex items-center justify-between mb-1">
          <div className="flex items-center gap-1.5 text-muted-foreground">
            <Icon className="h-3.5 w-3.5" />
            <p className="text-[10px] font-bold uppercase tracking-wider">{title}</p>
          </div>
          <TrendIcon className={cn("h-3.5 w-3.5", trendColor)} />
        </div>

        {/* Value + WoW Change - Font size reduced by 20% (approx text-lg/base) */}
        <div className="flex items-baseline gap-2 mb-1">
          <h3 className="text-[1.05rem] font-extrabold tracking-tight whitespace-nowrap overflow-hidden text-ellipsis">{value}</h3>
          <span className={cn("text-[10px] font-bold", trendColor)}>
            {wowPercentage >= 0 ? '+' : ''}{wowPercentage.toFixed(1)}%
          </span>
        </div>

        {/* Sparkline */}
        <div className="h-12 -mx-3 mb-2 mt-auto relative">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={sparkData}>
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={strokeColor} stopOpacity={0.2}/>
                  <stop offset="95%" stopColor="#ffffff" stopOpacity={0}/>
                </linearGradient>
              </defs>
              <YAxis hide domain={targetValue ? [0, 'dataMax + 0.5'] : ['dataMin', 'dataMax']} />
              {targetValue && (
                <ReferenceLine 
                  y={targetValue} 
                  stroke="#ef4444" 
                  strokeDasharray="2 2" 
                  strokeOpacity={0.5}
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
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Previous Week Stats */}
        {prevWeekVal && (
          <div className="flex flex-col gap-0.5 mb-2 px-1">
            <div className="flex justify-between items-center text-[9px]">
              <span className="text-muted-foreground">Vorige week</span>
              <span className="font-semibold">{prevWeekVal}</span>
            </div>
            <div className="flex justify-between items-center text-[9px]">
              <span className="text-muted-foreground">Verschil</span>
              <span className={cn("font-bold", diffColorClass)}>{diffVal}</span>
            </div>
          </div>
        )}

        <div className="h-px bg-slate-100 w-full mb-2" />

        {/* Footer */}
        <div className="space-y-1">
          {targetValue && (
            <div className="flex justify-between items-center text-[10px] mb-1">
              <span className="text-red-500 font-bold flex items-center gap-1">
                <Target className="h-2.5 w-2.5" /> Doel: {targetValue.toFixed(1)}%
              </span>
            </div>
          )}
          <div className="flex justify-between items-center text-[10px]">
            <span className="text-muted-foreground">Gem. dit jaar (t/m W{selectedWeek})</span>
            <span className="font-bold tabular-nums">{currentAvg}</span>
          </div>
          <div className="flex justify-between items-center text-[10px]">
            <span className="text-muted-foreground">Gem. vorig jaar</span>
            <span className="font-bold tabular-nums text-muted-foreground/70">{prevAvg}</span>
          </div>
          <div className="flex justify-between items-center text-[10px] pt-1">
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