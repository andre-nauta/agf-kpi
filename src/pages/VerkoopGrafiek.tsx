import { useState, useMemo } from 'react';
import { NavBar } from '@/components/NavBar';
import { LogoBanner } from '@/components/LogoBanner';
import { AppMenu } from '@/components/AppMenu';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { LineChart, TrendingUp, Package, Weight, BarChart3 } from 'lucide-react';
import {
  Line,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  ComposedChart,
  Tooltip,
  BarChart,
} from 'recharts';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from '@/components/ui/chart';
import { getAvailableArticleWeeks, getArticleWeekData } from '@/lib/article-storage';
import { WeekArticleData } from '@/lib/article-types';

interface WeekSelection {
  key: string;
  year: number;
  week: number;
  selected: boolean;
}

interface WeekTotals {
  weekLabel: string;
  stuks: number;
  gewicht: number;
}

interface TopArticle {
  artikelNr: string;
  omschrijving: string;
  isWeighed: boolean;
  totaal: number;
}

// Colors for charts - computed values instead of CSS variables
const CHART_COLORS = {
  stuks: '#2563eb', // blue-600
  gewicht: '#16a34a', // green-600
  stuksLight: '#3b82f6', // blue-500
  gewichtLight: '#22c55e', // green-500
};

function getWeekLabel(year: number, week: number): string {
  return `${year} W${week}`;
}

