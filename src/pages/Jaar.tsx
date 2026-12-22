import { useState, useMemo } from 'react';
import { getWeeksInYear, weekTotals, calcBesteding, DAYS } from '@/lib/kpi-types';
import { getWeekData, getAvailableYears } from '@/lib/kpi-storage';
import { Header } from '@/components/Header';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { GitCompareArrows, Calendar, Euro, Users, ShoppingCart, AlertTriangle, Percent } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getDateFromWeekAndDay } from '@/lib/weather-service';
import { getWeatherForDate } from '@/lib/weather-storage';
import { getTemperatureColor } from '@/lib/weather-colors-storage';

type KpiType = 'omzet' | 'klanten' | 'besteding' | 'dervingEuro' | 'dervingPct';

const TAB_CONFIG: Record<KpiType, { label: string; icon: typeof Euro }> = {
  omzet: { label: 'Omzet', icon: Euro },
  klanten: { label: 'Klanten', icon: Users },
  besteding: { label: 'Best.', icon: ShoppingCart },
  dervingEuro: { label: 'Derv. €', icon: AlertTriangle },
  dervingPct: { label: 'Derv. %', icon: Percent },
};

const Jaar = () => {
  const now = new Date();
  const availableYears = getAvailableYears();
  const yearOptions = availableYears.length > 0 ? availableYears : [now.getFullYear()];
  const [year, setYear] = useState(
    yearOptions.includes(now.getFullYear()) ? now.getFullYear() : yearOptions[yearOptions.length - 1]
  );
  const [activeTab, setActiveTab] = useState<KpiType>('omzet');

  const weeksInYear = useMemo(() => getWeeksInYear(year), [year]);
  const weeksInPrevYear = useMemo(() => getWeeksInYear(year - 1), [year]);
  const maxWeeks = Math.max(weeksInYear, weeksInPrevYear, 52);

  const rows = useMemo(() => {
    const result: Array<{
      week: number;
      prevOmzet: number; currOmzet: number;
      prevKlanten: number; currKlanten: number;
      prevBesteding: number; currBesteding: number;
      prevDervingEuro: number; currDervingEuro: number;
      prevDervingPct: number; currDervingPct: number;
    }> = [];

    for (let w = 1; w <= maxWeeks; w++) {
      const curr = getWeekData(year, w);
      const prev = getWeekData(year - 1, w);
      const ct = weekTotals(curr);
      const pt = weekTotals(prev);
      result.push({
        week: w,
        prevOmzet: pt.omzet, currOmzet: ct.omzet,
        prevKlanten: pt.klanten, currKlanten: ct.klanten,
        prevBesteding: pt.besteding, currBesteding: ct.besteding,
        prevDervingEuro: pt.dervingEuro, currDervingEuro: ct.dervingEuro,
        prevDervingPct: pt.dervingPercentage, currDervingPct: ct.dervingPercentage,
      });
    }
    return result;
  }, [year, maxWeeks]);

  const totals = useMemo(() => {
    const t = { prevOmzet: 0, currOmzet: 0, prevKlanten: 0, currKlanten: 0, prevDervingEuro: 0, currDervingEuro: 0, prevDervingPctSum: 0, currDervingPctSum: 0, prevDervingPctCount: 0, currDervingPctCount: 0 };
    for (const r of rows) {
      t.prevOmzet += r.prevOmzet;
      t.currOmzet += r.currOmzet;
      t.prevKlanten += r.prevKlanten;
      t.currKlanten += r.currKlanten;
      t.prevDervingEuro += r.prevDervingEuro;
      t.currDervingEuro += r.currDervingEuro;
      if (r.prevDervingPct > 0) { t.prevDervingPctSum += r.prevDervingPct; t.prevDervingPctCount++; }
      if (r.currDervingPct > 0) { t.currDervingPctSum += r.currDervingPct; t.currDervingPctCount++; }
    }
    return {
      ...t,
      prevBesteding: calcBesteding(t.prevOmzet, t.prevKlanten),
      currBesteding: calcBesteding(t.currOmzet, t.currKlanten),
      prevDervingEuro: t.prevDervingEuro,
      currDervingEuro: t.currDervingEuro,
      prevDervingPct: t.prevDervingPctCount > 0 ? t.prevDervingPctSum / t.prevDervingPctCount : 0,
      currDervingPct: t.currDervingPctCount > 0 ? t.currDervingPctSum / t.currDervingPctCount : 0,
    };
  }, [rows]);

  const fmt = (v: number, type: KpiType) => {
    if (type === 'besteding') return `€${v.toFixed(2)}`;
    if (type === 'omzet') return `€${v.toLocaleString('nl-NL', { minimumFractionDigits: 0 })}`;
    if (type === 'dervingEuro') return `€${Math.round(v).toLocaleString('nl-NL')}`;
    if (type === 'dervingPct') return `${v.toFixed(2)}%`;
    return v.toLocaleString('nl-NL');
  };

  const getValues = (row: typeof rows[0], type: KpiType) => {
    if (type === 'omzet') return { prev: row.prevOmzet, curr: row.currOmzet };
    if (type === 'klanten') return { prev: row.prevKlanten, curr: row.currKlanten };
    if (type === 'dervingEuro') return { prev: row.prevDervingEuro, curr: row.currDervingEuro };
    if (type === 'dervingPct') return { prev: row.prevDervingPct, curr: row.currDervingPct };
    return { prev: row.prevBesteding, curr: row.currBesteding };
  };

  const getTotals = (type: KpiType) => {
    if (type === 'omzet') return { prev: totals.prevOmzet, curr: totals.currOmzet };
    if (type === 'klanten') return { prev: totals.prevKlanten, curr: totals.currKlanten };
    if (type === 'dervingEuro') return { prev: totals.prevDervingEuro, curr: totals.currDervingEuro };
    if (type === 'dervingPct') return { prev: totals.prevDervingPct, curr: totals.currDervingPct };
    return { prev: totals.prevBesteding, curr: totals.currBesteding };
  };

  const getWeatherBar = (yr: number, wk: number) => {
    const temps: (number | null)[] = [];
    for (const day of DAYS) {
      const date = getDateFromWeekAndDay(yr, wk, day);
      const w = getWeatherForDate(date);
      const temp = w && !isNaN(w.maxTemp) ? w.maxTemp : null;
      temps.push(temp);
    }
    return temps;
  };

  const renderWeatherCell = (yr: number, wk: number) => {
    const temps = getWeatherBar(yr, wk);
    return (
      <td className="py-0 px-0.5">
        <div className="flex items-stretch h-[12px] w-[26px] mx-auto gap-0 overflow-hidden">
          {temps.map((temp, idx) => {
            const color = temp !== null ? getTemperatureColor(temp) : 'rgba(0,0,0,0.06)';
            return (
              <div key={idx} className="w-[5px] h-full" style={{ backgroundColor: color }} />
            );
          })}
        </div>
      </td>
    );
  };

  const renderTable = (type: KpiType) => {
    const t = getTotals(type);
    const totalDiff = t.curr - t.prev;
    const totalIndex = t.prev !== 0 ? (t.curr / t.prev) * 100 : 0;
    const isWaste = type === 'dervingEuro' || type === 'dervingPct';
    const TabIcon = TAB_CONFIG[type].icon;

    return (
      <Card className="border shadow-sm overflow-hidden">
        <CardHeader className="py-2 px-3 bg-muted/5 border-b">
          <CardTitle className="text-xs font-bold flex items-center gap-1.5 uppercase tracking-wider">
            <TabIcon className="h-3.5 w-3.5 text-primary" /> {TAB_CONFIG[type].label} {year} vs {year - 1}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-[10px] font-sans border-collapse table-fixed" style={{ borderSpacing: 0 }}>
              <thead>
                <tr className="border-b bg-muted/50 h-[24px]">
                  <th className="px-1 text-center font-bold border-r w-8">Wk</th>
                  <th className="px-1 text-right font-semibold w-16">{year - 1}</th>
                  <th className="px-1 text-right font-semibold w-16">{year}</th>
                  <th className="px-1 text-right font-semibold w-16">Verschil</th>
                  <th className="px-1 text-right font-semibold w-14">Index</th>
                  <th className="px-0.5 text-center font-semibold w-[32px]" title={`Weersomstandigheden ${year - 1} (Ma t/m Za)`}>W. {String(year - 1).slice(2)}</th>
                  <th className="px-0.5 text-center font-semibold w-[32px]" title="Weersomstandigheden (Ma t/m Za)">Weer</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const { prev, curr } = getValues(row, type);
                  const diff = curr - prev;
                  const index = prev !== 0 ? (curr / prev) * 100 : 0;
                  const hasData = prev !== 0 || curr !== 0;

                  return (
                    <tr key={row.week} className="border-b h-[12px]">
                      <td className="px-1 text-center font-bold border-r tabular-nums leading-[12px]">{row.week}</td>
                      <td className="px-1 text-right leading-[12px] text-muted-foreground">{hasData ? fmt(prev, type) : '-'}</td>
                      <td className="px-1 text-right leading-[12px] font-medium">{hasData ? fmt(curr, type) : '-'}</td>
                      <td className={cn(
                        "px-1 text-right leading-[12px] font-semibold",
                        isWaste
                          ? (diff > 0 ? 'text-red-600' : diff < 0 ? 'text-emerald-600' : '')
                          : (diff > 0 ? 'text-emerald-600' : diff < 0 ? 'text-red-600' : '')
                      )}>
                        {hasData ? (diff > 0 ? '+' : '') + fmt(diff, type) : '-'}
                      </td>
                      <td className={cn(
                        "px-1 text-right leading-[12px]",
                        isWaste
                          ? (index > 100 ? 'text-red-600' : index > 0 && index < 100 ? 'text-emerald-600' : '')
                          : (index > 100 ? 'text-emerald-600' : index > 0 && index < 100 ? 'text-red-600' : '')
                      )}>
                        {hasData && prev !== 0 ? index.toFixed(1) : '-'}
                      </td>
                      {renderWeatherCell(year - 1, row.week)}
                      {renderWeatherCell(year, row.week)}
                    </tr>
                  );
                })}
                <tr className="border-t-2 bg-muted/50 font-bold h-[24px]">
                  <td className="px-1 text-center border-r leading-[24px]">Totaal</td>
                  <td className="px-1 text-right leading-[24px]">{fmt(t.prev, type)}</td>
                  <td className="px-1 text-right leading-[24px]">{fmt(t.curr, type)}</td>
                  <td className={cn(
                    "px-1 text-right leading-[24px]",
                    isWaste
                      ? (totalDiff > 0 ? 'text-red-600' : totalDiff < 0 ? 'text-emerald-600' : '')
                      : (totalDiff > 0 ? 'text-emerald-600' : totalDiff < 0 ? 'text-red-600' : '')
                  )}>
                    {(totalDiff > 0 ? '+' : '') + fmt(totalDiff, type)}
                  </td>
                  <td className={cn(
                    "px-1 text-right leading-[24px]",
                    isWaste
                      ? (totalIndex > 100 ? 'text-red-600' : totalIndex > 0 && totalIndex < 100 ? 'text-emerald-600' : '')
                      : (totalIndex > 100 ? 'text-emerald-600' : totalIndex > 0 && totalIndex < 100 ? 'text-red-600' : '')
                  )}>
                    {t.prev !== 0 ? totalIndex.toFixed(1) : '-'}
                  </td>
                  <td></td>
                  <td></td>
                </tr>
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main className="container mx-auto px-2 sm:px-4 py-4 space-y-4">
        {/* Titel + tabs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-2">
          <div className="flex items-center gap-2">
            <GitCompareArrows className="h-5 w-5 text-primary" />
            <h1 className="text-base font-black">Jaarvergelijking</h1>
          </div>

          <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as KpiType)} className="w-full sm:w-auto">
            <TabsList className="flex h-8 p-0.5 w-full sm:w-auto">
              {(Object.keys(TAB_CONFIG) as KpiType[]).map((k) => {
                const Icon = TAB_CONFIG[k].icon;
                return (
                  <TabsTrigger
                    key={k}
                    value={k}
                    className="flex-1 text-[10px] sm:text-[11px] font-bold uppercase gap-1 px-1 sm:px-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" /> {TAB_CONFIG[k].label}
                  </TabsTrigger>
                );
              })}
            </TabsList>
          </Tabs>
        </div>

        {/* Controlebalk zoals /omzet */}
        <div className="flex flex-wrap items-center gap-6 px-1">
          <div className="flex items-center gap-2 bg-white px-3 py-1 rounded-md border shadow-sm h-[34px]">
            <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="text-[10px] font-bold uppercase text-muted-foreground mr-1">Jaar:</span>
            <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
              <SelectTrigger className="h-7 w-[70px] text-xs font-bold border-none shadow-none focus:ring-0">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {yearOptions.map((y) => (
                  <SelectItem key={y} value={String(y)}>{y}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="text-xs text-muted-foreground">Weekcijfers van {year} naast {year - 1}</div>
        </div>

        {renderTable(activeTab)}
      </main>
    </div>
  );
};

export default Jaar;
