"use client";

import React, { useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { X, TrendingUp } from 'lucide-react';
import { cn } from '@/lib/utils';
import { WeekDetailPopup } from './WeekDetailPopup';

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
  onClose: () => void;
}

export const WeeklyHistoryGrid = ({ article, weeksInYear, year, onClose }: WeeklyHistoryGridProps) => {
  const [selectedWeek, setSelectedWeek] = useState<number | null>(null);

  const fmtNum = (n: number | undefined) => {
    if (n === undefined || n === 0) return '-';
    return article.isWeighed ? n.toFixed(1) : Math.round(n).toString();
  };

  const fmtEuro = (n: number | undefined) => {
    if (n === undefined || n === 0) return '';
    return `€${n.toFixed(2).replace('.', ',')}`;
  };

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
            const isPromo = article.basePrice > 0 && data?.avgPrice > 0 && (article.basePrice - data.avgPrice) > 0.20;
            const isSelected = selectedWeek === w;

            return (
              <div 
                key={w} 
                className={cn(
                  "p-1 text-center flex flex-col items-center justify-center min-h-[45px] transition-all duration-200 border-r border-b cursor-pointer",
                  isPromo ? "bg-destructive/15 border-destructive/30 hover:bg-destructive/25" : "bg-card hover:bg-muted/50",
                  !hasData && "opacity-20 bg-muted/20",
                  isSelected && "ring-2 ring-primary ring-inset bg-primary/10"
                )}
                onClick={() => setSelectedWeek(isSelected ? null : w)}
              >
                <div className="text-[8px] uppercase tracking-tighter text-muted-foreground font-bold">W{w}</div>
                <div className={cn(
                  "text-[11px] font-mono tabular-nums leading-none",
                  data?.aantal ? 'font-bold text-foreground' : 'text-muted-foreground/30',
                  isPromo && 'text-destructive'
                )}>
                  {hasData ? fmtNum(data?.aantal) : ''}
                </div>
                {data?.aantal > 0 && (
                  <div className={cn(
                    "text-[8px] mt-0.5 font-medium",
                    isPromo ? 'text-destructive' : 'text-muted-foreground'
                  )}>
                    {fmtEuro(data.avgPrice)}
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