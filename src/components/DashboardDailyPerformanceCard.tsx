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
    <Card className="border border-slate-100 shadow-sm bg-white overflow-hidden w-full">
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse min-w-0">
            <thead>
              <tr className="bg-slate-50/50 border-b border-slate-100 text-[10px] uppercase font-bold text-muted-foreground tracking-tighter sm:tracking-normal h-8">
                <th className="pl-3 pr-1 py-1 w-[1%] whitespace-nowrap">Dag</th>
                <th className="px-1 py-1 text-center w-[1%]">Weer</th>
                <th className="px-1 py-1 text-right">
                  <span className="inline-flex items-center gap-0.5 justify-end">
                    <Euro className="h-3 w-3 text-emerald-500 shrink-0" />
                    Omzet
                  </span>
                </th>
                <th className="px-1 py-1 text-right">
                  <span className="inline-flex items-center gap-0.5 justify-end">
                    <Users className="h-3 w-3 text-blue-500 shrink-0" />
                    Klanten
                  </span>
                </th>
                <th className="pl-1 pr-3 py-1 text-right">
                  <span className="inline-flex items-center gap-0.5 justify-end">
                    <ShoppingCart className="h-3 w-3 text-amber-500 shrink-0" />
                    Best.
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
                      "border-b border-slate-50 hover:bg-slate-50/40 transition-colors h-10",
                      !activeRow && "opacity-45"
                    )}
                  >
                    {/* Compact Date label */}
                    <td className="pl-3 pr-1 py-1 align-middle whitespace-nowrap">
                      <div className="flex flex-col leading-none">
                        <span className="font-extrabold text-foreground text-[11px]">
                          {row.dayLabel.slice(0, 2)}
                        </span>
                        <span className="text-[8px] text-muted-foreground font-bold">
                          {row.dateLabel}
                        </span>
                      </div>
                    </td>

                    {/* Weather closely packed */}
                    <td className="px-1 py-1 text-center align-middle whitespace-nowrap">
                      {row.weather ? (
                        <div 
                          className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded text-[8px] font-bold shadow-sm select-none"
                          style={{ backgroundColor: row.weather.bgColor, color: row.weather.textColor }}
                          title={row.weather.description}
                        >
                          {WeatherIcon && <WeatherIcon className="h-2.5 w-2.5 shrink-0" />}
                          <span>{Math.round(row.weather.maxTemp)}°</span>
                        </div>
                      ) : (
                        <span className="text-[8px] text-slate-300 font-bold select-none">—</span>
                      )}
                    </td>

                    {/* Metrics: minimized padding and gap between text and spark */}
                    <td className="px-1 py-1 text-right align-middle">
                      <div className="flex items-center justify-end gap-1">
                        <div className="flex flex-col text-right leading-none">
                          <span className="font-extrabold text-foreground tabular-nums text-[11px]">
                            {formatEuro(row.current.omzet)}
                          </span>
                          <span className={cn("text-[8px] tabular-nums font-bold", getTrendColor(row.current.omzet, row.previous.omzet))}>
                            {getDiffLabel(row.current.omzet, row.previous.omzet, true)}
                          </span>
                        </div>
                        <div className="shrink-0 opacity-70">
                          <MiniSparkline data={row.sparkData.map(d => d.omzet)} width={38} height={10} />
                        </div>
                      </div>
                    </td>

                    <td className="px-1 py-1 text-right align-middle">
                      <div className="flex items-center justify-end gap-1">
                        <div className="flex flex-col text-right leading-none">
                          <span className="font-extrabold text-foreground tabular-nums text-[11px]">
                            {formatKlanten(row.current.klanten)}
                          </span>
                          <span className={cn("text-[8px] tabular-nums font-bold", getTrendColor(row.current.klanten, row.previous.klanten))}>
                            {getDiffLabel(row.current.klanten, row.previous.klanten)}
                          </span>
                        </div>
                        <div className="shrink-0 opacity-70">
                          <MiniSparkline data={row.sparkData.map(d => d.klanten)} width={38} height={10} />
                        </div>
                      </div>
                    </td>

                    <td className="pl-1 pr-3 py-1 text-right align-middle">
                      <div className="flex items-center justify-end gap-1">
                        <div className="flex flex-col text-right leading-none">
                          <span className="font-extrabold text-foreground tabular-nums text-[11px]">
                            {formatEuroDec(row.current.besteding)}
                          </span>
                          <span className={cn("text-[8px] tabular-nums font-bold", getTrendColor(row.current.besteding, row.previous.besteding))}>
                            {getDiffLabel(row.current.besteding, row.previous.besteding, false, true)}
                          </span>
                        </div>
                        <div className="shrink-0 opacity-70">
                          <MiniSparkline data={row.sparkData.map(d => d.besteding)} width={38} height={10} />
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