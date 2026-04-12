import { useState, useMemo, useEffect } from 'react';
import { NavBar } from '@/components/NavBar';
import { LogoBanner } from '@/components/LogoBanner';
import { AppMenu } from '@/components/AppMenu';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ChartContainer, ChartTooltip, ChartTooltipContent, ChartLegend, ChartLegendContent } from '@/components/ui/chart';
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, ResponsiveContainer } from 'recharts';
import { BarChart3, Package, Weight, TrendingUp, Trophy } from 'lucide-react';
import { getArticleWeekData, getAvailableArticleWeeks } from '@/lib/article-storage';
import { WeekArticleData, SALE_DAYS, SALE_DAY_LABELS, SaleDay } from '@/lib/article-types';

const DAY_FULL_LABELS: Record<SaleDay, string> = {
  maandag: 'Maandag',
  dinsdag: 'Dinsdag',
  woensdag: 'Woensdag',
  donderdag: 'Donderdag',
  vrijdag: 'Vrijdag',
  zaterdag: 'Zaterdag',
};

// Chart colors - computed values, not CSS variables
const CHART_COLORS = {
  primary: '#2563eb',      // blue-600
  secondary: '#9333ea',    // purple-600
  muted: '#94a3b8',        // slate-400
  accent: '#16a34a',       // green-600
  destructive: '#dc2626',  // red-600
};

function aggregateByDay(data: WeekArticleData | null) {
  const result: { day: string; dayLabel: string; stuks: number; gewicht: number }[] = [];
  if (!data) return result;
  
  for (const day of SALE_DAYS) {
    let stuks = 0;
    let gewicht = 0;
    for (const article of data.articles) {
      const val = article.dagen[day]?.aantal ?? 0;
      if (article.isWeighed) {
        gewicht += val;
      } else {
        stuks += val;
      }
    }
    result.push({
      day,
      dayLabel: DAY_FULL_LABELS[day],
      stuks: Math.round(stuks),
      gewicht: parseFloat(gewicht.toFixed(1)),
    });
  }
  return result;
}

function getTop10Articles(data: WeekArticleData | null, type: 'stuks' | 'gewicht') {
  if (!data) return [];
  
  const filtered = data.articles.filter(a => type === 'gewicht' ? a.isWeighed : !a.isWeighed);
  const sorted = [...filtered].sort((a, b) => b.totaalAantal - a.totaalAantal);
  
  return sorted.slice(0, 10).map(a => ({
    name: a.omschrijving.length > 20 ? a.omschrijving.substring(0, 20) + '...' : a.omschrijving,
    fullName: a.omschrijving,
    value: type === 'gewicht' ? parseFloat(a.totaalAantal.toFixed(1)) : Math.round(a.totaalAantal),
    artikelNr: a.artikelNr,
  }));
}

function getWeekOverWeekData(weeks: { year: number; week: number }[], type: 'stuks' | 'gewicht') {
  const result: { week: string; weekNum: number; value: number }[] = [];
  
  for (const w of weeks.slice(-8)) {
    const data = getArticleWeekData(w.year, w.week);
    if (!data) continue;
    
    let total = 0;
    for (const article of data.articles) {
      if ((type === 'gewicht' && article.isWeighed) || (type === 'stuks' && !article.isWeighed)) {
        total += article.totaalAantal;
      }
    }
    
    result.push({
      week: `W${w.week}`,
      weekNum: w.week,
      value: type === 'gewicht' ? parseFloat(total.toFixed(1)) : Math.round(total),
    });
  }
  
  return result;
}

