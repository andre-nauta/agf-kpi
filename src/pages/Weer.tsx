import { useEffect, useMemo, useState } from 'react';
import { AppMenu } from '@/components/AppMenu';
import { NavBar } from '@/components/NavBar';
import { LogoBanner } from '@/components/LogoBanner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Cloud, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { DAYS, DAY_LABELS, Day } from '@/lib/kpi-types';
import { getWeekData } from '@/lib/kpi-storage';
import {
  fetchWeatherForDates,
  getDateFromWeekAndDay,
  getIsoYearWeek,
} from '@/lib/weather-service';
import {
  getAllWeather,
  mergeWeather,
} from '@/lib/weather-storage';
import { WeatherMap, WMO_DESCRIPTIONS } from '@/lib/weather-types';
import { repairWeekLabels, countMislabeledWeeks } from '@/lib/week-label-repair';

interface RowInfo {
  date: string;
  year: number;
  week: number;
  day: Day;
  omzet: number;
}

function collectDaysWithOmzet(): RowInfo[] {
  const raw = localStorage.getItem('kpi-data');
  if (!raw) return [];
  let parsed: Record<string, any> = {};
  try { parsed = JSON.parse(raw); } catch { return []; }
  const rows: RowInfo[] = [];
  for (const key of Object.keys(parsed)) {
    const wk = parsed[key];
    if (!wk || typeof wk.year !== 'number' || typeof wk.week !== 'number') continue;
    const wd = getWeekData(wk.year, wk.week);
    for (const day of DAYS) {
      const omzet = wd.days[day]?.omzet || 0;
      if (omzet > 0) {
        rows.push({
          date: getDateFromWeekAndDay(wk.year, wk.week, day),
          year: wk.year,
          week: wk.week,
          day,
          omzet,
        });
      }
    }
  }
  // Dedupe per datum: sommige weken zijn in storage verkeerd gelabeld
  // (bv. 2025 W53..W65 die feitelijk 2026 W1..W13 zijn). Kies per datum
  // de rij waarvan (year, week) overeenkomt met de canonieke ISO-week.
  const byDate = new Map<string, RowInfo>();
  for (const r of rows) {
    const iso = getIsoYearWeek(r.date);
    const isCanonical = iso.year === r.year && iso.week === r.week;
    const existing = byDate.get(r.date);
    if (!existing) {
      byDate.set(r.date, r);
    } else {
      const existingIso = getIsoYearWeek(existing.date);
      const existingCanonical =
        existingIso.year === existing.year && existingIso.week === existing.week;
      if (isCanonical && !existingCanonical) byDate.set(r.date, r);
    }
  }
  const out = Array.from(byDate.values());
  out.sort((a, b) => a.date.localeCompare(b.date));
  return out;
}

