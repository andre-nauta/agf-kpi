"use client";

import React, { useMemo, useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { X, AlertTriangle } from 'lucide-react';
import { getDervingWeek, enrichDervingArticles, EnrichedDervingArticle } from '@/lib/derving-storage';
import { DERV_DAYS, DERV_DAY_LABELS } from '@/lib/derving-types';

interface DervingWeekDetailPopupProps {
  artikelNr: string;
  year: number;
  week: number;
  onClose: () => void;
}

export const DervingWeekDetailPopup = ({ artikelNr, year, week, onClose }: DervingWeekDetailPopupProps) => {
  const [article, setArticle] = useState<EnrichedDervingArticle | undefined>(undefined);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      const weekData = getDervingWeek(year, week);
      if (!weekData) {
        setArticle(undefined);
        setLoading(false);
        return;
      }
      const enriched = await enrichDervingArticles(year, week, weekData.articles);
      setArticle(enriched.find(a => a.artikelNr === artikelNr));
      setLoading(false);
    };
    load();
  }, [artikelNr, year, week]);

  const dailyData = useMemo(() => {
    if (!article) return [];
    let cumulative = 0;
    return DERV_DAYS.map(day => {
      const val = article.dagen[day] ?? 0;
      cumulative += val;
      return {
        day,
        label: DERV_DAY_LABELS[day],
        aantal: val,
        cumulatief: cumulative,
      };
    });
  }, [article]);

  if (loading) return null;
  if (!article) return null;

  const maxVal = Math.max(...dailyData.map(d => d.aantal), 1);

  return (
    <Card className="mt-4 border-destructive/30 shadow-lg animate-in fade-in zoom-in-95 duration-300">
      <CardHeader className="py-2 px-3 bg-destructive/5 flex flex-row items-center justify-between">
        <CardTitle className="text-xs font-semibold text-destructive flex items-center gap-2">
          <AlertTriangle className="h-3.5 w-3.5" />
          Derving Week {week}: {article.omschrijving}
        </CardTitle>
        <Button variant="ghost" size="icon" onClick={onClose} className="h-6 w-6">
          <X className="h-4 w-4" />
        </Button>
      </CardHeader>
      <CardContent className="p-3">
        <div className="grid grid-cols-6 gap-2 text-center">
          {dailyData.map(d => (
            <div key={d.day} className="flex flex-col items-center">
              <span className="text-[9px] text-muted-foreground uppercase mb-1">{d.label}</span>
              <div className="w-full h-16 bg-muted/30 rounded-sm relative flex items-end justify-center p-0.5">
                <div 
                  className="w-full bg-destructive/60 rounded-sm transition-all duration-300" 
                  style={{ height: `${(d.aantal / maxVal) * 100}%` }}
                ></div>
              </div>
              <span className="text-[10px] font-bold mt-1 tabular-nums">{Math.round(d.aantal)}</span>
              <div className="mt-1 pt-1 border-t border-dashed w-full">
                 <span className="text-[9px] text-destructive font-medium">{Math.round(d.cumulatief)}</span>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
};