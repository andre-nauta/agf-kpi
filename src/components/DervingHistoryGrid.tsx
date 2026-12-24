"use client";

import React, { useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { X, AlertTriangle, Euro, Percent, Package } from 'lucide-react';
import { cn } from '@/lib/utils';
import { DervingWeekDetailPopup } from './DervingWeekDetailPopup';

interface DervingHistoryGridProps {
  article: {
    artikelNr: string;
    omschrijving: string;
    inhoud: string;
    weeks: Record<number, { stuks: number, euro: number, pct: number }>;
  };
  weeksInYear: number;
  year: number;
  mode: 'euro' | 'pct' | 'stuks';
  onClose: () => void;
}

export const DervingHistoryGrid = ({ article, weeksInYear, year, mode, onClose }: DervingHistoryGridProps) => {
  const [selectedWeek, setSelectedWeek] = useState<number | null>(null);

  const fmtValue = (w: number) => {
    const data = article.weeks[w];
    if (!data || (data.stuks === 0 && data.euro === 0)) return '-';
    if (mode === 'euro') return `€${data.euro.toFixed(2)}`;
    if (mode === 'pct') return `${data.pct.toFixed(1)}%`;
    return Math.round(data.stuks).toString();
  };

  const stats = useMemo(() => {
    const values = Object.values(article.weeks).map(w => mode === 'euro' ? w.euro : (mode === 'pct' ? w.pct : w.stuks)).filter(v => v > 0);
    return {
      total: values.reduce((sum, v) => sum + v, 0),
      count: values.length
    };
  }, [article.weeks, mode]);

  const weekIndices = Array.from({ length: 53 }, (_, i) => i + 1);

  return (
    <Card className="border-destructive/50 shadow-md mb-6 animate-in fade-in slide-in-from-top-4 duration-300">
      <CardHeader className="py-2 px-3 bg-destructive/5 flex flex-row items-center justify-between">
        <CardTitle className="text-sm font-bold text-destructive flex items-center gap-2">
          Dervingshistorie: {article.omschrijving}
          <span className="text-[10px] font-normal text-muted-foreground">({article.artikelNr} · {article.inhoud})</span>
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
            const isHigh = data?.pct > 50;
            const isSelected = selectedWeek === w;

            return (
              <div 
                key={w} 
                className={cn(
                  "p-1 text-center flex flex-col items-center justify-center min-h-[45px] transition-all duration-200 border-r border-b cursor-pointer",
                  isHigh ? "bg-destructive/10 hover:bg-destructive/20" : "bg-card hover:bg-muted/50",
                  !hasData && "opacity-20 bg-muted/20",
                  isSelected && "ring-2 ring-destructive ring-inset bg-destructive/5"
                )}
                onClick={() => setSelectedWeek(isSelected ? null : w)}
              >
                <div className="text-[8px] uppercase tracking-tighter text-muted-foreground font-bold">W{w}</div>
                <div className={cn(
                  "text-[10px] font-sans tabular-nums leading-none",
                  data ? 'font-bold text-foreground' : 'text-muted-foreground/30',
                  isHigh && 'text-destructive'
                )}>
                  {hasData ? fmtValue(w) : ''}
                </div>
              </div>
            );
          })}
          
          <div className="col-span-3 bg-destructive/5 p-2 flex flex-col items-center justify-center border-b border-muted">
            <div className="flex items-center gap-1.5 mb-1">
              <AlertTriangle className="h-3 w-3 text-destructive" />
              <span className="text-[9px] font-bold uppercase tracking-wider text-destructive">Totaal Jaar</span>
            </div>
            <div className="flex items-baseline gap-1">
              <span className="text-sm font-bold tabular-nums">
                {mode === 'euro' ? `€${stats.total.toFixed(2)}` : (mode === 'pct' ? '-' : Math.round(stats.total))}
              </span>
              <span className="text-[9px] text-muted-foreground ml-1">
                {mode === 'euro' ? '' : (mode === 'stuks' ? 'st' : '')}
              </span>
            </div>
          </div>
        </div>

        {selectedWeek !== null && (
          <DervingWeekDetailPopup 
            artikelNr={article.artikelNr}
            year={year}
            week={selectedWeek}
            onClose={() => setSelectedWeek(null)}
          />
        )}
      </CardContent>
    </Card>
  );
};