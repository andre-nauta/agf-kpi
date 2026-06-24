"use client";

import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Euro, Users, ShoppingCart } from 'lucide-react';
import { cn } from '@/lib/utils';
import { AVAILABLE_WEATHER_ICONS } from '@/lib/weather-wmo-storage';
import { MiniSparkline } from './MiniSparkline';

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
  sparkData: { omzet: number; klanten: number; besteding: number }[];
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
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse min-w-[640px]">
            <thead>
              <tr className="bg-slate-50/50 border-b border-slate-100 text-[10px] uppercase font-bold text-muted-foreground tracking-wider h-9">
                <th className="pl-4 pr-2 py-1 w-28 whitespace-nowrap">Dag & Datum</th>
                <th className="px-1 py-1 text-center w-16">Weer</th>
                <th className="px-3 py-1 text-right">
                  <span className="inline-flex items-center gap-1 justify-end">
                    <Euro className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                    Omzet
                  </span>
                </th>
                <th className="px-3 py-1 text-right">
                  <span className="inline-flex items-center gap-1 justify-end">
                    <Users className="h-3.5 w-3.5 text-blue-500 shrink-0" />
                    Klanten
                  </span>
                </th>
                <th className="pl-3 pr-4 py-1 text-right">
                  <span className="inline-flex items-center gap-1 justify-end">
                    <ShoppingCart className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                    Gem. Besteding
                  </span>
                </th>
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
                    {/* Day & Date Label (Compact width) */}
                    <td className="pl-4 pr-2 py-1.5 align-middle w-28 whitespace-nowrap">
                      <div className="flex flex-col">
                        <span className="font-extrabold text-foreground text-xs leading-tight">
                          {row.dayLabel}
                        </span>
                        <span className="text-[10px] text-muted-foreground font-medium leading-none mt-0.5">
                          {row.dateLabel}
                        </span>
                      </div>
                    </td>

                    {/* Weather cell pulled right next to Dag & Datum */}
                    <td className="px-1 py-1.5 text-center align-middle w-16">
                      {row.weather ? (
                        <div className="inline-flex items-center justify-center">
                          <div 
                            className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold shadow-sm select-none"
                            style={{ backgroundColor: row.weather.bgColor, color: row.weather.textColor }}
                            title={row.weather.description}
                          >
                            {WeatherIcon && <WeatherIcon className="h-3 w-3 shrink-0" />}
                            <span>{Math.round(row.weather.maxTemp)}°</span>
                          </div>
                        </div>
                      ) : (
                        <span className="text-[9px] text-slate-300 font-bold select-none">—</span>
                      )}
                    </td>

                    {/* Omzet Value & Sparkline (Optimized gap & padding) */}
                    <td className="px-3 py-1.5 text-right align-middle">
                      <div className="flex items-center justify-end gap-1.5 sm:gap-2.5">
                        <div className="flex flex-col text-right">
                          <span className="font-extrabold text-foreground font-mono leading-tight">
                            {formatEuro(row.current.omzet)}
                          </span>
                          <span className={cn("text-[9px] font-mono font-semibold", getTrendColor(row.current.omzet, row.previous.omzet))}>
                            {getDiffLabel(row.current.omzet, row.previous.omzet, true)}
                          </span>
                        </div>
                        <div className="shrink-0 w-11 flex items-center justify-center opacity-85">
                          <MiniSparkline data={row.sparkData.map(d => d.omzet)} width={44} height={13} />
                        </div>
                      </div>
                    </td>

                    {/* Klanten Value & Sparkline (Optimized gap & padding) */}
                    <td className="px-3 py-1.5 text-right align-middle">
                      <div className="flex items-center justify-end gap-1.5 sm:gap-2.5">
                        <div className="flex flex-col text-right">
                          <span className="font-extrabold text-foreground font-mono leading-tight">
                            {formatKlanten(row.current.klanten)}
                          </span>
                          <span className={cn("text-[9px] font-mono font-semibold", getTrendColor(row.current.klanten, row.previous.klanten))}>
                            {getDiffLabel(row.current.klanten, row.previous.klanten)}
                          </span>
                        </div>
                        <div className="shrink-0 w-11 flex items-center justify-center opacity-85">
                          <MiniSparkline data={row.sparkData.map(d => d.klanten)} width={44} height={13} />
                        </div>
                      </div>
                    </td>

                    {/* Besteding Value & Sparkline (Optimized gap & padding) */}
                    <td className="pl-3 pr-4 py-1.5 text-right align-middle">
                      <div className="flex items-center justify-end gap-1.5 sm:gap-2.5">
                        <div className="flex flex-col text-right">
                          <span className="font-extrabold text-foreground font-mono leading-tight">
                            {formatEuroDec(row.current.besteding)}
                          </span>
                          <span className={cn("text-[9px] font-mono font-semibold", getTrendColor(row.current.besteding, row.previous.besteding))}>
                            {getDiffLabel(row.current.besteding, row.previous.besteding, false, true)}
                          </span>
                        </div>
                        <div className="shrink-0 w-11 flex items-center justify-center opacity-85">
                          <MiniSparkline data={row.sparkData.map(d => d.besteding)} width={44} height={13} />
                        </div>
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