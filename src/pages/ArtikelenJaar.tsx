"use client";

import { useState, useMemo } from 'react';
import { NavBar } from '@/components/NavBar';
import { LogoBanner } from '@/components/LogoBanner';
import { AppMenu } from '@/components/AppMenu';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { getWeeksInYear } from '@/lib/kpi-types';
import { getArticleWeekData } from '@/lib/article-storage';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Search, Package, Calendar } from 'lucide-react';
import { cn } from '@/lib/utils';

export default function ArtikelenJaar() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [searchTerm, setSearchTerm] = useState('');

  const weeksInYear = useMemo(() => getWeeksInYear(year), [year]);
  
  const articleData = useMemo(() => {
    const map = new Map<string, { 
      artikelNr: string, 
      omschrijving: string, 
      isWeighed: boolean, 
      weeks: Record<number, number> 
    }>();

    for (let w = 1; w <= weeksInYear; w++) {
      const data = getArticleWeekData(year, w);
      if (!data) continue;

      for (const art of data.articles) {
        if (!map.has(art.artikelNr)) {
          map.set(art.artikelNr, {
            artikelNr: art.artikelNr,
            omschrijving: art.omschrijving,
            isWeighed: art.isWeighed,
            weeks: {}
          });
        }
        map.get(art.artikelNr)!.weeks[w] = art.totaalAantal;
      }
    }
    return Array.from(map.values()).sort((a, b) => a.omschrijving.localeCompare(b.omschrijving));
  }, [year, weeksInYear]);

  const filteredArticles = useMemo(() => {
    if (!searchTerm) return articleData;
    const term = searchTerm.toLowerCase();
    return articleData.filter(a => 
      a.omschrijving.toLowerCase().includes(term) || 
      a.artikelNr.toLowerCase().includes(term)
    );
  }, [articleData, searchTerm]);

  const fmtNum = (n: number | undefined, isWeighed: boolean) => {
    if (n === undefined || n === 0) return '-';
    return isWeighed ? n.toFixed(1) : Math.round(n).toString();
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-card">
        <LogoBanner />
        <div className="container mx-auto px-4 py-2 flex items-center justify-between">
          <NavBar />
          <AppMenu />
        </div>
      </header>

      <main className="max-w-[100vw] overflow-x-hidden p-4 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Package className="h-5 w-5 text-primary" />
            <h1 className="text-lg font-semibold">Artikelen Jaaroverzicht</h1>
          </div>
          
          <div className="flex items-center gap-3">
            <div className="relative w-full md:w-64">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Zoek artikel of nummer..."
                className="pl-9 h-9 text-xs"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <Select value={String(year)} onValueChange={v => setYear(Number(v))}>
              <SelectTrigger className="w-28 h-9 text-xs">
                <Calendar className="h-3.5 w-3.5 mr-2" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[year - 2, year - 1, year, year + 1].map(y => (
                  <SelectItem key={y} value={String(y)}>{y}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <Card>
          <CardHeader className="py-3">
            <CardTitle className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Jaaroverzicht {year} · {filteredArticles.length} Artikelen
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-auto max-h-[70vh] border rounded-md relative">
              <Table className="text-[10px] border-separate border-spacing-0 w-full">
                <TableHeader>
                  <TableRow>
                    {/* Corner cells: sticky top AND left */}
                    <TableHead className="sticky top-0 left-0 z-50 bg-muted border-b border-r w-[60px] min-w-[60px] px-2 h-10 text-foreground font-bold flex items-center">
                      Nr.
                    </TableHead>
                    <TableHead className="sticky top-0 left-[60px] z-50 bg-muted border-b border-r min-w-[180px] w-[180px] px-2 h-10 text-foreground font-bold flex items-center">
                      Product
                    </TableHead>
                    {/* Header cells: sticky top ONLY */}
                    {Array.from({ length: weeksInYear }, (_, i) => (
                      <TableHead key={i + 1} className="sticky top-0 z-40 bg-muted border-b border-r text-center px-1 min-w-[45px] h-10 text-foreground font-bold tabular-nums">
                        W{i + 1}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredArticles.map((art) => (
                    <TableRow key={art.artikelNr} className="hover:bg-muted/30">
                      {/* Left columns: sticky left ONLY */}
                      <TableCell className="sticky left-0 z-30 bg-card border-r border-b px-2 py-2 font-mono text-[9px] text-muted-foreground whitespace-nowrap">
                        {art.artikelNr}
                      </TableCell>
                      <TableCell className="sticky left-[60px] z-30 bg-card border-r border-b px-2 py-2 font-medium min-w-[180px] text-[11px] leading-tight">
                        {art.omschrijving}
                      </TableCell>
                      {/* Regular cells */}
                      {Array.from({ length: weeksInYear }, (_, i) => {
                        const w = i + 1;
                        const val = art.weeks[w];
                        return (
                          <TableCell key={w} className={cn(
                            "text-center px-1 py-2 border-r border-b tabular-nums min-w-[45px]",
                            val ? "font-semibold text-foreground" : "text-muted-foreground/30 font-normal"
                          )}>
                            {fmtNum(val, art.isWeighed)}
                          </TableCell>
                        );
                      })}
                    </TableRow>
                  ))}
                  {filteredArticles.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={weeksInYear + 2} className="h-24 text-center text-muted-foreground">
                        Geen artikelen gevonden voor dit jaar.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}