export default function VerkoopGrafiek() {
  const availableWeeks = useMemo(() => getAvailableArticleWeeks(), []);
  
  const [weekSelections, setWeekSelections] = useState<WeekSelection[]>(() => {
    // Select last 4 weeks by default
    const lastWeeks = availableWeeks.slice(-4);
    return availableWeeks.map(w => ({
      key: `${w.year}-W${String(w.week).padStart(2, '0')}`,
      year: w.year,
      week: w.week,
      selected: lastWeeks.some(lw => lw.year === w.year && lw.week === w.week),
    }));
  });

  const selectedWeeks = weekSelections.filter(w => w.selected);

  const toggleWeek = (key: string) => {
    setWeekSelections(prev => 
      prev.map(w => w.key === key ? { ...w, selected: !w.selected } : w)
    );
  };

  const selectAll = () => {
    setWeekSelections(prev => prev.map(w => ({ ...w, selected: true })));
  };

  const selectNone = () => {
    setWeekSelections(prev => prev.map(w => ({ ...w, selected: false })));
  };

  // Load data for selected weeks
  const weekDataMap = useMemo(() => {
    const map = new Map<string, WeekArticleData>();
    for (const w of selectedWeeks) {
      const data = getArticleWeekData(w.year, w.week);
      if (data) map.set(w.key, data);
    }
    return map;
  }, [selectedWeeks]);

  // Calculate totals per week for line chart
  const weekTotals: WeekTotals[] = useMemo(() => {
    return selectedWeeks
      .map(w => {
        const data = weekDataMap.get(w.key);
        if (!data) return null;
        
        let stuks = 0;
        let gewicht = 0;
        for (const article of data.articles) {
          if (article.isWeighed) {
            gewicht += article.totaalAantal;
          } else {
            stuks += article.totaalAantal;
          }
        }
        
        return {
          weekLabel: getWeekLabel(w.year, w.week),
          stuks,
          gewicht,
        };
      })
      .filter((t): t is WeekTotals => t !== null);
  }, [selectedWeeks, weekDataMap]);

  // Top 10 articles by stuks (across all selected weeks)
  const topStuks: TopArticle[] = useMemo(() => {
    const articleMap = new Map<string, TopArticle>();
    
    for (const data of weekDataMap.values()) {
      for (const article of data.articles) {
        if (article.isWeighed) continue;
        
        const existing = articleMap.get(article.artikelNr);
        if (existing) {
          existing.totaal += article.totaalAantal;
        } else {
          articleMap.set(article.artikelNr, {
            artikelNr: article.artikelNr,
            omschrijving: article.omschrijving,
            isWeighed: false,
            totaal: article.totaalAantal,
          });
        }
      }
    }
    
    return Array.from(articleMap.values())
      .sort((a, b) => b.totaal - a.totaal)
      .slice(0, 10);
  }, [weekDataMap]);

  // Top 10 articles by gewicht (across all selected weeks)
  const topGewicht: TopArticle[] = useMemo(() => {
    const articleMap = new Map<string, TopArticle>();
    
    for (const data of weekDataMap.values()) {
      for (const article of data.articles) {
        if (!article.isWeighed) continue;
        
        const existing = articleMap.get(article.artikelNr);
        if (existing) {
          existing.totaal += article.totaalAantal;
        } else {
          articleMap.set(article.artikelNr, {
            artikelNr: article.artikelNr,
            omschrijving: article.omschrijving,
            isWeighed: true,
            totaal: article.totaalAantal,
          });
        }
      }
    }
    
    return Array.from(articleMap.values())
      .sort((a, b) => b.totaal - a.totaal)
      .slice(0, 10);
  }, [weekDataMap]);

  const hasData = weekTotals.length > 0;

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <LogoBanner />
        <div className="container mx-auto px-4 py-2 flex items-center justify-between">
          <NavBar />
          <AppMenu />
        </div>
      </header>
      
      <main className="max-w-[1400px] mx-auto p-4 space-y-4">
        {/* Week Selection */}
        <Card>
          <CardHeader className="py-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <LineChart className="h-4 w-4 text-primary" />
                <CardTitle className="text-sm">Weken selecteren</CardTitle>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={selectAll} className="h-7 text-xs">
                  Alles
                </Button>
                <Button variant="outline" size="sm" onClick={selectNone} className="h-7 text-xs">
                  Geen
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-0">
            {availableWeeks.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Geen weekdata beschikbaar. Upload eerst PDF-bestanden op de Verkoop pagina.
              </p>
            ) : (
              <div className="flex flex-wrap gap-3">
                {weekSelections.map(w => (
                  <div key={w.key} className="flex items-center gap-1.5">
                    <Checkbox 
                      id={w.key} 
                      checked={w.selected}
                      onCheckedChange={() => toggleWeek(w.key)}
                    />
                    <Label htmlFor={w.key} className="text-xs cursor-pointer">
                      {w.year} W{w.week}
                    </Label>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {hasData && (
          <>
            {/* Trend Line Chart - Stuks & Gewicht over time */}
            <Card>
              <CardHeader className="py-3">
                <CardTitle className="text-sm flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-primary" />
                  Verkoop Trend per Week
                </CardTitle>
                <CardDescription className="text-xs">
                  Totale stuks en gewicht (kg) per week
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ChartContainer
                  config={{
                    stuks: {
                      label: 'Stuks',
                      color: CHART_COLORS.stuks,
                    },
                    gewicht: {
                      label: 'Gewicht (kg)',
                      color: CHART_COLORS.gewicht,
                    },
                  }}
                  className="h-[300px]"
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart
                      data={weekTotals}
                      margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                      <XAxis 
                        dataKey="weekLabel" 
                        tick={{ fontSize: 11 }}
                        className="text-muted-foreground"
                      />
                      <YAxis 
                        yAxisId="left"
                        tick={{ fontSize: 11 }}
                        className="text-muted-foreground"
                        label={{ value: 'Stuks', angle: -90, position: 'insideLeft', fontSize: 11 }}
                      />
                      <YAxis 
                        yAxisId="right" 
                        orientation="right"
                        tick={{ fontSize: 11 }}
                        className="text-muted-foreground"
                        label={{ value: 'Gewicht (kg)', angle: 90, position: 'insideRight', fontSize: 11 }}
                      />
                      <ChartTooltip content={<ChartTooltipContent />} />
                      <Legend />
                      <Line
                        yAxisId="left"
                        type="monotone"
                        dataKey="stuks"
                        stroke={CHART_COLORS.stuks}
                        strokeWidth={2}
                        dot={{ fill: CHART_COLORS.stuks, r: 4 }}
                        name="Stuks"
                      />
                      <Line
                        yAxisId="right"
                        type="monotone"
                        dataKey="gewicht"
                        stroke={CHART_COLORS.gewicht}
                        strokeWidth={2}
                        dot={{ fill: CHART_COLORS.gewicht, r: 4 }}
                        name="Gewicht (kg)"
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </ChartContainer>
              </CardContent>
            </Card>

            {/* Bar Charts for Top Articles */}
            <div className="grid md:grid-cols-2 gap-4">
              {/* Top 10 Stuks */}
              <Card>
                <CardHeader className="py-3">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <Package className="h-4 w-4 text-primary" />
                    Top 10 Artikelen (Stuks)
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Meest verkochte artikelen in geselecteerde weken
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {topStuks.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-8">
                      Geen stuks-artikelen gevonden
                    </p>
                  ) : (
                    <ChartContainer
                      config={{
                        totaal: {
                          label: 'Totaal stuks',
                          color: CHART_COLORS.stuks,
                        },
                      }}
                      className="h-[350px]"
                    >
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={topStuks}
                          layout="vertical"
                          margin={{ top: 5, right: 30, left: 10, bottom: 5 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" className="stroke-muted" horizontal={false} />
                          <XAxis type="number" tick={{ fontSize: 10 }} />
                          <YAxis 
                            type="category" 
                            dataKey="omschrijving" 
                            tick={{ fontSize: 9 }}
                            width={120}
                            tickFormatter={(value) => value.length > 18 ? value.slice(0, 18) + '...' : value}
                          />
                          <Tooltip
                            formatter={(value: number) => [value.toLocaleString('nl-NL'), 'Stuks']}
                            labelFormatter={(label) => label}
                            contentStyle={{ fontSize: 11 }}
                          />
                          <Bar 
                            dataKey="totaal" 
                            fill={CHART_COLORS.stuks}
                            radius={[0, 4, 4, 0]}
                            name="Stuks"
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </ChartContainer>
                  )}
                </CardContent>
              </Card>

              {/* Top 10 Gewicht */}
              <Card>
                <CardHeader className="py-3">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <Weight className="h-4 w-4 text-primary" />
                    Top 10 Artikelen (Gewicht)
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Meest verkochte gewogen artikelen (kg) in geselecteerde weken
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {topGewicht.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-8">
                      Geen gewogen artikelen gevonden
                    </p>
                  ) : (
                    <ChartContainer
                      config={{
                        totaal: {
                          label: 'Totaal kg',
                          color: CHART_COLORS.gewicht,
                        },
                      }}
                      className="h-[350px]"
                    >
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={topGewicht}
                          layout="vertical"
                          margin={{ top: 5, right: 30, left: 10, bottom: 5 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" className="stroke-muted" horizontal={false} />
                          <XAxis type="number" tick={{ fontSize: 10 }} />
                          <YAxis 
                            type="category" 
                            dataKey="omschrijving" 
                            tick={{ fontSize: 9 }}
                            width={120}
                            tickFormatter={(value) => value.length > 18 ? value.slice(0, 18) + '...' : value}
                          />
                          <Tooltip
                            formatter={(value: number) => [value.toFixed(1) + ' kg', 'Gewicht']}
                            labelFormatter={(label) => label}
                            contentStyle={{ fontSize: 11 }}
                          />
                          <Bar 
                            dataKey="totaal" 
                            fill={CHART_COLORS.gewicht}
                            radius={[0, 4, 4, 0]}
                            name="Gewicht (kg)"
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </ChartContainer>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Summary Stats */}
            <Card>
              <CardHeader className="py-3">
                <CardTitle className="text-sm flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-primary" />
                  Samenvatting
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="text-center p-3 bg-muted/50 rounded-lg">
                    <p className="text-2xl font-bold text-primary">
                      {selectedWeeks.length}
                    </p>
                    <p className="text-xs text-muted-foreground">Weken geselecteerd</p>
                  </div>
                  <div className="text-center p-3 bg-muted/50 rounded-lg">
                    <p className="text-2xl font-bold" style={{ color: CHART_COLORS.stuks }}>
                      {weekTotals.reduce((sum, w) => sum + w.stuks, 0).toLocaleString('nl-NL')}
                    </p>
                    <p className="text-xs text-muted-foreground">Totaal stuks</p>
                  </div>
                  <div className="text-center p-3 bg-muted/50 rounded-lg">
                    <p className="text-2xl font-bold" style={{ color: CHART_COLORS.gewicht }}>
                      {weekTotals.reduce((sum, w) => sum + w.gewicht, 0).toFixed(1)}
                    </p>
                    <p className="text-xs text-muted-foreground">Totaal gewicht (kg)</p>
                  </div>
                  <div className="text-center p-3 bg-muted/50 rounded-lg">
                    <p className="text-2xl font-bold text-foreground">
                      {topStuks.length + topGewicht.length}
                    </p>
                    <p className="text-xs text-muted-foreground">Unieke artikelen</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </>
        )}

        {!hasData && availableWeeks.length > 0 && (
          <Card className="border-dashed">
            <CardContent className="py-12 text-center">
              <LineChart className="h-8 w-8 mx-auto mb-3 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">
                Selecteer weken hierboven om grafieken te bekijken.
              </p>
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
}
