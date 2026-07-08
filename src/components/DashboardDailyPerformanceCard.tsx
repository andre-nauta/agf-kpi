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

  const calculateAverage = (data: number[]) => {
    if (data.length === 0) return 0;
    const sum = data.reduce((a, b) => a + b, 0);
    return sum / data.length;
  };

  return (
    <Card className="border border-slate-100 shadow-sm bg-white overflow-hidden w-full">
      <CardContent className="p-0">
        {/* Desktop View (Table) */}
        <div className="hidden sm:block overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/50 border-b border-slate-100 text-[10px] uppercase font-bold text-muted-foreground tracking-normal h-10">
                <th className="pl-3 pr-2 py-1 w-12 whitespace-nowrap">Dag</th>
                <th className="px-2 py-1 text-center w-14">Weer</th>
                <th className="px-3 py-1 text-center border-l border-slate-100">
                  <div className="flex flex-col items-center justify-center gap-0.5">
                    <Euro className="h-3.5 w-3.5 text-muted-foreground/60" />
                    <span>Omzet</span>
                  </div>
                </th>
                <th className="px-3 py-1 text-center border-l border-slate-100">
                  <div className="flex flex-col items-center justify-center gap-0.5">
                    <Users className="h-3.5 w-3.5 text-muted-foreground/60" />
                    <span>Klanten</span>
                  </div>
                </th>
                <th className="pl-3 pr-3 py-1 text-center border-l border-slate-100">
                  <div className="flex flex-col items-center justify-center gap-0.5">
                    <ShoppingCart className="h-3.5 w-3.5 text-muted-foreground/60" />
                    <span>Besteding</span>
                  </div>
                </th>
              </tr>
            </thead>
            <tbody>
              {daysData.map((row) => {
                const WeatherIcon = row.weather ? ((AVAILABLE_WEATHER_ICONS as any)[row.weather.icon] || AVAILABLE_WEATHER_ICONS.Cloud) : null;
                const activeRow = row.current.omzet > 0 || row.current.klanten > 0;

                const avgOmzet = calculateAverage(row.sparkData.map(d => d.omzet));
                const avgKlanten = calculateAverage(row.sparkData.map(d => d.klanten));
                const avgBesteding = calculateAverage(row.sparkData.map(d => d.besteding));

                return (
                  <tr 
                    key={row.day} 
                    className={cn(
                      "border-b border-slate-50 hover:bg-slate-50/40 transition-colors h-16",
                      !activeRow && "opacity-45"
                    )}
                  >
                    <td className="pl-3 pr-2 py-2 align-middle whitespace-nowrap">
                      <div className="flex flex-col leading-tight">
                        <span className="font-extrabold text-foreground text-[11px]">
                          {row.dayLabel.slice(0, 2)}
                        </span>
                        <span className="text-[8px] text-muted-foreground font-bold">
                          {row.dateLabel}
                        </span>
                      </div>
                    </td>

                    <td className="px-2 py-2 text-center align-middle whitespace-nowrap">
                      {row.weather ? (
                        <div 
                          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[8px] font-bold shadow-sm select-none"
                          style={{ backgroundColor: row.weather.bgColor, color: row.weather.textColor }}
                          title={row.weather.description}
                        >
                          {WeatherIcon && <WeatherIcon className="h-3 w-3 shrink-0" />}
                          <span>{Math.round(row.weather.maxTemp)}°</span>
                        </div>
                      ) : (
                        <span className="text-[8px] text-slate-300 font-bold select-none">—</span>
                      )}
                    </td>

                    <td className="px-3 py-2 align-middle border-l border-slate-50">
                      <div className="flex items-center gap-4 h-full">
                        <div className="flex flex-col text-left leading-tight min-w-[70px]">
                          <span className="font-extrabold text-foreground tabular-nums text-[11px]">
                            {formatEuro(row.current.omzet)}
                          </span>
                          <span className={cn("text-[8.5px] tabular-nums font-bold", getTrendColor(row.current.omzet, row.previous.omzet))}>
                            {getDiffLabel(row.current.omzet, row.previous.omzet, true)}
                          </span>
                          <div className="text-[7.5px] text-muted-foreground font-bold mt-0.5">
                            8w gem: <span className="text-foreground">{formatEuro(avgOmzet)}</span>
                          </div>
                        </div>
                        <div className="flex-1 h-9 py-1">
                          <MiniSparkline data={row.sparkData.map(d => d.omzet)} />
                        </div>
                      </div>
                    </td>

                    <td className="px-3 py-2 align-middle border-l border-slate-50">
                      <div className="flex items-center gap-4 h-full">
                        <div className="flex flex-col text-left leading-tight min-w-[70px]">
                          <span className="font-extrabold text-foreground tabular-nums text-[11px]">
                            {formatKlanten(row.current.klanten)}
                          </span>
                          <span className={cn("text-[8.5px] tabular-nums font-bold", getTrendColor(row.current.klanten, row.previous.klanten))}>
                            {getDiffLabel(row.current.klanten, row.previous.klanten)}
                          </span>
                          <div className="text-[7.5px] text-muted-foreground font-bold mt-0.5">
                            8w gem: <span className="text-foreground">{Math.round(avgKlanten)}</span>
                          </div>
                        </div>
                        <div className="flex-1 h-9 py-1">
                          <MiniSparkline data={row.sparkData.map(d => d.klanten)} />
                        </div>
                      </div>
                    </td>

                    <td className="pl-3 pr-3 py-2 align-middle border-l border-slate-50">
                      <div className="flex items-center gap-4 h-full">
                        <div className="flex flex-col text-left leading-tight min-w-[70px]">
                          <span className="font-extrabold text-foreground tabular-nums text-[11px]">
                            {formatEuroDec(row.current.besteding)}
                          </span>
                          <span className={cn("text-[8.5px] tabular-nums font-bold", getTrendColor(row.current.besteding, row.previous.besteding))}>
                            {getDiffLabel(row.current.besteding, row.previous.besteding, false, true)}
                          </span>
                          <div className="text-[7.5px] text-muted-foreground font-bold mt-0.5">
                            8w gem: <span className="text-foreground">{formatEuroDec(avgBesteding)}</span>
                          </div>
                        </div>
                        <div className="flex-1 h-9 py-1">
                          <MiniSparkline data={row.sparkData.map(d => d.besteding)} />
                        </div>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Mobile View (Stacked List) */}
        <div className="sm:hidden divide-y divide-slate-100">
          {daysData.map((row) => {
            const WeatherIcon = row.weather ? ((AVAILABLE_WEATHER_ICONS as any)[row.weather.icon] || AVAILABLE_WEATHER_ICONS.Cloud) : null;
            const activeRow = row.current.omzet > 0 || row.current.klanten > 0;
            const avgOmzet = calculateAverage(row.sparkData.map(d => d.omzet));
            const avgKlanten = calculateAverage(row.sparkData.map(d => d.klanten));
            const avgBesteding = calculateAverage(row.sparkData.map(d => d.besteding));

            return (
              <div key={row.day} className={cn("p-3 space-y-3", !activeRow && "opacity-45")}>
                {/* Mobile Header: Day + Weather */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-black text-foreground text-xs uppercase">{row.dayLabel}</span>
                    <span className="text-[10px] text-muted-foreground font-bold">{row.dateLabel}</span>
                  </div>
                  {row.weather && (
                    <div 
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold shadow-sm"
                      style={{ backgroundColor: row.weather.bgColor, color: row.weather.textColor }}
                    >
                      {WeatherIcon && <WeatherIcon className="h-3 w-3" />}
                      <span>{Math.round(row.weather.maxTemp)}°C</span>
                    </div>
                  )}
                </div>

                {/* Mobile Metrics Grid */}
                <div className="grid grid-cols-3 gap-2">
                  {/* Omzet Mobile */}
                  <div className="space-y-1">
                    <div className="flex items-center gap-1 text-[9px] font-bold text-muted-foreground uppercase">
                      <Euro className="h-2.5 w-2.5" /> Omzet
                    </div>
                    <div className="flex flex-col">
                      <span className="font-extrabold text-[11px] tabular-nums">{formatEuro(row.current.omzet)}</span>
                      <span className={cn("text-[9px] font-bold leading-none", getTrendColor(row.current.omzet, row.previous.omzet))}>
                        {getDiffLabel(row.current.omzet, row.previous.omzet, true)}
                      </span>
                    </div>
                    <div className="h-6 mt-1">
                      <MiniSparkline data={row.sparkData.map(d => d.omzet)} />
                    </div>
                  </div>

                  {/* Klanten Mobile */}
                  <div className="space-y-1 border-l border-slate-100 pl-2">
                    <div className="flex items-center gap-1 text-[9px] font-bold text-muted-foreground uppercase">
                      <Users className="h-2.5 w-2.5" /> Klanten
                    </div>
                    <div className="flex flex-col">
                      <span className="font-extrabold text-[11px] tabular-nums">{formatKlanten(row.current.klanten)}</span>
                      <span className={cn("text-[9px] font-bold leading-none", getTrendColor(row.current.klanten, row.previous.klanten))}>
                        {getDiffLabel(row.current.klanten, row.previous.klanten)}
                      </span>
                    </div>
                    <div className="h-6 mt-1">
                      <MiniSparkline data={row.sparkData.map(d => d.klanten)} />
                    </div>
                  </div>

                  {/* Besteding Mobile */}
                  <div className="space-y-1 border-l border-slate-100 pl-2">
                    <div className="flex items-center gap-1 text-[9px] font-bold text-muted-foreground uppercase">
                      <ShoppingCart className="h-2.5 w-2.5" /> Best.
                    </div>
                    <div className="flex flex-col">
                      <span className="font-extrabold text-[11px] tabular-nums">{formatEuroDec(row.current.besteding)}</span>
                      <span className={cn("text-[9px] font-bold leading-none", getTrendColor(row.current.besteding, row.previous.besteding))}>
                        {getDiffLabel(row.current.besteding, row.previous.besteding, false, true)}
                      </span>
                    </div>
                    <div className="h-6 mt-1">
                      <MiniSparkline data={row.sparkData.map(d => d.besteding)} />
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
};