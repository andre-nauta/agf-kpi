"use client";

import React, { useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { X, TrendingUp, Copy, Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { WeekDetailPopup } from './WeekDetailPopup';
import { getArtikelActieType } from '@/lib/article-utils';
import { DAYS, DAY_LABELS } from '@/lib/kpi-types';
import { getDateFromWeekAndDay } from '@/lib/weather-service';
import { getWeatherForDate } from '@/lib/weather-storage';
import { getTemperatureColor, getContrastColor } from '@/lib/weather-colors-storage';
import type { ActieType } from '@/lib/article-types';

interface WeeklyHistoryGridProps {
  article: {
    artikelNr: string;
    omschrijving: string;
    inhoud: string;
    isWeighed: boolean;
    basePrice: number;
    weeks: Record<number, { aantal: number, avgPrice: number }>;
  };
  weeksInYear: number;
  year: number; // Added year prop
  /** Verkoop per week in het vergelijkjaar (aantal); alleen gezet bij vergelijken. */
  compareWeeks?: Record<number, number>;
  onClose: () => void;
}

const actieBgColor: Record<ActieType, string> = {
  none: '',
  week: 'bg-red-50 dark:bg-red-950/30',
  weekend: 'bg-amber-50 dark:bg-amber-950/30',
  'weekend-nieuwsbrief': 'bg-blue-50 dark:bg-blue-950/30',
  'eigen-actie': 'bg-purple-50 dark:bg-purple-950/30',
};

const actieTextColor: Record<ActieType, string> = {
  none: '',
  week: 'text-red-600',
  weekend: 'text-orange-600',
  'weekend-nieuwsbrief': 'text-blue-600',
  'eigen-actie': 'text-purple-600',
};

export const WeeklyHistoryGrid = ({ article, weeksInYear, year, compareWeeks, onClose }: WeeklyHistoryGridProps) => {
  const [selectedWeek, setSelectedWeek] = useState<number | null>(null);
    const [copied, setCopied] = useState(false);

  const fmtNum = (n: number | undefined) => {
    if (n === undefined || n === 0) return '-';
    return article.isWeighed ? n.toFixed(1) : Math.round(n).toString();
  };

  const fmtEuro = (n: number | undefined) => {
    if (n === undefined || n === 0) return '';
    return `€${n.toFixed(2).replace('.', ',')}`;
  };

  // Pre-calculate actie type per week
  const actieTypesPerWeek = useMemo(() => {
    const map = new Map<number, ActieType>();
    for (let w = 1; w <= weeksInYear; w++) {
      const actieType = getArtikelActieType(article.artikelNr, year, w);
      map.set(w, actieType);
    }
    return map;
  }, [article.artikelNr, year, weeksInYear]);

  // Pre-calculate weather barcodes per week (Ma t/m Za)
  const weekWeatherBarcodes = useMemo(() => {
    const map = new Map<number, { day: string; color: string; temp: number | null }[]>();
    for (let w = 1; w <= weeksInYear; w++) {
      const dayColors = DAYS.map(day => {
        const date = getDateFromWeekAndDay(year, w, day);
        const wData = date ? getWeatherForDate(date) : undefined;
        const temp = wData && !isNaN(wData.maxTemp) ? wData.maxTemp : null;
        const color = temp !== null ? getTemperatureColor(temp) : 'rgba(0,0,0,0.06)';
        return { day: DAY_LABELS[day], color, temp };
      });
      map.set(w, dayColors);
    }
    return map;
  }, [year, weeksInYear]);

  const stats = useMemo(() => {
    const values = Object.values(article.weeks).map(w => w.aantal).filter(v => v > 0);
    return {
      max: values.length > 0 ? Math.max(...values) : 0,
      total: values.reduce((sum, v) => sum + v, 0),
      count: values.length
    };
  }, [article.weeks]);

  const avgPerWeek = stats.count > 0 ? stats.total / stats.count : 0;

  const weekIndices = Array.from({ length: 53 }, (_, i) => i + 1);

  return (
    <Card className="border-primary/50 shadow-md mb-6 animate-in fade-in slide-in-from-top-4 duration-300">
      <CardHeader className="py-2 px-3 bg-primary/5 flex flex-row items-center justify-between">
        <CardTitle className="text-sm font-bold text-primary flex items-center gap-2">
                                  Verkoophistorie: {article.omschrijving}
                                  <span className="text-[10px] font-sans font-normal text-muted-foreground">{article.inhoud}</span>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    className="h-6 px-2 py-0.5 text-sm font-sans font-bold bg-muted border-border hover:bg-muted/80 hover:text-foreground"
                                    onClick={() => {
                                      navigator.clipboard.writeText(article.artikelNr);
                                      setCopied(true);
                                      setTimeout(() => setCopied(false), 1500);
                                    }}
                                    title="Kopieer artikelnummer"
                                  >
                                    <span className="flex items-center gap-1">
                                      {article.artikelNr}
                                      {copied ? (
                                        <Check className="h-3 w-3 text-green-500" />
                                      ) : (
                                        <Copy className="h-3 w-3 opacity-50" />
                                      )}
                                    </span>
                                  </Button>
                                </CardTitle>
        <Button variant="ghost" size="icon" onClick={onClose} className="h-6 w-6">
          <X className="h-4 w-4" />
        </Button>
      </CardHeader>
      <CardContent className="p-2">
        <div className="grid grid-cols-8 gap-px bg-muted border border-muted rounded-sm overflow-hidden">
          {weekIndices.map((w) => {
            const hasData = w <= weeksInYear;
            const data = article.weeks[w];
            const actieType = actieTypesPerWeek.get(w) || 'none';
            const isPromo = actieType !== 'none';
            const isSelected = selectedWeek === w;
            const weatherBarcode = weekWeatherBarcodes.get(w) || [];
            const hasWeather = weatherBarcode.some(d => d.temp !== null);
            const prevAantal = compareWeeks?.[w] ?? 0;
            const diff = (data?.aantal ?? 0) - prevAantal;

            const cellBg = actieBgColor[actieType];

            return (
              <div
                key={w}
                className={cn(
                  "p-1 text-center flex flex-col items-center justify-center min-h-[45px] transition-all duration-200 border-r border-b cursor-pointer",
                  isPromo && cellBg ? cellBg : "bg-card hover:bg-muted/50",
                  !hasData && "opacity-20 bg-muted/20",
                  isSelected && "ring-2 ring-primary ring-inset bg-primary/10"
                )}
                onClick={() => setSelectedWeek(isSelected ? null : w)}
                title={hasWeather ? `Week ${w} temperatuur (Ma-Za)` : undefined}
              >
                <div className="text-[8px] uppercase tracking-tighter text-muted-foreground font-bold">W{w}</div>
                {/* Weather barcode: 6 dagen (Ma t/m Za) */}
                <div className="h-[5px] w-[32px] flex items-stretch overflow-hidden rounded-[1px] bg-muted/40 shadow-inner mb-0.5">
                  {weatherBarcode.map((d, idx) => (
                    <div
                      key={idx}
                      className="flex-1 h-full"
                      style={{ backgroundColor: d.color }}
                      title={d.temp !== null ? `${d.day}: ${d.temp.toFixed(1)}°C` : undefined}
                    />
                  ))}
                </div>
                <div className={cn(
                                  "text-[11px] font-mono tabular-nums leading-none flex items-baseline justify-center gap-1 whitespace-nowrap",
                                  data?.aantal ? 'font-bold text-foreground' : 'text-muted-foreground/30 font-normal',
                                  isPromo && actieTextColor[actieType]
                                )}>
                                  <span>{hasData ? fmtNum(data?.aantal) : ''}</span>
                                  {compareWeeks && prevAantal > 0 && (
                                    <span className="text-[7px] font-sans font-normal text-muted-foreground" title="Verkoop vorig jaar">
                                      {fmtNum(prevAantal)}
                                    </span>
                                  )}
                                </div>
                {((data?.aantal ?? 0) > 0 || (compareWeeks && prevAantal > 0)) && (
                                  <div className={cn(
                                    "text-[8px] mt-0.5 font-medium flex items-baseline justify-center gap-1 whitespace-nowrap",
                                    (data?.aantal ?? 0) > 0 && isPromo ? actieTextColor[actieType] : 'text-muted-foreground'
                                  )}>
                                    {(data?.aantal ?? 0) > 0 ? fmtEuro(data.avgPrice) : '-'}
                                    {compareWeeks && diff !== 0 && (
                                      <span
                                        className={cn('font-bold', diff > 0 ? 'text-emerald-600' : 'text-red-600')}
                                        title={`Verschil t.o.v. vorig jaar: ${diff > 0 ? '+' : ''}${fmtNum(diff)}`}
                                      >
                                        {diff > 0 ? '+' : '−'}{fmtNum(Math.abs(diff))}
                                      </span>
                                    )}
                                  </div>
                                )}
              </div>
            );
          })}

          <div className="col-span-3 bg-primary/5 p-2 flex flex-col items-center justify-center border-b border-muted">
            <div className="flex items-center gap-1.5 mb-1">
              <TrendingUp className="h-3 w-3 text-primary" />
              <span className="text-[9px] font-bold uppercase tracking-wider text-primary">Jaargemiddelde</span>
            </div>
            <div className="flex items-baseline gap-1">
              <span className="text-sm font-bold tabular-nums">
                {article.isWeighed ? avgPerWeek.toFixed(1) : Math.round(avgPerWeek)}
              </span>
              <span className="text-[9px] text-muted-foreground">{article.isWeighed ? 'kg' : 'st'}</span>
              <span className="text-[10px] text-muted-foreground ml-1">p/wk</span>
            </div>
            <div className="text-[8px] text-muted-foreground italic">
              Gebaseerd op {stats.count} actieve weken
            </div>
          </div>
        </div>

        {/* Popup for selected week */}
        {selectedWeek !== null && (
          <WeekDetailPopup
            artikelNr={article.artikelNr}
            year={year}
            week={selectedWeek}
            isWeighed={article.isWeighed}
            onClose={() => setSelectedWeek(null)}
          />
        )}
      </CardContent>
    </Card>
  );
};