"use client";

import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { AreaChart, Area, ResponsiveContainer, YAxis } from 'recharts';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { cn } from '@/lib/utils';

interface DashboardKpiCardProps {
  title: string;
  icon: React.ElementType;
  value: string;
  wowPercentage?: number; // Week-over-Week
  sparkData: { value: number }[];
  currentAvg: string;
  prevAvg: string;
  index: string;
  selectedWeek: number; // Dynamisch weeknummer voor het label
  variant?: 'green' | 'blue' | 'orange' | 'red' | 'gray';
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
  variant = 'gray' 
}: DashboardKpiCardProps) => {
  
  // Trend logic
  const isUp = wowPercentage > 0.01;
  const isDown = wowPercentage < -0.01;
  const isNeutral = !isUp && !isDown;

  const TrendIcon = isUp ? TrendingUp : isDown ? TrendingDown : Minus;
  const trendColor = isUp ? "text-emerald-500" : isDown ? "text-red-500" : "text-slate-400";
  
  const variantStyles = {
    green: "bg-emerald-50/30 border-emerald-100",
    blue: "bg-blue-50/30 border-blue-100",
    orange: "bg-orange-50/30 border-orange-100",
    red: "bg-red-50/30 border-red-100",
    gray: "bg-slate-50/50 border-slate-100",
  };

  // Sparkline color: uniform gray for all cards
  const strokeColor = "#94a3b8";
  // Unique ID for the gradient to prevent conflicts between cards
  const gradientId = `color-gray-${title.replace(/\s+/g, '-').toLowerCase()}`;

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

        {/* Value + WoW Change */}
        <div className="flex items-baseline gap-2 mb-1">
          <h3 className="text-xl font-extrabold tracking-tight">{value}</h3>
          <span className={cn("text-[10px] font-bold", trendColor)}>
            {wowPercentage >= 0 ? '+' : ''}{wowPercentage.toFixed(1)}%
          </span>
        </div>

        {/* Sparkline (Last 8 weeks) */}
        <div className="h-14 -mx-3 mb-2 mt-auto">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={sparkData}>
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={strokeColor} stopOpacity={0.2}/>
                  <stop offset="95%" stopColor="#ffffff" stopOpacity={0}/>
                </linearGradient>
              </defs>
              <YAxis hide domain={['dataMin', 'dataMax']} />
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

        {/* Separator line */}
        <div className="h-px bg-slate-200 w-full mb-2" />

        {/* Footer: Cumulative Averages + Index */}
        <div className="space-y-1">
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
              parseFloat(index.replace(',', '.')) >= 100 ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"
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