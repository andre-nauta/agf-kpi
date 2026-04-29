"use client";

import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { X } from 'lucide-react';

interface WeeklyHistoryGridProps {
  article: {
    artikelNr: string;
    omschrijving: string;
    inhoud: string;
    isWeighed: boolean;
    weeks: Record<number, number>;
  };
  weeksInYear: number;
  onClose: () => void;
}

export const WeeklyHistoryGrid = ({ article, weeksInYear, onClose }: WeeklyHistoryGridProps) => {
  const fmtNum = (n: number | undefined) => {
    if (n === undefined || n === 0) return '-';
    return article.isWeighed ? n.toFixed(1) : Math.round(n).toString();
  };

  const weekIndices = Array.from({ length: 56 }, (_, i) => i + 1); // 7 rows * 8 cols = 56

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
            const val = article.weeks[w];
            return (
              <div 
                key={w} 
                className={`bg-card p-1 text-center flex flex-col items-center justify-center min-h-[40px] ${!hasData ? 'opacity-20' : ''}`}
              >
                <div className="text-[8px] uppercase tracking-tighter text-muted-foreground font-bold">W{w}</div>
                <div className={`text-[11px] font-mono tabular-nums ${val ? 'font-bold text-foreground' : 'text-muted-foreground/30'}`}>
                  {hasData ? fmtNum(val) : ''}
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
};