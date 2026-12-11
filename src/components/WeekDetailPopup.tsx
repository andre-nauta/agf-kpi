"use client";

import React, { useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { X, TrendingUp } from 'lucide-react';
import { getArticleWeekData } from '@/lib/article-storage';
import { SALE_DAYS, SALE_DAY_LABELS, SaleDay, ArticleRow } from '@/lib/article-types';
import { cn } from '@/lib/utils';
import { OosIcon } from '@/components/oos-visuals';
import { getOosRecord, oosStatusLabel } from '@/lib/oos-storage';
import { getDateFromWeekAndDay } from '@/lib/weather-service';

interface WeekDetailPopupProps {
  artikelNr: string;
  year: number;
  week: number;
  isWeighed: boolean;
  onClose: () => void;
}

export const WeekDetailPopup = ({ artikelNr, year, week, isWeighed, onClose }: WeekDetailPopupProps) => {
  const weekData = useMemo(() => getArticleWeekData(year, week), [year, week]);
  
  const article: ArticleRow | undefined = weekData?.articles.find(a => a.artikelNr === artikelNr);

  const dailyData = useMemo(() => {
    if (!article) return [];
    let cumulative = 0;
    return SALE_DAYS.map(day => {
      const val = article.dagen[day]?.aantal ?? 0;
      cumulative += val;
      return {
        day,
        label: SALE_DAY_LABELS[day],
        aantal: val,
        cumulatief: cumulative,
      };
    });
  }, [article]);

  const fmtNum = (n: number) => isWeighed ? n.toFixed(1) : Math.round(n).toString();

  if (!article) return null;

  const maxVal = Math.max(...dailyData.map(d => d.aantal), 1);

  return (
    <Card className="mt-4 border-primary/30 shadow-lg animate-in fade-in zoom-in-95 duration-300">
      <CardHeader className="py-2 px-3 bg-primary/5 flex flex-row items-center justify-between">
        <CardTitle className="text-xs font-semibold text-primary">
          Week {week} Details: {article.omschrijving}
        </CardTitle>
        <Button variant="ghost" size="icon" onClick={onClose} className="h-6 w-6">
          <X className="h-4 w-4" />
        </Button>
      </CardHeader>
      <CardContent className="p-3">
        <div className="grid grid-cols-7 gap-2 text-center">
          {dailyData.map(d => (
            <div key={d.day} className="flex flex-col items-center">
              <span className="text-[9px] text-muted-foreground uppercase mb-1">{d.label}</span>
              {/* Bar visualization */}
              <div className="w-full h-16 bg-muted/30 rounded-sm relative flex items-end justify-center p-0.5">
                <div 
                  className="w-full bg-primary/80 rounded-sm transition-all duration-300" 
                  style={{ height: `${(d.aantal / maxVal) * 100}%` }}
                ></div>
              </div>
              <span className="text-[10px] font-bold mt-1 tabular-nums inline-flex items-center gap-0.5">{(() => { const rec = getOosRecord(getDateFromWeekAndDay(year, week, d.day), artikelNr); return rec ? <OosIcon status={rec.status} label={oosStatusLabel(rec.status)} /> : null; })()}{fmtNum(d.aantal)}</span>
              {/* Cumulative */}
              <div className="mt-1 pt-1 border-t border-dashed w-full">
                 <span className="text-[9px] text-primary font-medium">{fmtNum(d.cumulatief)}</span>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-2 text-[9px] text-muted-foreground text-center flex items-center justify-center gap-1">
          <TrendingUp className="h-3 w-3" />
          Onder de dagwaarde staat het cumulatieve totaal vanaf maandag.
        </div>
      </CardContent>
    </Card>
  );
};