const Weer = () => {
  const [weather, setWeather] = useState<WeatherMap>({});
  const [loading, setLoading] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => { setWeather(getAllWeather()); }, [tick]);

  const rows = useMemo(() => collectDaysWithOmzet(), [tick]);

  const missingDates = useMemo(
    () => rows.filter(r => !weather[r.date]).map(r => r.date),
    [rows, weather],
  );

  const mislabeled = useMemo(() => countMislabeledWeeks(), [tick]);

  const handleRepair = () => {
    if (!mislabeled) {
      toast.info('Geen verkeerd gelabelde weken gevonden.');
      return;
    }
    if (!confirm(
      `Er zijn ${mislabeled} weken met een fout (jaar, week) label ` +
      `(bv. 2025 W53..W65 die feitelijk 2026 W1..W13 zijn).\n\n` +
      `Hernoemen naar canoniek ISO label. Bij dubbele entries wordt de foutieve ` +
      `verwijderd. Doorgaan?`
    )) return;
    const r = repairWeekLabels();
    toast.success(
      `Reparatie klaar: ${r.renamed} hernoemd, ${r.droppedDuplicate} duplicaten verwijderd.`
    );
    setTick(t => t + 1);
  };

  const handleFetchMissing = async () => {
    if (!missingDates.length) {
      toast.info('Geen ontbrekende datums — alles is al opgehaald.');
      return;
    }
    setLoading(true);
    try {
      const map = await fetchWeatherForDates(missingDates);
      const added = mergeWeather(map);
      toast.success(`${added} nieuwe dagen opgehaald van Open-Meteo.`);
      setTick(t => t + 1);
    } catch (err: any) {
      toast.error(err?.message || 'Ophalen mislukt');
    } finally {
      setLoading(false);
    }
  };

  const handleFetchAll = async () => {
    if (!rows.length) {
      toast.info('Geen omzetdagen om weerdata voor op te halen.');
      return;
    }
    setLoading(true);
    try {
      const map = await fetchWeatherForDates(rows.map(r => r.date));
      mergeWeather(map);
      toast.success(`Weerdata ververst (${Object.keys(map).length} dagen).`);
      setTick(t => t + 1);
    } catch (err: any) {
      toast.error(err?.message || 'Ophalen mislukt');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur">
        <div className="container mx-auto px-3 py-2 flex items-center justify-between gap-2">
          <NavBar />
          <AppMenu />
        </div>
      </header>
      <main className="container mx-auto px-3 py-3 space-y-3">
        <LogoBanner />
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Cloud className="h-4 w-4" /> Weerdata Barendrecht
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Button size="sm" onClick={handleFetchMissing} disabled={loading}>
                <RefreshCw className={`h-3.5 w-3.5 mr-1 ${loading ? 'animate-spin' : ''}`} />
                Ontbrekende ophalen ({missingDates.length})
              </Button>
              <Button size="sm" variant="outline" onClick={handleFetchAll} disabled={loading}>
                Alles verversen ({rows.length})
              </Button>
              <Button
                size="sm"
                variant={mislabeled ? 'destructive' : 'outline'}
                onClick={handleRepair}
                disabled={loading}
              >
                Repareer week-labels ({mislabeled})
              </Button>
              <span className="text-muted-foreground">
                Opgeslagen: {Object.keys(weather).length} dagen
              </span>
            </div>

            <div className="overflow-auto border rounded-md">
              <table className="w-full text-xs">
                <thead className="bg-muted/50 sticky top-0">
                  <tr className="text-left">
                    <th className="px-2 py-1.5 font-medium">Datum</th>
                    <th className="px-2 py-1.5 font-medium">Jr/Wk</th>
                    <th className="px-2 py-1.5 font-medium">Dag</th>
                    <th className="px-2 py-1.5 font-medium text-right">Omzet</th>
                    <th className="px-2 py-1.5 font-medium text-right">Max °C</th>
                    <th className="px-2 py-1.5 font-medium text-right">Neerslag mm</th>
                    <th className="px-2 py-1.5 font-medium text-right">WMO</th>
                    <th className="px-2 py-1.5 font-medium">Weer</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(r => {
                    const w = weather[r.date];
                    return (
                      <tr key={r.date} className="border-t border-border/50">
                        <td className="px-2 py-1 font-mono">{r.date}</td>
                        <td className="px-2 py-1 text-muted-foreground">{r.year} W{r.week}</td>
                        <td className="px-2 py-1">{DAY_LABELS[r.day]}</td>
                        <td className="px-2 py-1 text-right tabular-nums">
                          {(r.omzet / 1000).toFixed(1)}k
                        </td>
                        <td className="px-2 py-1 text-right tabular-nums">
                          {w ? w.maxTemp.toFixed(1) : '—'}
                        </td>
                        <td className="px-2 py-1 text-right tabular-nums">
                          {w ? w.precipitation.toFixed(1) : '—'}
                        </td>
                        <td className="px-2 py-1 text-right tabular-nums">
                          {w ? w.wmoCode : '—'}
                        </td>
                        <td className="px-2 py-1">
                          {w ? WMO_DESCRIPTIONS[w.wmoCode] || 'Onbekend' : '—'}
                        </td>
                      </tr>
                    );
                  })}
                  {!rows.length && (
                    <tr>
                      <td colSpan={8} className="px-2 py-4 text-center text-muted-foreground">
                        Nog geen omzetdagen gevonden.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
};

export default Weer;