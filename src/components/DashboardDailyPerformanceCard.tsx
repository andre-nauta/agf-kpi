"use client";

import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Euro, Users, ShoppingCart } from 'lucide-react';
import { cn } from '@/lib/utils';
import { AVAILABLE_WEATHER_ICONS } from '@/lib/weather-wmo-storage';
import { MiniSparkline } from './MiniSparkline';
import { EventBadges } from './EventBadges';
import { EventItem } from '@/lib/events-types';
import { formatDailyPercentageChange } from '@/lib/daily-percentage-change';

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
  events?: EventItem[];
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
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse table-fixed min-w-[340px]">
            <thead>
              <tr className="bg-slate-50/50 border-b border-slate-100 text-[9px] sm:text-[10px] uppercase font-bold text-muted-foreground tracking-tighter sm:tracking-normal h-10">
                <th className="px-2 py-1 w-14 sm:w-20 text-center">Dag</th>
                <th className="px-3 py-1 border-l border-slate-100">
                                                  <div className="flex flex-col items-start gap-0.5">
                                                                                      <div className="flex items-center gap-1.5 justify-center w-full">
                                                                                        <Euro className="h-3.5 w-3.5 text-muted-foreground/60 shrink-0" />
                                                                                        <span>Omzet</span>
                                                                                      </div>
                                                                                      <div className="flex items-end justify-end gap-1">
                                                                                        <span className="text-[8px] font-bold text-muted-foreground/70 normal-case tracking-normal">8w gem</span>
                                                                                        <span className="text-[8px] font-bold text-muted-foreground/70 normal-case tracking-normal">Vor.</span>
                                                                                      </div>
                                                                                    </div>
                                </th>
                <th className="px-3 py-1 border-l border-slate-100">
                                                  <div className="flex flex-col items-start gap-0.5">
                                                                                      <div className="flex items-center gap-1.5 justify-center w-full">
                                                                                        <Users className="h-3.5 w-3.5 text-muted-foreground/60 shrink-0" />
                                                                                        <span>Klanten</span>
                                                                                      </div>
                                                                                      <div className="flex items-end justify-end gap-1">
                                                                                        <span className="text-[8px] font-bold text-muted-foreground/70 normal-case tracking-normal">8w gem</span>
                                                                                        <span className="text-[8px] font-bold text-muted-foreground/70 normal-case tracking-normal">Vor.</span>
                                                                                      </div>
                                                                                    </div>
                                </th>
                <th className="pl-1 pr-3 py-1 border-l border-slate-100">
                                                  <div className="flex flex-col items-start gap-0.5">
                                                    <div className="flex items-center gap-1.5 justify-center w-full">
                                                      <ShoppingCart className="h-3.5 w-3.5 text-muted-foreground/60 shrink-0" />
                                                      <span>Besteding</span>
                                                    </div>
                                                    <div className="flex items-end justify-end gap-1">
                                                      <span className="text-[8px] font-bold text-muted-foreground/70 normal-case tracking-normal">8w gem</span>
                                                      <span className="text-[8px] font-bold text-muted-foreground/70 normal-case tracking-normal">Vor.</span>
                                                    </div>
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
                      "border-b border-slate-50 hover:bg-slate-50/40 transition-colors h-14 sm:h-16",
                      !activeRow && "opacity-45"
                    )}
                  >
                    {/* Dag & Weer Kolom */}
                    <td className="px-1 py-1 align-middle text-center">
                      <div className="flex flex-col gap-1 leading-none items-center">
                        <div className="flex flex-col items-center">
                          <span className="font-extrabold text-foreground text-[10px] sm:text-[11px] uppercase">
                            {row.dayLabel.slice(0, 2)}
                          </span>
                          <span className="text-[7.5px] sm:text-[8px] text-muted-foreground font-bold whitespace-nowrap">
                            {row.dateLabel}
                          </span>
                        </div>
                        {row.weather ? (
                          <div 
                            className="inline-flex items-center justify-center gap-0.5 px-1 py-0.5 rounded text-[7.5px] sm:text-[8px] font-bold shadow-sm select-none w-fit"
                            style={{ backgroundColor: row.weather.bgColor, color: row.weather.textColor }}
                            title={row.weather.description}
                          >
                            {WeatherIcon && <WeatherIcon className="h-2.5 w-2.5 shrink-0" />}
                            <span>{Math.round(row.weather.maxTemp)}°</span>
                          </div>
                        ) : (
                          <span className="text-[8px] text-slate-300 font-bold select-none">—</span>
                        )}
                        {row.events && row.events.length > 0 && (
                          <EventBadges events={row.events} size="xs" />
                        )}
                      </div>
                    </td>

                    {/* Omzet Kolom */}
                    <td className="px-2 py-1.5 align-middle border-l border-slate-50">
                      <div className="flex flex-col h-full relative">
                        <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-0.5 mb-1.5">
                                                  <span className="font-extrabold text-foreground tabular-nums text-[8px]">
                                                    {formatEuro(avgOmzet)}
                                                  </span>
                                                  <div className="flex flex-col leading-tight text-right">
                                                    <span className="font-extrabold text-foreground tabular-nums text-[10px] sm:text-[11px]">
                                                      {formatEuro(row.current.omzet)}
                                                    </span>
                                                    <span className={cn("text-[8px] sm:text-[8.5px] tabular-nums font-bold", getTrendColor(row.current.omzet, row.previous.omzet))}>
                                                      {getDiffLabel(row.current.omzet, row.previous.omzet, true)}{' '}
                                                      <span className="whitespace-nowrap">({formatDailyPercentageChange(row.current.omzet, row.previous.omzet)})</span>
                                                    </span>
                                                  </div>
                                                </div>
                        <div className="w-full h-5 sm:h-7">
                          <MiniSparkline data={row.sparkData.map(d => d.omzet)} />
                        </div>
                      </div>
                    </td>

                    {/* Klanten Kolom */}
                    <td className="px-2 py-1.5 align-middle border-l border-slate-50">
                      <div className="flex flex-col h-full relative">
                        <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-0.5 mb-1.5">
                                                  <span className="font-extrabold text-foreground tabular-nums text-[8px]">
                                                    {formatKlanten(avgKlanten)}
                                                  </span>
                                                  <div className="flex flex-col leading-tight text-right">
                                                                                                      <span className="font-extrabold text-foreground tabular-nums text-[10px] sm:text-[11px]">
                                                                                                        {formatKlanten(row.current.klanten)}
                                                                                                      </span>
                                                    <span className={cn("text-[8px] sm:text-[8.5px] tabular-nums font-bold", getTrendColor(row.current.klanten, row.previous.klanten))}>
                                                      {getDiffLabel(row.current.klanten, row.previous.klanten)}{' '}
                                                      <span className="whitespace-nowrap">({formatDailyPercentageChange(row.current.klanten, row.previous.klanten)})</span>
                                                    </span>
                                                  </div>
                                                </div>
                        <div className="w-full h-5 sm:h-7">
                          <MiniSparkline data={row.sparkData.map(d => d.klanten)} />
                        </div>
                      </div>
                    </td>

                    {/* Besteding Kolom */}
                    <td className="pl-1 pr-2 py-1.5 align-middle border-l border-slate-50">
                      <div className="flex flex-col h-full relative">
                        <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-0.5 mb-1.5">
                                                  <span className="font-extrabold text-foreground tabular-nums text-[8px]">
                                                    {formatEuroDec(avgBesteding)}
                                                  </span>
                                                  <div className="flex flex-col leading-tight text-right">
                                                                                                      <span className="font-extrabold text-foreground tabular-nums text-[10px] sm:text-[11px]">
                                                                                                        {formatEuroDec(row.current.besteding)}
                                                                                                      </span>
                                                    <span className={cn("text-[8px] sm:text-[8.5px] tabular-nums font-bold", getTrendColor(row.current.besteding, row.previous.besteding))}>
                                                      {getDiffLabel(row.current.besteding, row.previous.besteding, false, true)}{' '}
                                                      <span className="whitespace-nowrap">({formatDailyPercentageChange(row.current.besteding, row.previous.besteding)})</span>
                                                    </span>
                                                  </div>
                                                </div>
                        <div className="w-full h-5 sm:h-7">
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
      </CardContent>
    </Card>
  );
};