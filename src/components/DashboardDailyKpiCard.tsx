"use client";

import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Euro, Users, ShoppingCart, TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { AVAILABLE_WEATHER_ICONS } from '@/lib/weather-wmo-storage';

interface DailyKpiData {
  omzet: number;
  klanten: number;
  besteding: number;
}

interface DashboardDailyKpiCardProps {
  dayLabel: string;
  current: DailyKpiData;
  previous: DailyKpiData;
  weather?: {
    maxTemp: number;
    icon: string;
    bgColor: string;
    textColor: string;
    description: string;
  } | null;
}

export const DashboardDailyKpiCard = ({
  dayLabel,
  current,
  previous,
  weather
}: DashboardDailyKpiCardProps) => {
  const formatEuro = (n: number) => `€${Math.round(n).toLocaleString('nl-NL')}`;
  const formatEuroDec = (n: number) => `€${n.toLocaleString('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const formatKlanten = (n: number) => Math.round(n).toLocaleString('nl-NL');

  const getDiffAndTrend = (curr: number, prev: number, isEuroDec = false) => {
    const diff = curr - prev;
    const isUp = diff > 0.01;
    const isDown = diff < -0.01;
    const TrendIcon = isUp ? TrendingUp : isDown ? TrendingDown : Minus;
    const trendColor = isUp ? "text-emerald-500" : isDown ? "text-red-500" : "text-slate-400";
    
    const formattedDiff = isEuroDec 
      ? `${diff >= 0 ? '+' : ''}€${diff.toLocaleString('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
      : `${diff >= 0 ? '+' : ''}${Math.round(diff).toLocaleString('nl-NL')}`;

    return { diff, formattedDiff, TrendIcon, trendColor };
  };

  const omzetTrend = getDiffAndTrend(current.omzet, previous.omzet);
  const klantenTrend = getDiffAndTrend(current.klanten, previous.klanten);
  const bestedingTrend = getDiffAndTrend(current.besteding, previous.besteding, true);

  const WeatherIcon = weather ? ((AVAILABLE_WEATHER_ICONS as any)[weather.icon] || AVAILABLE_WEATHER_ICONS.Cloud) : null;

  return (
    <Card className="overflow-hidden shadow-sm border border-slate-100 bg-white h-full flex flex-col justify-between">
      <CardContent className="p-3 space-y-2 flex-1 flex flex-col justify-between">
        {/* Header containing Day name and Weather info */}
        <div className="flex items-center justify-between pb-1.5 border-b border-slate-50">
          <span className="text-xs font-black tracking-wide text-foreground uppercase">{dayLabel}</span>
          
          {weather ? (
            <div 
              className="flex items-center gap-1.5 px-1.5 py-0.5 rounded text-[9px] font-bold shadow-sm select-none"
              style={{ backgroundColor: weather.bgColor, color: weather.textColor }}
              title={weather.description}
            >
              {WeatherIcon && <WeatherIcon className="h-3 w-3 shrink-0" />}
              <span>{Math.round(weather.maxTemp)}°C</span>
            </div>
          ) : (
            <span className="text-[9px] text-slate-300 font-bold select-none">—</span>
          )}
        </div>

        {/* Sales Day Metrics */}
        <div className="space-y-1.5 flex-1 flex flex-col justify-center">
          {/* Omzet Row */}
          <div className="flex items-center justify-between text-[11px]">
            <div className="flex items-center gap-1 text-muted-foreground">
              <Euro className="h-3 w-3 shrink-0 text-emerald-500" />
              <span>Omzet</span>
            </div>
            <div className="text-right">
              <span className="font-extrabold text-foreground font-mono">{formatEuro(current.omzet)}</span>
              <div className="flex items-center justify-end text-[9px] leading-tight">
                <span className={cn("font-semibold font-mono", omzetTrend.trendColor)}>
                  {omzetTrend.formattedDiff}
                </span>
              </div>
            </div>
          </div>

          {/* Klanten Row */}
          <div className="flex items-center justify-between text-[11px]">
            <div className="flex items-center gap-1 text-muted-foreground">
              <Users className="h-3 w-3 shrink-0 text-blue-500" />
              <span>Klanten</span>
            </div>
            <div className="text-right">
              <span className="font-extrabold text-foreground font-mono">{formatKlanten(current.klanten)}</span>
              <div className="flex items-center justify-end text-[9px] leading-tight">
                <span className={cn("font-semibold font-mono", klantenTrend.trendColor)}>
                  {klantenTrend.formattedDiff}
                </span>
              </div>
            </div>
          </div>

          {/* Besteding Row */}
          <div className="flex items-center justify-between text-[11px]">
            <div className="flex items-center gap-1 text-muted-foreground">
              <ShoppingCart className="h-3 w-3 shrink-0 text-amber-500" />
              <span>Besteding</span>
            </div>
            <div className="text-right">
              <span className="font-extrabold text-foreground font-mono">{formatEuroDec(current.besteding)}</span>
              <div className="flex items-center justify-end text-[9px] leading-tight">
                <span className={cn("font-semibold font-mono", bestedingTrend.trendColor)}>
                  {bestedingTrend.formattedDiff}
                </span>
              </div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};