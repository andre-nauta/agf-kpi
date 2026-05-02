import { useState, useMemo, useEffect } from 'react';
import { NavBar } from '@/components/NavBar';
import { LogoBanner } from '@/components/LogoBanner';
import { AppMenu } from '@/components/AppMenu';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ChartContainer, ChartTooltip, ChartTooltipContent, ChartLegend, ChartLegendContent } from '@/components/ui/chart';
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, ResponsiveContainer } from 'recharts';
import { BarChart3, Package, Weight, TrendingUp, Trophy, Users, ShoppingCart } from 'lucide-react';
import { getArticleWeekData, getAvailableArticleWeeks } from '@/lib/article-storage';
import { getWeekData } from '@/lib/kpi-storage';
import { weekTotals } from '@/lib/kpi-types';
import { WeekArticleData, SALE_DAYS, SALE_DAY_LABELS, SaleDay } from '@/lib/article-types';
import { cn } from '@/lib/utils';

const DAY_FULL_LABELS: Record<SaleDay, string> = {
  maandag: 'Maandag',
  dinsdag: 'Dinsdag',
  woensdag: 'Woensdag',
  donderdag: 'Donderdag',
  vrijdag: 'Vrijdag',
  zaterdag: 'Zaterdag',
};

// Chart colors
const CHART_COLORS = {
  primary: '#2563eb',      // blue-600
  secondary: '#9333ea',    // purple-600
  muted: '#94a3b8',        // slate-400
  accent: '#16a34a',       // green-600
  destructive: '#dc2626',  // red-600
  warning: '#f59e0b',      // amber-500 (voor acties)
};

