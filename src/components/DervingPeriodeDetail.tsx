"use client";

import React, { useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { X, TrendingUp, TrendingDown, Euro, Percent, AlertTriangle, Package } from 'lucide-react';
import { ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { cn } from '@/lib/utils';

interface DervingPeriodeDetailProps {
  article: {
    artikelNr: string;
    omschrijving: string;
    inhoud: string;
    isWeighed: boolean;
    periods: { omzet: number; derving: number; pct: number }[];
    weeklyData: { omzet: number; derving: number; salesQty: number }[];
  };
  weeks: { year: number; week: number; label: string }[];
  onClose: () => void;
}

export function DervingPeriodeDetail({ article, weeks, onClose }: DervingPeriodeDetailProps) {
  
  // Suffix for volume units (stuks of kilogram)
  const unitSuffix = article.isWeighed ? 'kg' : 'st';

  // Format weekly data for the Recharts chart
  const chartData = useMemo(() => {
    return article.weeklyData.map((d, idx) => {
      const w = weeks[idx];
      const pct = d.omzet > 0 ? (d.derving / d.omzet) * 100 : 0;
      return {
        weekLabel: w ? `W${w.week}` : `Wk ${idx + 1}`,
        omzet: parseFloat(d.omzet.toFixed(2)),
        derving: parseFloat(d.derving.toFixed(2)),
        salesQty: parseFloat(d.salesQty.toFixed(1)),
        pct: parseFloat(pct.toFixed(1))
      };
    });
  }, [article, weeks]);

  // Aggregate totals
  const totals = useMemo(() => {
    const totalOmzet = article.weeklyData.reduce((sum, d) => sum + d.omzet, 0);
    const totalDerving = article.weeklyData.reduce((sum, d) => sum + d.derving, 0);
    const totalQty = article.weeklyData.reduce((sum, d) => sum + d.salesQty, 0);
    const avgPct = totalOmzet > 0 ? (totalDerving / totalOmzet) * 100 : 0;
    return { totalOmzet, totalDerving, totalQty, avgPct };
  }, [article]);

  // Trend detection algorithms (3 consecutive weeks)
  const consecutiveDervingRise = useMemo(() => {
    const data = article.weeklyData;
    if (data.length < 3) return false;
    const len = data.length;
    return data[len - 1].derving > data[len - 2].derving && data[len - 2].derving > data[len - 3].derving;
  }, [article.weeklyData]);

  const consecutiveSalesDrop = useMemo(() => {
    const data = article.weeklyData;
    if (data.length < 3) return false;
    const len = data.length;
    return data[len - 1].salesQty < data[len - 2].salesQty && data[len - 2].salesQty < data[len - 3].salesQty;
  }, [article.weeklyData]);

  // Conclude order advice recommendation
  const adviceRecommendation = useMemo(() => {
    if (consecutiveDervingRise && consecutiveSalesDrop) {
      return {
        type: 'critical',
        text: 'Bestelhoeveelheid direct verlagen. De afzet daalt terwijl de derving toeneemt.'
      };
    }
    if (consecutiveDervingRise) {
      return {
        type: 'warning',
        text: 'Kritieke dervingsstijging. Controleer houdbaarheidsdata of verhoog kortingsafschrijvingen.'
      };
    }
    if (consecutiveSalesDrop) {
      return {
        type: 'info',
        text: 'Structureel volume-verlies. Overweeg promoties of controleer presentatie in de schappen.'
      };
    }
    return {
      type: 'good',
      text: 'Gezonde trend. De verkoop en derving verhouden zich stabiel over de gevolgde periode.'
    };
  }, [consecutiveDervingRise, consecutiveSalesDrop]);

  return (
    <Card className="border-primary/40 shadow-md mb-4 animate-in fade-in slide-in-from-top-3 duration-300">
      <CardHeader className="py-2.5 px-4 bg-primary/5 flex flex-row items-center justify-between border-b">
        <div>
          <CardTitle className="text-sm font-bold text-primary flex items-center gap-2">
            Details & Trendverloop: {article.omschrijving}
            <span className="text-[10px] font-normal text-muted-foreground">({article.artikelNr} · {article.inhoud})</span>
          </CardTitle>
          <CardDescription className="text-[10px]">
            Wekelijkse analyse van omzet, fysieke afzet en derving over alle geselecteerde periodes
          </CardDescription>
        </div>
        <Button variant="ghost" size="icon" onClick={onClose} className="h-7 w-7 text-muted-foreground hover:text-foreground">
          <X className="h-4 w-4" />
        </Button>
      </CardHeader>
      <CardContent className="p-4 grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left pane: Financial KPI Summaries */}
        <div className="space-y-3 flex flex-col justify-between">
          <div className="grid grid-cols-4 gap-1.5">
            <Card className="p-2 bg-muted/20 border-none shadow-none">
              <span className="text-[8px] uppercase font-bold text-muted-foreground flex items-center gap-0.5">
                <Euro className="h-3 w-3" /> Omzet
              </span>
              <p className="text-xs font-extrabold mt-1">€{totals.totalOmzet.toFixed(0)}</p>
            </Card>
            <Card className="p-2 bg-muted/20 border-none shadow-none">
              <span className="text-[8px] uppercase font-bold text-muted-foreground flex items-center gap-0.5">
                <Package className="h-3 w-3" /> Afzet
              </span>
              <p className="text-xs font-extrabold mt-1">{totals.totalQty.toFixed(0)} {unitSuffix}</p>
            </Card>
            <Card className="p-2 bg-destructive/5 border-none shadow-none">
              <span className="text-[8px] uppercase font-bold text-destructive flex items-center gap-0.5">
                <AlertTriangle className="h-3 w-3" /> Derving
              </span>
              <p className="text-xs font-extrabold text-destructive mt-1">€{totals.totalDerving.toFixed(0)}</p>
            </Card>
            <Card className="p-2 bg-primary/5 border-none shadow-none">
              <span className="text-[8px] uppercase font-bold text-primary flex items-center gap-0.5">
                <Percent className="h-3 w-3" /> Derv %
              </span>
              <p className="text-xs font-extrabold text-primary mt-1">{totals.avgPct.toFixed(1)}%</p>
            </Card>
          </div>

          {/* Active warnings and order advice */}
          <div className="space-y-1.5">
            {consecutiveDervingRise && (
              <Badge variant="destructive" className="w-full justify-start text-[9px] py-1 gap-1">
                <AlertTriangle className="h-3 w-3" /> AL 3 WEKEN STIJGENDE DERVING
              </Badge>
            )}
            {consecutiveSalesDrop && (
              <Badge className="w-full justify-start text-[9px] py-1 gap-1 bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 hover:bg-orange-100">
                <TrendingDown className="h-3 w-3" /> AL 3 WEKEN DALENDE VERKOOP VOLUME
              </Badge>
            )}
            <div className={cn(
              "p-2 rounded border text-[10px] font-semibold leading-relaxed",
              adviceRecommendation.type === 'critical' && "bg-red-50 border-red-200 text-red-900",
              adviceRecommendation.type === 'warning' && "bg-orange-50 border-orange-200 text-orange-900",
              adviceRecommendation.type === 'info' && "bg-blue-50 border-blue-200 text-blue-900",
              adviceRecommendation.type === 'good' && "bg-emerald-50 border-emerald-200 text-emerald-900"
            )}>
              <span className="uppercase text-[8px] block font-bold tracking-wider mb-0.5">Besteladvies / Actie-aanbeveling:</span>
              {adviceRecommendation.text}
            </div>
          </div>

          {/* Transposed exact values table */}
          <div className="border rounded-md overflow-x-auto">
            <table className="w-full text-[10px] whitespace-nowrap">
              <thead className="bg-muted/50">
                <tr className="border-b">
                  <th className="px-2 py-1 text-left font-bold border-r">Metriek</th>
                  {chartData.map((d, idx) => (
                    <th key={idx} className="px-2 py-1 text-center font-bold border-r last:border-r-0">
                      {d.weekLabel}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {/* Row 1: Omzet */}
                <tr className="border-b hover:bg-muted/10">
                  <td className="px-2 py-1 font-bold border-r bg-muted/10">Omzet</td>
                  {chartData.map((d, idx) => (
                    <td key={idx} className="px-2 py-1 text-center font-sans border-r last:border-r-0">
                      €{d.omzet.toFixed(2).replace('.', ',')}
                    </td>
                  ))}
                </tr>
                {/* Row 2: Afzet */}
                <tr className="border-b hover:bg-muted/10">
                  <td className="px-2 py-1 font-bold border-r bg-muted/10">Afzet</td>
                  {chartData.map((d, idx) => (
                    <td key={idx} className="px-2 py-1 text-center font-sans text-muted-foreground border-r last:border-r-0">
                      {d.salesQty} {unitSuffix}
                    </td>
                  ))}
                </tr>
                {/* Row 3: Derving */}
                <tr className="border-b hover:bg-muted/10">
                  <td className="px-2 py-1 font-bold border-r bg-muted/10">Derving</td>
                  {chartData.map((d, idx) => (
                    <td key={idx} className="px-2 py-1 text-center font-sans text-destructive border-r last:border-r-0">
                      €{d.derving.toFixed(2).replace('.', ',')}
                    </td>
                  ))}
                </tr>
                {/* Row 4: Derv % */}
                <tr className="hover:bg-muted/10">
                  <td className="px-2 py-1 font-bold border-r bg-muted/10">Derv %</td>
                  {chartData.map((d, idx) => (
                    <td key={idx} className={cn(
                      "px-2 py-1 text-center font-sans font-bold border-r last:border-r-0",
                      d.pct > 50 ? "text-destructive" : (d.pct > 25 ? "text-orange-600" : "")
                    )}>
                      {d.pct > 0 ? `${d.pct.toFixed(1).replace('.', ',')}%` : '-'}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Right pane: Composed Chart */}
        <div className="lg:col-span-2 space-y-2">
          <div className="flex items-center justify-between text-[10px] font-bold text-muted-foreground px-1">
            <span className="flex items-center gap-1"><TrendingUp className="h-3.5 w-3.5" /> Wekelijkse Trend</span>
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1"><span className="w-3 h-1.5 bg-[#3b82f6] rounded-sm" /> Omzet (€)</div>
              <div className="flex items-center gap-1"><span className="w-3 h-0.5 bg-[#ef4444]" /> Derving (€)</div>
            </div>
          </div>
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                <CartesianGrid stroke="hsl(var(--border))" strokeOpacity={0.7} strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="weekLabel" fontSize={9} tickLine={false} />
                <YAxis yAxisId="left" fontSize={9} axisLine={false} tickLine={false} />
                <YAxis yAxisId="right" orientation="right" fontSize={9} axisLine={false} tickLine={false} tickFormatter={v => `${v}%`} />
                <Tooltip 
                  contentStyle={{ fontSize: '11px', borderRadius: '8px' }}
                  formatter={(v: number, name: string) => {
                    if (name === 'pct') return [`${v.toFixed(1)}%`, 'Derving %'];
                    if (name === 'salesQty') return [`${v} ${unitSuffix}`, 'Afzet volume'];
                    return [`€${v.toFixed(2).replace('.', ',')}`, name === 'derving' ? 'Derving' : 'Omzet'];
                  }}
                />
                <Bar yAxisId="left" dataKey="omzet" fill="#3b82f6" opacity={0.5} radius={[2, 2, 0, 0]} name="omzet" />
                <Line yAxisId="left" type="monotone" dataKey="derving" stroke="#ef4444" strokeWidth={2} dot={{ r: 2 }} name="derving" isAnimationActive={false} />
                <Line yAxisId="right" type="monotone" dataKey="pct" stroke="#f97316" strokeWidth={2} strokeDasharray="3 3" dot={{ r: 2 }} name="pct" isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

      </CardContent>
    </Card>
  );
}