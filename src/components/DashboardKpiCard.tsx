"use client";

import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { AreaChart, Area, ResponsiveContainer } from 'recharts';
import { TrendingUp, TrendingDown } from 'lucide-react';
import { cn } from '@/lib/utils';

interface KpiFooterItem {
  label: string;
  value: string;
  subValue?: string;
  subValueColor?: 'green' | 'red' | 'neutral';
}

interface DashboardKpiCardProps {
  title: string;
  icon: React.ElementType;
  value: string;
  percentage?: string;
  isPositive?: boolean;
  chartData: any[];
  chartColor: string;
  footerItems: KpiFooterItem[];
  variant?: 'green' | 'gray' | 'red' | 'orange';
}

const DashboardKpiCard = ({ 
  title, 
  icon: Icon, 
  value, 
  percentage, 
  isPositive, 
  chartData, 
  chartColor, 
  footerItems, 
  variant = 'gray' 
}: DashboardKpiCardProps) => {
  const TrendIcon = isPositive ? TrendingUp : TrendingDown;
  const trendColor = isPositive ? "text-emerald-500" : "text-red-500";
  
  const variantStyles = {
    green: "bg-emerald-50/40 border-emerald-100",
    gray: "bg-slate-50/50 border-slate-100",
    red: "bg-red-50/40 border-red-100",
    orange: "bg-orange-50/40 border-orange-100",
  };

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

        {/* Main Value */}
        <div className="flex items-baseline gap-2 mb-1">
          <h3 className="text-xl font-extrabold tracking-tight">{value}</h3>
          {percentage && (
            <span className={cn("text-[10px] font-bold", trendColor)}>
              {percentage}
            </span>
          )}
        </div>

        {/* Sparkline */}
        <div className="h-14 -mx-3 mb-2 mt-auto">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData}>
              <defs>
                <linearGradient id={`color-${title}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={chartColor} stopOpacity={0.2}/>
                  <stop offset="95%" stopColor={chartColor} stopOpacity={0}/>
                </linearGradient>
              </defs>
              <Area 
                type="monotone" 
                dataKey="value" 
                stroke={chartColor} 
                strokeWidth={1.5} 
                fillOpacity={1} 
                fill={`url(#color-${title})`} 
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Footer */}
        <div className="space-y-1 mt-1 pt-2 border-t border-muted/50">
          {footerItems.map((item, idx) => (
            <div key={idx} className="flex justify-between items-center text-[10px]">
              <span className="text-muted-foreground">{item.label}</span>
              <div className="flex items-center gap-2">
                <span className="font-bold tabular-nums">{item.value}</span>
                {item.subValue && (
                  <span className={cn(
                    "px-1.5 rounded-sm text-[9px] font-bold min-w-[32px] text-center",
                    item.subValueColor === 'green' ? "bg-emerald-100 text-emerald-700" : 
                    item.subValueColor === 'red' ? "bg-red-100 text-red-700" : "bg-muted text-muted-foreground"
                  )}>
                    {item.subValue}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
};

export default DashboardKpiCard;