export default function VerkoopStatistieken() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [selectedWeek, setSelectedWeek] = useState<string>('');
  const [compareWeek, setCompareWeek] = useState<string>('');
  const [weekData, setWeekData] = useState<WeekArticleData | null>(null);
  const [compareData, setCompareData] = useState<WeekArticleData | null>(null);

  const availableWeeks = useMemo(() => getAvailableArticleWeeks().reverse(), [weekData]);

  useEffect(() => {
    const weeks = getAvailableArticleWeeks();
    if (weeks.length > 0 && !selectedWeek) {
      const last = weeks[weeks.length - 1];
      const key = `${last.year}-W${String(last.week).padStart(2, '0')}`;
      setSelectedWeek(key);
      setWeekData(getArticleWeekData(last.year, last.week));
    }
  }, [selectedWeek]);

  const handleSelectWeek = (key: string) => {
    setSelectedWeek(key);
    const [yearStr, weekStr] = key.split('-W');
    setWeekData(getArticleWeekData(parseInt(yearStr), parseInt(weekStr)));
  };

  const handleSelectCompare = (key: string) => {
    if (key === 'none') {
      setCompareWeek('');
      setCompareData(null);
      return;
    }
    setCompareWeek(key);
    const [yearStr, weekStr] = key.split('-W');
    setCompareData(getArticleWeekData(parseInt(yearStr), parseInt(weekStr)));
  };

  const yearWeeksData = useMemo(() => {
    const weeks = getAvailableArticleWeeks().filter(w => w.year === year);
    return weeks.map(w => {
      const art = getArticleWeekData(w.year, w.week);
      const kpi = getWeekData(w.year, w.week);
      
      const dayData: Record<string, { stuks: number, gewicht: number, klanten: number }> = {};
      let totalStuks = 0;
      let totalGewicht = 0;
      let totalKlanten = 0;

      for (const day of SALE_DAYS) {
        let s = 0, g = 0;
        if (art) {
          for (const a of art.articles) {
            const val = a.dagen[day]?.aantal ?? 0;
            if (a.isWeighed) g += val; else s += val;
          }
        }
        const k = kpi.days[day]?.klanten ?? 0;
        dayData[day] = { stuks: s, gewicht: g, klanten: k };
        totalStuks += s;
        totalGewicht += g;
        totalKlanten += k;
      }

      return {
        week: w.week,
        days: dayData,
        totalStuks,
        totalGewicht,
        totalKlanten
      };
    }).sort((a, b) => a.week - b.week);
  }, [year, availableWeeks]);

  const stats = useMemo(() => {
    const res: Record<string, { stuks: any, gewicht: any }> = {};
    const keys = [...SALE_DAYS, 'total'];

    for (const key of keys) {
      const stuksValues = yearWeeksData.map(w => key === 'total' ? w.totalStuks : w.days[key].stuks).filter(v => v > 0);
      const gewichtValues = yearWeeksData.map(w => key === 'total' ? w.totalGewicht : w.days[key].gewicht).filter(v => v > 0);
      
      res[key] = {
        stuks: stuksValues.length > 0 ? {
          min: Math.min(...stuksValues),
          max: Math.max(...stuksValues),
          avg: stuksValues.reduce((a, b) => a + b, 0) / stuksValues.length
        } : { min: 0, max: 0, avg: 0 },
        gewicht: gewichtValues.length > 0 ? {
          min: Math.min(...gewichtValues),
          max: Math.max(...gewichtValues),
          avg: gewichtValues.reduce((a, b) => a + b, 0) / gewichtValues.length
        } : { min: 0, max: 0, avg: 0 }
      };
    }
    return res;
  }, [yearWeeksData]);

  const getHeatColor = (val: number, type: 'stuks' | 'gewicht', key: string) => {
    if (val <= 0) return '';
    const s = stats[key]?.[type];
    if (!s || s.avg === 0) return '';

    if (val < s.avg) {
      const range = s.avg - s.min;
      const intensity = range > 0 ? (s.avg - val) / range : 0;
      const gb = Math.round(255 - 135 * intensity);
      return `rgb(255, ${gb}, ${gb})`;
    } else if (val > s.avg) {
      const range = s.max - s.avg;
      const intensity = range > 0 ? (val - s.avg) / range : 0;
      const rb = Math.round(255 - 135 * intensity);
      return `rgb(${rb}, 255, ${rb})`;
    }
    return '';
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <LogoBanner />
        <div className="container mx-auto px-4 py-2 flex items-center justify-between">
          <NavBar />
          <AppMenu />
        </div>
      </header>

      <main className="max-w-[1400px] mx-auto p-4 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-primary" />
            <h1 className="text-lg font-semibold">Verkoop Statistieken</h1>
          </div>
          
          <Select value={String(year)} onValueChange={v => setYear(Number(v))}>
            <SelectTrigger className="w-24 h-8 text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[year - 1, year, year + 1].map(y => (
                <SelectItem key={y} value={String(y)}>{y}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {yearWeeksData.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="py-12 text-center text-muted-foreground">
              Geen data beschikbaar voor {year}.
            </CardContent>
          </Card>
        ) : (
          <>
            {/* Heat-map Tables */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              <Card>
                <CardHeader className="py-3">
                  <CardTitle className="text-sm font-semibold flex items-center gap-2">
                    <Package className="h-4 w-4 text-primary" /> Verkoop Stuks (Heat-map)
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-0 overflow-auto">
                  <table className="w-full text-[10px] border-collapse">
                    <thead>
                      <tr className="bg-muted/50 border-b">
                        <th className="px-2 py-1 text-left">Wk</th>
                        {SALE_DAYS.map(d => <th key={d} className="px-1 py-1 text-center">{SALE_DAY_LABELS[d]}</th>)}
                        <th className="px-1 py-1 text-center font-bold">Totaal</th>
                      </tr>
                    </thead>
                    <tbody>
                      {yearWeeksData.map(w => (
                        <tr key={w.week} className="border-b">
                          <td className="px-2 py-1 font-medium">{w.week}</td>
                          {SALE_DAYS.map(d => (
                            <td key={d} className="px-1 py-1 text-center tabular-nums" style={{ backgroundColor: getHeatColor(w.days[d].stuks, 'stuks', d) }}>
                              {w.days[d].stuks > 0 ? Math.round(w.days[d].stuks) : '-'}
                            </td>
                          ))}
                          <td className="px-1 py-1 text-center font-bold tabular-nums" style={{ backgroundColor: getHeatColor(w.totalStuks, 'stuks', 'total') }}>
                            {Math.round(w.totalStuks)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="py-3">
                  <CardTitle className="text-sm font-semibold flex items-center gap-2">
                    <Weight className="h-4 w-4 text-accent" /> Verkoop Gewicht (Heat-map)
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-0 overflow-auto">
                  <table className="w-full text-[10px] border-collapse">
                    <thead>
                      <tr className="bg-muted/50 border-b">
                        <th className="px-2 py-1 text-left">Wk</th>
                        {SALE_DAYS.map(d => <th key={d} className="px-1 py-1 text-center">{SALE_DAY_LABELS[d]}</th>)}
                        <th className="px-1 py-1 text-center font-bold">Totaal</th>
                      </tr>
                    </thead>
                    <tbody>
                      {yearWeeksData.map(w => (
                        <tr key={w.week} className="border-b">
                          <td className="px-2 py-1 font-medium">{w.week}</td>
                          {SALE_DAYS.map(d => (
                            <td key={d} className="px-1 py-1 text-center tabular-nums" style={{ backgroundColor: getHeatColor(w.days[d].gewicht, 'gewicht', d) }}>
                              {w.days[d].gewicht > 0 ? w.days[d].gewicht.toFixed(1) : '-'}
                            </td>
                          ))}
                          <td className="px-1 py-1 text-center font-bold tabular-nums" style={{ backgroundColor: getHeatColor(w.totalGewicht, 'gewicht', 'total') }}>
                            {w.totalGewicht.toFixed(1)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
            </div>

            {/* Customer Average Purchase Table */}
            <Card>
              <CardHeader className="py-3">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Users className="h-4 w-4 text-primary" /> Gemiddelde aankoop per klant
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0 overflow-auto">
                <table className="w-full text-[10px] border-collapse">
                  <thead>
                    <tr className="bg-muted/50 border-b">
                      <th className="px-2 py-1 text-left" rowSpan={2}>Wk</th>
                      {SALE_DAYS.map(d => (
                        <th key={d} className="px-1 py-1 text-center border-l" colSpan={2}>{SALE_DAY_LABELS[d]}</th>
                      ))}
                      <th className="px-1 py-1 text-center border-l font-bold" colSpan={2}>Totaal</th>
                    </tr>
                    <tr className="bg-muted/30 border-b text-[8px]">
                      {SALE_DAYS.map(d => (
                        <React.Fragment key={d}>
                          <th className="px-0.5 py-0.5 text-center border-l">St</th>
                          <th className="px-0.5 py-0.5 text-center">Kg</th>
                        </React.Fragment>
                      ))}
                      <th className="px-0.5 py-0.5 text-center border-l font-bold">St</th>
                      <th className="px-0.5 py-0.5 text-center font-bold">Kg</th>
                    </tr>
                  </thead>
                  <tbody>
                    {yearWeeksData.map(w => (
                      <tr key={w.week} className="border-b hover:bg-muted/20">
                        <td className="px-2 py-1 font-medium">{w.week}</td>
                        {SALE_DAYS.map(d => {
                          const k = w.days[d].klanten;
                          return (
                            <React.Fragment key={d}>
                              <td className="px-1 py-1 text-center tabular-nums border-l">
                                {k > 0 ? (w.days[d].stuks / k).toFixed(2) : '-'}
                              </td>
                              <td className="px-1 py-1 text-center tabular-nums text-muted-foreground">
                                {k > 0 ? (w.days[d].gewicht / k).toFixed(2) : '-'}
                              </td>
                            </React.Fragment>
                          );
                        })}
                        <td className="px-1 py-1 text-center font-bold tabular-nums border-l">
                          {w.totalKlanten > 0 ? (w.totalStuks / w.totalKlanten).toFixed(2) : '-'}
                        </td>
                        <td className="px-1 py-1 text-center font-bold tabular-nums text-muted-foreground">
                          {w.totalKlanten > 0 ? (w.totalGewicht / w.totalKlanten).toFixed(2) : '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </>
        )}
      </main>
    </div>
  );
}

import React from 'react';