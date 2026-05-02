"use client";

import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { X, History } from 'lucide-react';
import { ArticleRow, SALE_DAYS, SALE_DAY_LABELS } from '@/lib/article-types';
import { cn } from '@/lib/utils';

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
              <tr className="bg-muted/50 border-b">
                <th className="px-2 py-1 text-left font-semibold border-r">Week</th>
                <th className="px-2 py-1 text-right font-bold border-r">Totaal</th>
                <th className="px-2 py-1 text-right font-semibold border-r">Prijs</th>
                <th className="px-2 py-1 text-right font-semibold border-r">Gem. prijs</th>
                {SALE_DAYS.map(day => (
                  <th key={day} className="px-2 py-1 text-right font-semibold border-r">{SALE_DAY_LABELS[day]}</th>
                ))}
                <th className="px-2 py-1 text-right font-semibold">Omzet</th>
              </tr>
            </thead>
            <tbody>
              {history.map(({ year, week, row }) => {
                const gemPrijs = row.totaalAantal > 0 ? row.totaalOmzet / row.totaalAantal : 0;
                const isActie = gemPrijs > 0 && row.prijs > 0 && (row.prijs - gemPrijs) > 0.20;
                const weekLabel = `${year.toString().slice(-2)}-${week.toString().padStart(2, '0')}`;

                return (
                  <tr key={`${year}-${week}`} className="border-b hover:bg-muted/30">
                    <td className="px-2 py-1 font-mono text-muted-foreground border-r">{weekLabel}</td>
                    <td className="px-2 py-1 text-right font-bold tabular-nums border-r">{fmtNum(row.totaalAantal, isWeighed)}</td>
                    <td className="px-2 py-1 text-right tabular-nums text-muted-foreground border-r">{fmtEuro(row.prijs)}</td>
                    <td className={cn(
                      "px-2 py-1 text-right tabular-nums border-r",
                      isActie ? "text-destructive font-bold" : "text-muted-foreground"
                    )}>
                      {gemPrijs > 0 ? fmtEuro(gemPrijs) : '-'}
                    </td>
                    {SALE_DAYS.map(day => (
                      <td key={day} className="px-2 py-1 text-right tabular-nums border-r">
                        {fmtNum(row.dagen[day]?.aantal || 0, isWeighed)}
                      </td>
                    ))}
                    <td className="px-2 py-1 text-right tabular-nums font-medium">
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