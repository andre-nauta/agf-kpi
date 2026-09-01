"use client";

import React, { useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { X, History } from 'lucide-react';
import { ArticleRow, SALE_DAYS, SALE_DAY_LABELS } from '@/lib/article-types';
import { cn } from '@/lib/utils';
import { getDateFromWeekAndDay } from '@/lib/weather-service';
import { getWeatherForDate } from '@/lib/weather-storage';
import { getTemperatureColor, getContrastColor } from '@/lib/weather-colors-storage';
import { DAYS } from '@/lib/kpi-types';

interface WeeklyHistoryTableProps {
  articleNr: string;
  omschrijving: string;
  history: Array<{
    year: number;
    week: number;
    row: ArticleRow;
  }>;
  onClose: () => void;
}

const fmtNum = (n: number, isWeighed: boolean) => {
  if (n === 0) return '-';
  return isWeighed ? n.toFixed(1) : Math.round(n).toString();
};

const fmtEuro = (n: number) => {
  if (n === 0) return '-';
  return `€${n.toFixed(2).replace('.', ',')}`;
};

export const WeeklyHistoryTable = ({ articleNr, omschrijving, history, onClose }: WeeklyHistoryTableProps) => {
  if (!history.length) return null;

  const isWeighed = history[0].row.isWeighed;

  // Compute temperature background color per week based on average of Ma-Za max temps
  const weekTempColors = useMemo(() => {
    const map = new Map<string, string>();
    history.forEach(({ year, week }) => {
      const temps: number[] = [];
      DAYS.forEach(day => {
        const date = getDateFromWeekAndDay(year, week, day);
        const wData = date ? getWeatherForDate(date) : undefined;
        if (wData && !isNaN(wData.maxTemp)) {
          temps.push(wData.maxTemp);
        }
      });
      const avgTemp = temps.length > 0 ? temps.reduce((a, b) => a + b, 0) / temps.length : NaN;
      const color = !isNaN(avgTemp) ? getTemperatureColor(avgTemp) : 'transparent';
      const key = `${year}-${week}`;
      map.set(key, color);
    });
    return map;
  }, [history]);

  return (
    <Card className="border-primary/50 shadow-md mb-6 animate-in fade-in slide-in-from-top-4 duration-300">
      <CardHeader className="py-2 px-3 bg-primary/5 flex flex-row items-center justify-between">
        <CardTitle className="text-sm font-bold text-primary flex items-center gap-2">
          <History className="h-4 w-4" />
          Historie: {omschrijving} <span className="text-[10px] font-normal text-muted-foreground">({articleNr})</span>
        </CardTitle>
        <Button variant="ghost" size="icon" onClick={onClose} className="h-6 w-6">
          <X className="h-4 w-4" />
        </Button>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-[10px] border-collapse">
            <thead>
              <tr className="bg-muted/50">
                <th className="px-1 py-1 text-left font-semibold border-b border-r">Week</th>
                <th className="px-1 py-1 text-right font-bold border-b border-l border-r">Totaal</th>
                <th className="px-1 py-1 text-right font-semibold border-b border-l border-r whitespace-nowrap">Gem. prijs</th>
                <th className="px-1 py-1 text-right font-semibold border-b border-l border-r">Prijs</th>
                {SALE_DAYS.map(day => (
                  <th key={day} className="px-1 py-1 text-right font-semibold border-b border-l border-r">{SALE_DAY_LABELS[day]}</th>
                ))}
                <th className="px-1 py-1 text-right font-semibold border-b border-l">Omzet</th>
              </tr>
            </thead>
            <tbody>
              {history.map(({ year, week, row }) => {
                const gemPrijs = row.totaalAantal > 0 ? row.totaalOmzet / row.totaalAantal : 0;
                const isActie = gemPrijs > 0 && row.prijs > 0 && (row.prijs - gemPrijs) > 0.20;
                const weekLabel = `${year.toString().slice(-2)}-${week.toString().padStart(2, '0')}`;
                const tempKey = `${year}-${week}`;
                const tempBg = weekTempColors.get(tempKey) || 'transparent';
                const tempText = tempBg !== 'transparent' ? getContrastColor(tempBg) : 'currentColor';

                return (
                  <tr 
                    key={`${year}-${week}`} 
                    className={cn(
                      "border-b hover:bg-muted/30 cursor-pointer",
                      isActie ? "bg-red-50 dark:bg-red-950/30" : ""
                    )}
                  >
                    <td
                      className="px-1 py-0.5 border-r align-top font-mono font-semibold text-[9px]"
                      style={{
                        backgroundColor: tempBg,
                        color: tempText,
                        borderLeftWidth: '1px',
                        borderLeftColor: 'var(--border)'
                      }}
                    >
                      {weekLabel}
                    </td>
                    <td className="px-1 py-0.5 text-right tabular-nums border-l border-r align-top font-bold">
                      {fmtNum(row.totaalAantal, isWeighed)}
                    </td>
                    <td className={cn(
                      "px-1 py-0.5 text-right tabular-nums border-l border-r align-top",
                      isActie ? "text-red-600 font-medium" : "text-muted-foreground"
                    )}>
                      {gemPrijs > 0 ? fmtEuro(gemPrijs) : '-'}
                    </td>
                    <td className="px-1 py-0.5 text-right tabular-nums text-muted-foreground border-l border-r align-top">
                      {fmtEuro(row.prijs)}
                    </td>
                    {SALE_DAYS.map(day => (
                      <td key={day} className="px-1 py-0.5 text-right tabular-nums border-l border-r align-top">
                        {fmtNum(row.dagen[day]?.aantal || 0, isWeighed)}
                      </td>
                    ))}
                    <td className="px-1 py-0.5 text-right tabular-nums font-medium border-l align-top">
                      {fmtEuro(row.totaalOmzet)}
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