export default function VerkoopStatistieken() {
  const [selectedWeek, setSelectedWeek] = useState<string>('');
  const [compareWeek, setCompareWeek] = useState<string>('');
  const [weekData, setWeekData] = useState<WeekArticleData | null>(null);
  const [compareData, setCompareData] = useState<WeekArticleData | null>(null);

  const availableWeeks = useMemo(() => getAvailableArticleWeeks(), [weekData]);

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

  const dailyData = useMemo(() => aggregateByDay(weekData), [weekData]);
  const compareDailyData = useMemo(() => aggregateByDay(compareData), [compareData]);
  
  const combinedDailyData = useMemo(() => {
    if (!compareData) return dailyData;
    return dailyData.map((d, i) => ({
      ...d,
      stuks_compare: compareDailyData[i]?.stuks ?? 0,
      gewicht_compare: compareDailyData[i]?.gewicht ?? 0,
    }));
  }, [dailyData, compareDailyData, compareData]);

  const top10Stuks = useMemo(() => getTop10Articles(weekData, 'stuks'), [weekData]);
  const top10Gewicht = useMemo(() => getTop10Articles(weekData, 'gewicht'), [weekData]);
  
  const weekOverWeekStuks = useMemo(() => getWeekOverWeekData(availableWeeks, 'stuks'), [availableWeeks]);
  const weekOverWeekGewicht = useMemo(() => getWeekOverWeekData(availableWeeks, 'gewicht'), [availableWeeks]);

  const chartConfigStuks = {
    stuks: { label: 'Stuks', color: CHART_COLORS.primary },
    stuks_compare: { label: 'Vergelijk', color: CHART_COLORS.muted },
  };

  const chartConfigGewicht = {
    gewicht: { label: 'Gewicht (kg)', color: CHART_COLORS.accent },
    gewicht_compare: { label: 'Vergelijk', color: CHART_COLORS.muted },
  };

  const chartConfigLine = {
    value: { label: 'Totaal', color: CHART_COLORS.primary },
  };

  const chartConfigTop10 = {
    value: { label: 'Aantal', color: CHART_COLORS.primary },
  };

  const hasData = weekData !== null;
  const hasCompare = compareData !== null;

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
        {/* Header Controls */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-primary" />
            <h1 className="text-lg font-semibold">Verkoop Statistieken</h1>
          </div>
          
          {availableWeeks.length > 0 && (
            <Select value={selectedWeek} onValueChange={handleSelectWeek}>
              <SelectTrigger className="w-36 h-8 text-sm">
                <SelectValue placeholder="Kies week" />
              </SelectTrigger>
              <SelectContent>
                {availableWeeks.map(w => {
                  const key = `${w.year}-W${String(w.week).padStart(2, '0')}`;
                  return <SelectItem key={key} value={key}>{w.year} Week {w.week}</SelectItem>;
                })}
              </SelectContent>
            </Select>
          )}
          
          {availableWeeks.length > 1 && selectedWeek && (
            <Select value={compareWeek || 'none'} onValueChange={handleSelectCompare}>
              <SelectTrigger className="w-44 h-8 text-sm">
                <SelectValue placeholder="Vergelijk met..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Geen vergelijking</SelectItem>
                {availableWeeks
                  .filter(w => `${w.year}-W${String(w.week).padStart(2, '0')}` !== selectedWeek)
                  .map(w => {
                    const key = `${w.year}-W${String(w.week).padStart(2, '0')}`;
                    return <SelectItem key={key} value={key}>{w.year} Week {w.week}</SelectItem>;
                  })}
              </SelectContent>
            </Select>
          )}
        </div>

        {!hasData && (
          <Card className="border-dashed">
            <CardContent className="py-12 text-center">
              <BarChart3 className="h-10 w-10 mx-auto mb-4 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">
                Geen verkoopdata beschikbaar. Upload eerst een PDF via de &quot;Verkoop per artikel&quot; pagina.
              </p>
            </CardContent>
          </Card>
        )}

        {hasData && (
          <>
            {/* Daily Bar Charts - Stuks and Gewicht */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Stuks per Dag */}
              <Card>
                <CardHeader className="py-3 pb-2">
                  <CardTitle className="text-sm font-semibold flex items-center gap-2">
                    <Package className="h-4 w-4 text-primary" />
                    Stuks per Dag
                    {weekData && (
                      <span className="text-xs text-muted-foreground font-normal">
                        Week {weekData.week} ({weekData.dateRange})
                      </span>
                    )}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <ChartContainer config={chartConfigStuks} className="h-[280px] w-full">
                    <BarChart data={combinedDailyData} margin={{ top: 10, right: 10, bottom: 20, left: 10 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="dayLabel" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                      <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={45} />
                      <ChartTooltip content={<ChartTooltipContent />} />
                      {hasCompare && (
                        <Bar dataKey="stuks_compare" fill={CHART_COLORS.muted} radius={[4, 4, 0, 0]} name="Vergelijk" />
                      )}
                      <Bar dataKey="stuks" fill={CHART_COLORS.primary} radius={[4, 4, 0, 0]} name="Stuks" />
                      {hasCompare && <ChartLegend content={<ChartLegendContent />} />}
                    </BarChart>
                  </ChartContainer>
                </CardContent>
              </Card>

              {/* Gewicht per Dag */}
              <Card>
                <CardHeader className="py-3 pb-2">
                  <CardTitle className="text-sm font-semibold flex items-center gap-2">
                    <Weight className="h-4 w-4 text-accent" />
                    Gewicht per Dag (kg)
                    {weekData && (
                      <span className="text-xs text-muted-foreground font-normal">
                        Week {weekData.week} ({weekData.dateRange})
                      </span>
                    )}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <ChartContainer config={chartConfigGewicht} className="h-[280px] w-full">
                    <BarChart data={combinedDailyData} margin={{ top: 10, right: 10, bottom: 20, left: 10 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="dayLabel" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                      <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={45} />
                      <ChartTooltip content={<ChartTooltipContent />} />
                      {hasCompare && (
                        <Bar dataKey="gewicht_compare" fill={CHART_COLORS.muted} radius={[4, 4, 0, 0]} name="Vergelijk" />
                      )}
                      <Bar dataKey="gewicht" fill={CHART_COLORS.accent} radius={[4, 4, 0, 0]} name="Gewicht" />
                      {hasCompare && <ChartLegend content={<ChartLegendContent />} />}
                    </BarChart>
                  </ChartContainer>
                </CardContent>
              </Card>
            </div>

            {/* Week over Week Line Charts */}
            {availableWeeks.length > 1 && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Week over Week - Stuks */}
                <Card>
                  <CardHeader className="py-3 pb-2">
                    <CardTitle className="text-sm font-semibold flex items-center gap-2">
                      <TrendingUp className="h-4 w-4 text-primary" />
                      Stuks per Week (laatste 8 weken)
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ChartContainer config={chartConfigLine} className="h-[250px] w-full">
                      <LineChart data={weekOverWeekStuks} margin={{ top: 10, right: 10, bottom: 20, left: 10 }}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="week" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                        <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={50} />
                        <ChartTooltip content={<ChartTooltipContent />} />
                        <Line
                          type="monotone"
                          dataKey="value"
                          stroke={CHART_COLORS.primary}
                          strokeWidth={2}
                          dot={{ fill: CHART_COLORS.primary, r: 4 }}
                          activeDot={{ r: 6 }}
                          name="Totaal stuks"
                        />
                      </LineChart>
                    </ChartContainer>
                  </CardContent>
                </Card>

                {/* Week over Week - Gewicht */}
                <Card>
                  <CardHeader className="py-3 pb-2">
                    <CardTitle className="text-sm font-semibold flex items-center gap-2">
                      <TrendingUp className="h-4 w-4 text-accent" />
                      Gewicht per Week (laatste 8 weken)
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ChartContainer config={chartConfigLine} className="h-[250px] w-full">
                      <LineChart data={weekOverWeekGewicht} margin={{ top: 10, right: 10, bottom: 20, left: 10 }}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="week" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                        <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={50} />
                        <ChartTooltip content={<ChartTooltipContent />} />
                        <Line
                          type="monotone"
                          dataKey="value"
                          stroke={CHART_COLORS.accent}
                          strokeWidth={2}
                          dot={{ fill: CHART_COLORS.accent, r: 4 }}
                          activeDot={{ r: 6 }}
                          name="Totaal kg"
                        />
                      </LineChart>
                    </ChartContainer>
                  </CardContent>
                </Card>
              </div>
            )}

            {/* Top 10 Articles */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Top 10 Stuks */}
              <Card>
                <CardHeader className="py-3 pb-2">
                  <CardTitle className="text-sm font-semibold flex items-center gap-2">
                    <Trophy className="h-4 w-4 text-amber-500" />
                    Top 10 Artikelen (Stuks)
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {top10Stuks.length > 0 ? (
                    <ChartContainer config={chartConfigTop10} className="h-[320px] w-full">
                      <BarChart
                        data={top10Stuks}
                        layout="vertical"
                        margin={{ top: 5, right: 30, bottom: 5, left: 100 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} />
                        <XAxis type="number" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                        <YAxis
                          type="category"
                          dataKey="name"
                          tick={{ fontSize: 10 }}
                          tickLine={false}
                          axisLine={false}
                          width={95}
                        />
                        <ChartTooltip
                          content={({ active, payload }) => {
                            if (active && payload && payload.length) {
                              const data = payload[0].payload;
                              return (
                                <div className="bg-background border rounded-lg shadow-lg p-2 text-xs">
                                  <p className="font-semibold">{data.fullName}</p>
                                  <p className="text-muted-foreground">Art.nr: {data.artikelNr}</p>
                                  <p className="text-primary font-medium">{data.value} stuks</p>
                                </div>
                              );
                            }
                            return null;
                          }}
                        />
                        <Bar dataKey="value" fill={CHART_COLORS.primary} radius={[0, 4, 4, 0]} />
                      </BarChart>
                    </ChartContainer>
                  ) : (
                    <p className="text-sm text-muted-foreground text-center py-8">Geen stuks-artikelen gevonden</p>
                  )}
                </CardContent>
              </Card>

              {/* Top 10 Gewicht */}
              <Card>
                <CardHeader className="py-3 pb-2">
                  <CardTitle className="text-sm font-semibold flex items-center gap-2">
                    <Trophy className="h-4 w-4 text-amber-500" />
                    Top 10 Artikelen (Gewicht)
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {top10Gewicht.length > 0 ? (
                    <ChartContainer config={chartConfigTop10} className="h-[320px] w-full">
                      <BarChart
                        data={top10Gewicht}
                        layout="vertical"
                        margin={{ top: 5, right: 30, bottom: 5, left: 100 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} />
                        <XAxis type="number" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                        <YAxis
                          type="category"
                          dataKey="name"
                          tick={{ fontSize: 10 }}
                          tickLine={false}
                          axisLine={false}
                          width={95}
                        />
                        <ChartTooltip
                          content={({ active, payload }) => {
                            if (active && payload && payload.length) {
                              const data = payload[0].payload;
                              return (
                                <div className="bg-background border rounded-lg shadow-lg p-2 text-xs">
                                  <p className="font-semibold">{data.fullName}</p>
                                  <p className="text-muted-foreground">Art.nr: {data.artikelNr}</p>
                                  <p className="text-accent font-medium">{data.value} kg</p>
                                </div>
                              );
                            }
                            return null;
                          }}
                        />
                        <Bar dataKey="value" fill={CHART_COLORS.accent} radius={[0, 4, 4, 0]} />
                      </BarChart>
                    </ChartContainer>
                  ) : (
                    <p className="text-sm text-muted-foreground text-center py-8">Geen gewicht-artikelen gevonden</p>
                  )}
                </CardContent>
              </Card>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
