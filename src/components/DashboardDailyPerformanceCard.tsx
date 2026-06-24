"use client";

import React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Euro, Users, ShoppingCart, TrendingUp, CalendarDays, CloudSun } from 'lucide-react';
import { cn } from '@/lib/utils';
import { AVAILABLE_WEATHER_ICONS } from '@/lib/weather-wmo-storage';
import { CompositeSparkline } from './CompositeSparkline';

interface DailyMetrics {
  omzet: number;
  klanten: number;
  besteding: number;
}

interface DayRowData {
  day: string;
  dayLabel: string;
  dateLabel: string;
  current: DailyMetrics;
  previous: DailyMetrics;
  sparkData: { omzet: number; derving: number }[];
  weather?: {
    maxTemp: number;
    icon: string;
    bgColor: string;
    textColor: string;
    description: string;
  } | null;
}

interface DashboardDailyPerformanceCardProps {
  daysData: DayRowData[];
}

export const DashboardDailyPerformanceCard = ({ daysData }: DashboardDailyPerformanceCardProps) => {
  const formatEuro = (n: number) => `€${Math.round(n).toLocaleString('nl-NL')}`;
  const formatEuroDec = (n: number) => `€${n.toLocaleString('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const formatKlanten = (n: number) => Math.round(n).toLocaleString('nl-NL');

  const getTrendColor = (curr: number, prev: number) => {
    const diff = curr - prev;
    if (diff > 0.01) return "text-emerald-600 font-bold";
    if (diff < -0.01) return "text-rose-600 font-bold";
    return "text-slate-400";
  };

  const getDiffLabel = (curr: number, prev: number, isEuro = false, isEuroDec = false) => {
    const diff = curr - prev;
    const absDiff = Math.abs(diff);
    const prefix = diff >= 0 ? '+' : '−';
    
    if (isEuroDec) {
      return `${prefix}€${absDiff.toLocaleString('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
    if (isEuro) {
      return `${prefix}€${Math.round(absDiff).toLocaleString('nl-NL')}`;
    }
    return `${prefix}${Math.round(absDiff).toLocaleString('nl-NL')}`;
  };

  return (
    <Card className="border border-slate-100 shadow-sm bg-white overflow-hidden">
      <CardHeader className="py-2.5 px-4 bg-slate-50/50 border-b flex flex-row items-center justify-between">
        <div className="space-y-0.5">
          <CardTitle className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
            <CalendarDays className="h-4 w-4 text-primary shrink-0" />
            Dagelijkse Resultaten & Weer
          </CardTitle>
          <CardDescription className="text-[10px] text-muted-foreground hidden sm:block">
            Prestaties per dag vergeleken met dezelfde dag van de voorgaande week
          </CardDescription>
        </div>
        
        {/* Simple legend of column icons for mobile readability */}
        <div className="flex items-center gap-3 text-[10px] text-muted-foreground font-semibold">
          <span className="flex items-center gap-1"><Euro className="h-3 w-3 text-emerald-500" /> Omzet</span>
          <span className="flex items-center gap-1"><Users className="h-3 w-3 text-blue-500" /> Klanten</span>
          <span className="flex items-center gap-1"><ShoppingCart className="h-3 w-3 text-amber-500" /> Besteding</span>
        </div>
      </CardHeader>
      
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse min-w-[700px]">
            <thead>
              <tr className="bg-slate-50/30 border-b border-slate-100 text-[10px] uppercase font-bold text-muted-foreground tracking-wider h-8">
                <th className="px-4 py-1">Dag & Datum</th>
                <th className="px-3 py-1 text-center w-24">Weer</th>
                <th className="px-4 py-1 text-right">Omzet</th>
                <th className="px-4 py-1 text-right">Klanten</th>
                <th className="px-4 py-1 text-right">Gem. Besteding</th>
                <th className="px-4 py-1 text-center w-32">Trend (8 wk)</th>
              </tr>
            </thead>
            <tbody>
              {daysData.map((row) => {
                const WeatherIcon = row.weather ? ((AVAILABLE_WEATHER_ICONS as any)[row.weather.icon] || AVAILABLE_WEATHER_ICONS.Cloud) : null;
                const activeRow = row.current.omzet > 0 || row.current.klanten > 0;

                return (
                  <tr 
                    key={row.day} 
                    className={cn(
                      "border-b border-slate-50 hover:bg-slate-50/40 transition-colors h-12",
                      !activeRow && "opacity-45"
                    )}
                  >
                    {/* Day & Date Label */}
                    <td className="px-4 py-1.5 align-middle">
                      <div className="flex flex-col">
                        <span className="font-extrabold text-foreground text-xs leading-tight">
                          {row.dayLabel}
                        </span>
                        <span className="text-[10px] text-muted-foreground font-medium">
                          {row.dateLabel}
                        </span>
                      </div>
                    </td>

                    {/* Weather interpretation & temp */}
                    <td className="px-3 py-1.5 text-center align-middle">
                      {row.weather ? (
                        <div className="inline-flex items-center gap-1.5 justify-center">
                          <div 
                            className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold shadow-sm select-none"
                            style={{ backgroundColor: row.weather.bgColor, color: row.weather.textColor }}
                            title={row.weather.description}
                          >
                            {WeatherIcon && <WeatherIcon className="h-3 w-3 shrink-0" />}
                            <span>{Math.round(row.weather.maxTemp)}°C</span>
                          </div>
                        </div>
                      ) : (
                        <span className="text-[9px] text-slate-300 font-bold select-none">—</span>
                      )}
                    </td>

                    {/* Omzet Value & WoW Trend */}
                    <td className="px-4 py-1.5 text-right align-middle">
                      <div className="flex flex-col">
                        <span className="font-extrabold text-foreground font-mono leading-tight">
                          {formatEuro(row.current.omzet)}
                        </span>
                        <span className={cn("text-[9px] font-mono font-semibold", getTrendColor(row.current.omzet, row.previous.omzet))}>
                          {getDiffLabel(row.current.omzet, row.previous.omzet, true)}
                        </span>
                      </div>
                    </td>

                    {/* Klanten Value & WoW Trend */}
                    <td className="px-4 py-1.5 text-right align-middle">
                      <div className="flex flex-col">
                        <span className="font-extrabold text-foreground font-mono leading-tight">
                          {formatKlanten(row.current.klanten)}
                        </span>
                        <span className={cn("text-[9px] font-mono font-semibold", getTrendColor(row.current.klanten, row.previous.klanten))}>
                          {getDiffLabel(row.current.klanten, row.previous.klanten)}
                        </span>
                      </div>
                    </td>

                    {/* Besteding Value & WoW Trend */}
                    <td className="px-4 py-1.5 text-right align-middle">
                      <div className="flex flex-col">
                        <span className="font-extrabold text-foreground font-mono leading-tight">
                          {formatEuroDec(row.current.besteding)}
                        </span>
                        <span className={cn("text-[9px] font-mono font-semibold", getTrendColor(row.current.besteding, row.previous.besteding))}>
                          {getDiffLabel(row.current.besteding, row.previous.besteding, false, true)}
                        </span>
                      </div>
                    </td>

                    {/* Visual 8-week Sparkline Trend */}
                    <td className="px-4 py-1.5 text-center align-middle">
                      <div className="h-6 w-24 mx-auto flex items-center justify-center">
                        <CompositeSparkline data={row.sparkData} width={90} height={20} />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
};