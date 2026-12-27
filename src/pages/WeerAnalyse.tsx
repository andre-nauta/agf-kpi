import { useMemo, useState } from 'react';
import { Header } from '@/components/Header';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import {
  ResponsiveContainer, ScatterChart, Scatter, XAxis, YAxis, ZAxis, CartesianGrid, Tooltip,
  BarChart, Bar, LabelList, Cell,
} from 'recharts';
import { DAYS, DAY_LABELS, Day } from '@/lib/kpi-types';
import { getWeekData } from '@/lib/kpi-storage';
import { getAllWeather } from '@/lib/weather-storage';
import { getDateFromWeekAndDay } from '@/lib/weather-service';
import { getWmoDetails } from '@/lib/weather-wmo-storage';
import { getTemperatureColor, getContrastColor } from '@/lib/weather-colors-storage';
import { getArticleWeekData } from '@/lib/article-storage';
import { useArticleMetaFile } from '@/lib/use-article-meta';
import { Thermometer, TrendingUp, TrendingDown, Sun } from 'lucide-react';

type Metric = 'omzet' | 'klanten' | 'besteding';
type Agg = 'day' | 'week';

interface DayPoint {
  date: string;
  year: number;
  week: number;
  day: Day;
  omzet: number;
  klanten: number;
  besteding: number;
  temp: number;
  precip: number;
  wmo: number;
}

const METRIC_LABEL: Record<Metric, string> = {
  omzet: 'Omzet (€)',
  klanten: 'Klanten',
  besteding: 'Besteding (€/klant)',
};

function seasonOf(date: string): 'lente' | 'zomer' | 'herfst' | 'winter' {
  const m = Number(date.slice(5, 7));
  if (m >= 3 && m <= 5) return 'lente';
  if (m >= 6 && m <= 8) return 'zomer';
  if (m >= 9 && m <= 11) return 'herfst';
  return 'winter';
}

function fmtVal(v: number, m: Metric): string {
  if (m === 'omzet') return `${(v / 1000).toFixed(1)}k`;
  if (m === 'klanten') return Math.round(v).toLocaleString('nl-NL');
  return `€${v.toFixed(2)}`;
}

function collectDayPoints(): DayPoint[] {
  const weather = getAllWeather();
  const raw = localStorage.getItem('kpi-data');
  if (!raw) return [];
  let parsed: Record<string, any> = {};
  try { parsed = JSON.parse(raw); } catch { return []; }
  const rows: DayPoint[] = [];
  for (const key of Object.keys(parsed)) {
    const wk = parsed[key];
    if (!wk || typeof wk.year !== 'number' || typeof wk.week !== 'number') continue;
    const wd = getWeekData(wk.year, wk.week);
    for (const day of DAYS) {
      const d = wd.days[day];
      if (!d || !d.omzet || d.omzet <= 0) continue;
      const date = getDateFromWeekAndDay(wk.year, wk.week, day);
      const w = weather[date];
      if (!w || isNaN(w.maxTemp)) continue;
      const besteding = d.klanten > 0 ? d.omzet / d.klanten : 0;
      rows.push({
        date, year: wk.year, week: wk.week, day,
        omzet: d.omzet, klanten: d.klanten, besteding,
        temp: w.maxTemp, precip: w.precipitation, wmo: w.wmoCode,
      });
    }
  }
  return rows;
}

function aggregateByWeek(points: DayPoint[]): DayPoint[] {
  const map = new Map<string, DayPoint[]>();
  for (const p of points) {
    const k = `${p.year}-W${p.week}`;
    if (!map.has(k)) map.set(k, []);
    map.get(k)!.push(p);
  }
  const out: DayPoint[] = [];
  for (const [k, arr] of map) {
    const omzet = arr.reduce((s, x) => s + x.omzet, 0);
    const klanten = arr.reduce((s, x) => s + x.klanten, 0);
    const temp = arr.reduce((s, x) => s + x.temp, 0) / arr.length;
    const precip = arr.reduce((s, x) => s + x.precip, 0);
    // dominant wmo = mode
    const wcount = new Map<number, number>();
    for (const x of arr) wcount.set(x.wmo, (wcount.get(x.wmo) || 0) + 1);
    const wmo = [...wcount.entries()].sort((a, b) => b[1] - a[1])[0][0];
    out.push({
      date: arr[0].date, year: arr[0].year, week: arr[0].week, day: arr[0].day,
      omzet, klanten, besteding: klanten > 0 ? omzet / klanten : 0,
      temp, precip, wmo,
    });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

function buildBuckets(points: DayPoint[], metric: Metric) {
  const buckets = [
    { key: '<5', min: -50, max: 5 },
    { key: '5–10', min: 5, max: 10 },
    { key: '10–15', min: 10, max: 15 },
    { key: '15–20', min: 15, max: 20 },
    { key: '20–25', min: 20, max: 25 },
    { key: '25–30', min: 25, max: 30 },
    { key: '30+', min: 30, max: 100 },
  ];
  return buckets.map(b => {
    const inB = points.filter(p => p.temp >= b.min && p.temp < b.max);
    const avg = inB.length ? inB.reduce((s, p) => s + p[metric], 0) / inB.length : 0;
    const midTemp = Math.min(35, Math.max(-10, (b.min + Math.min(b.max, 35)) / 2));
    return { bucket: b.key, avg, n: inB.length, midTemp };
  });
}

function buildWmoStats(points: DayPoint[], metric: Metric) {
  const map = new Map<number, DayPoint[]>();
  for (const p of points) {
    if (!map.has(p.wmo)) map.set(p.wmo, []);
    map.get(p.wmo)!.push(p);
  }
  const out = [...map.entries()].map(([wmo, arr]) => {
    const avg = arr.reduce((s, p) => s + p[metric], 0) / arr.length;
    const details = getWmoDetails(wmo);
    return { wmo, label: details?.description || `WMO ${wmo}`, avg, n: arr.length };
  });
  return out.sort((a, b) => b.avg - a.avg);
}

function ScatterTip({ active, payload, metric }: any) {
  if (!active || !payload?.length) return null;
  const p: DayPoint = payload[0].payload;
  const details = getWmoDetails(p.wmo);
  return (
    <div className="bg-popover border rounded-md px-2 py-1.5 text-[11px] shadow-md">
      <div className="font-sans font-semibold">{p.date}</div>
      <div className="text-muted-foreground">
        {p.year} W{p.week} · {DAY_LABELS[p.day]}
      </div>
      <div className="mt-1">
        <span className="font-semibold">{p.temp.toFixed(1)}°</span>
        {' · '}
        <span>{details?.description || `WMO ${p.wmo}`}</span>
      </div>
      <div>{METRIC_LABEL[metric]}: <span className="font-semibold">{fmtVal(p[metric], metric)}</span></div>
    </div>
  );
}

/* --------- Article temperature analysis --------- */

interface ArticleTempStat {
  artikelNr: string;
  naam: string;
  bestelgroep?: string;
  coldAvg: number;    // avg pieces/kg sold per day when temp < COLD_MAX
  warmAvg: number;    // avg when temp >= WARM_MIN
  ratio: number;      // warmAvg / coldAvg
  totaal: number;
  coldN: number;
  warmN: number;
}

const COLD_MAX = 12;
const WARM_MIN = 18;

function buildArticleTempStats(points: DayPoint[]): ArticleTempStat[] {
  // Classify each week as "cold" (avg temp < COLD_MAX) or "warm" (>= WARM_MIN)
  // using week aggregated temperatures.
  const weekAgg = aggregateByWeek(points);
  const weekTemp = new Map<string, number>();
  for (const w of weekAgg) weekTemp.set(`${w.year}-W${w.week}`, w.temp);

  // Gather per-article totals from article storage.
  interface Bin { sum: number; days: number; }
  const perArt = new Map<string, { naam: string; cold: Bin; warm: Bin; total: number }>();

  for (const [k, t] of weekTemp) {
    const [ys, ws] = k.split('-W');
    const year = Number(ys); const week = Number(ws);
    const wd = getArticleWeekData(year, week);
    if (!wd) continue;
    const isCold = t < COLD_MAX;
    const isWarm = t >= WARM_MIN;
    if (!isCold && !isWarm) continue;
    for (const a of wd.articles) {
      const existing = perArt.get(a.artikelNr) || {
        naam: `${a.merk} ${a.omschrijving}`.trim() || a.artikelNr,
        cold: { sum: 0, days: 0 }, warm: { sum: 0, days: 0 }, total: 0,
      };
      existing.total += a.totaalAantal;
      const bin = isCold ? existing.cold : existing.warm;
      bin.sum += a.totaalAantal;
      bin.days += 1; // per week count
      perArt.set(a.artikelNr, existing);
    }
  }

  const out: ArticleTempStat[] = [];
  for (const [artikelNr, v] of perArt) {
    if (v.cold.days === 0 || v.warm.days === 0) continue;
    const coldAvg = v.cold.sum / v.cold.days;
    const warmAvg = v.warm.sum / v.warm.days;
    if (coldAvg + warmAvg < 5) continue; // ignore tiny articles
    const ratio = coldAvg === 0 ? (warmAvg > 0 ? 999 : 1) : warmAvg / coldAvg;
    out.push({
      artikelNr, naam: v.naam,
      coldAvg, warmAvg, ratio,
      totaal: v.total, coldN: v.cold.days, warmN: v.warm.days,
    });
  }
  return out;
}

/* ------------------------------------------------ */

export default function WeerAnalyse() {
  const meta = useArticleMetaFile();
  const [metric, setMetric] = useState<Metric>('omzet');
  const [agg, setAgg] = useState<Agg>('day');
  const [yearF, setYearF] = useState<string>('all');
  const [dowF, setDowF] = useState<string>('all');
  const [seasonF, setSeasonF] = useState<string>('all');

  const allPoints = useMemo(() => collectDayPoints(), []);

  const years = useMemo(() => {
    const s = new Set(allPoints.map(p => p.year));
    return [...s].sort();
  }, [allPoints]);

  const filteredDay = useMemo(() => {
    return allPoints.filter(p => {
      if (yearF !== 'all' && String(p.year) !== yearF) return false;
      if (dowF !== 'all' && p.day !== dowF) return false;
      if (seasonF !== 'all' && seasonOf(p.date) !== seasonF) return false;
      return true;
    });
  }, [allPoints, yearF, dowF, seasonF]);

  const points = useMemo(
    () => agg === 'week' ? aggregateByWeek(filteredDay) : filteredDay,
    [filteredDay, agg]
  );

  const buckets = useMemo(() => buildBuckets(points, metric), [points, metric]);
  const wmoStats = useMemo(() => buildWmoStats(points, metric), [points, metric]);

  const articleStats = useMemo(
    () => buildArticleTempStats(filteredDay).map(s => ({
      ...s,
      naam: meta.meta[s.artikelNr]?.naamOverride || s.naam,
      bestelgroep: meta.meta[s.artikelNr]?.bestelgroep,
    })),
    [filteredDay, meta]
  );

  const topWarm = useMemo(
    () => [...articleStats].sort((a, b) => b.ratio - a.ratio).slice(0, 10),
    [articleStats]
  );
  const topCold = useMemo(
    () => [...articleStats].sort((a, b) => a.ratio - b.ratio).slice(0, 10),
    [articleStats]
  );

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="container mx-auto px-3 py-3 space-y-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Thermometer className="h-4 w-4" /> Temperatuurinvloed op KPI's
            </CardTitle>
            <CardDescription className="text-xs">
              Visuele analyse van omzet, klanten en besteding tegen temperatuur en weerbeeld voor Barendrecht.
              {filteredDay.length > 0 && (
                <> {filteredDay.length} dagen · {new Set(filteredDay.map(p => `${p.year}-W${p.week}`)).size} weken met weerdata.</>
              )}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap items-end gap-2 text-xs">
              <div className="space-y-1">
                <div className="text-[10px] font-semibold uppercase text-muted-foreground">KPI</div>
                <Select value={metric} onValueChange={(v: Metric) => setMetric(v)}>
                  <SelectTrigger className="h-8 w-40 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="omzet">Omzet (€)</SelectItem>
                    <SelectItem value="klanten">Klanten</SelectItem>
                    <SelectItem value="besteding">Besteding (€/klant)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <div className="text-[10px] font-semibold uppercase text-muted-foreground">Niveau</div>
                <Select value={agg} onValueChange={(v: Agg) => setAgg(v)}>
                  <SelectTrigger className="h-8 w-32 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="day">Per dag</SelectItem>
                    <SelectItem value="week">Per week</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <div className="text-[10px] font-semibold uppercase text-muted-foreground">Jaar</div>
                <Select value={yearF} onValueChange={setYearF}>
                  <SelectTrigger className="h-8 w-24 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Alle</SelectItem>
                    {years.map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <div className="text-[10px] font-semibold uppercase text-muted-foreground">Weekdag</div>
                <Select value={dowF} onValueChange={setDowF}>
                  <SelectTrigger className="h-8 w-28 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Alle</SelectItem>
                    {DAYS.map(d => <SelectItem key={d} value={d}>{DAY_LABELS[d]}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <div className="text-[10px] font-semibold uppercase text-muted-foreground">Seizoen</div>
                <Select value={seasonF} onValueChange={setSeasonF}>
                  <SelectTrigger className="h-8 w-28 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Alle</SelectItem>
                    <SelectItem value="lente">Lente</SelectItem>
                    <SelectItem value="zomer">Zomer</SelectItem>
                    <SelectItem value="herfst">Herfst</SelectItem>
                    <SelectItem value="winter">Winter</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        <Tabs defaultValue="scatter" className="w-full">
          <TabsList className="h-9">
            <TabsTrigger value="scatter" className="text-xs">Scatter</TabsTrigger>
            <TabsTrigger value="buckets" className="text-xs">Temp-buckets</TabsTrigger>
            <TabsTrigger value="wmo" className="text-xs">Weerbeeld</TabsTrigger>
            <TabsTrigger value="artikelen" className="text-xs">Artikelen</TabsTrigger>
          </TabsList>

          <TabsContent value="scatter" className="animate-in fade-in duration-200">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Temperatuur vs {METRIC_LABEL[metric]}</CardTitle>
                <CardDescription className="text-xs">
                  Elk punt = één {agg === 'day' ? 'dag' : 'week'}. Kleur volgt de temperatuur-gradiënt.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="w-full h-[440px]">
                  <ResponsiveContainer>
                    <ScatterChart margin={{ top: 8, right: 16, left: 4, bottom: 8 }}>
                      <CartesianGrid stroke="hsl(var(--border))" strokeOpacity={0.7} strokeDasharray="3 3" opacity={0.35} />
                      <XAxis
                        type="number" dataKey="temp"
                        domain={['dataMin - 1', 'dataMax + 1']}
                        tickFormatter={v => `${v.toFixed(0)}°`}
                        stroke="hsl(var(--muted-foreground))"
                        tick={{ fontSize: 11 }}
                        label={{ value: 'Max temperatuur (°C)', position: 'insideBottom', offset: -4, style: { fontSize: 11 } }}
                      />
                      <YAxis
                        type="number" dataKey={metric}
                        tickFormatter={v => metric === 'omzet' ? `${(v / 1000).toFixed(0)}k` : metric === 'besteding' ? `€${v.toFixed(0)}` : v.toLocaleString('nl-NL')}
                        stroke="hsl(var(--muted-foreground))"
                        tick={{ fontSize: 11 }}
                        width={60}
                      />
                      <ZAxis range={[45, 45]} />
                      <Tooltip content={<ScatterTip metric={metric} />} cursor={{ strokeDasharray: '3 3', opacity: 0.4 }} />
                      <Scatter data={points} isAnimationActive={false}>
                        {points.map((p, i) => {
                          const bg = getTemperatureColor(p.temp);
                          return <Cell key={i} fill={bg} stroke="hsl(var(--border))" strokeWidth={0.5} />;
                        })}
                      </Scatter>
                    </ScatterChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="buckets" className="animate-in fade-in duration-200">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Gemiddelde {METRIC_LABEL[metric]} per temperatuurklasse</CardTitle>
                <CardDescription className="text-xs">
                  Balk-hoogte = gemiddelde over alle {agg === 'day' ? 'dagen' : 'weken'} in die temp-range. Getal = aantal metingen.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="w-full h-[400px]">
                  <ResponsiveContainer>
                    <BarChart data={buckets} margin={{ top: 24, right: 16, left: 4, bottom: 8 }}>
                      <CartesianGrid stroke="hsl(var(--border))" strokeOpacity={0.7} strokeDasharray="3 3" opacity={0.35} vertical={false} />
                      <XAxis dataKey="bucket" tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
                      <YAxis
                        tick={{ fontSize: 11 }}
                        stroke="hsl(var(--muted-foreground))"
                        tickFormatter={v => metric === 'omzet' ? `${(v / 1000).toFixed(0)}k` : metric === 'besteding' ? `€${v.toFixed(0)}` : v.toLocaleString('nl-NL')}
                        width={60}
                      />
                      <Tooltip
                        formatter={(v: any) => fmtVal(Number(v), metric)}
                        labelFormatter={(l, p) => {
                          const n = p?.[0]?.payload?.n ?? 0;
                          return `${l}°C  ·  n=${n}`;
                        }}
                        contentStyle={{ fontSize: 11 }}
                      />
                      <Bar dataKey="avg" isAnimationActive={false} radius={[4, 4, 0, 0]}>
                        {buckets.map((b, i) => (
                          <Cell key={i} fill={getTemperatureColor(b.midTemp)} />
                        ))}
                        <LabelList dataKey="n" position="top" style={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} formatter={(v: any) => v > 0 ? `n=${v}` : ''} />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="wmo" className="animate-in fade-in duration-200">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Gemiddelde {METRIC_LABEL[metric]} per weerbeeld</CardTitle>
                <CardDescription className="text-xs">
                  Op basis van WMO-code. Alleen weerbeelden waarvoor data beschikbaar is.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="overflow-auto border rounded-md">
                  <table className="w-full text-xs">
                    <thead className="bg-muted/50">
                      <tr className="text-left">
                        <th className="px-2 py-1.5 font-medium">Weerbeeld</th>
                        <th className="px-2 py-1.5 font-medium text-right">n</th>
                        <th className="px-2 py-1.5 font-medium text-right">Gem. {METRIC_LABEL[metric]}</th>
                        <th className="px-2 py-1.5 font-medium w-64"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {wmoStats.map(row => {
                        const max = wmoStats[0]?.avg || 1;
                        const pct = (row.avg / max) * 100;
                        return (
                          <tr key={row.wmo} className="border-t border-border/50">
                            <td className="px-2 py-1.5">
                              <span className="text-muted-foreground mr-1">[{row.wmo}]</span>
                              {row.label}
                            </td>
                            <td className="px-2 py-1.5 text-right tabular-nums">{row.n}</td>
                            <td className="px-2 py-1.5 text-right tabular-nums font-semibold">{fmtVal(row.avg, metric)}</td>
                            <td className="px-2 py-1.5">
                              <div className="h-2 rounded bg-muted overflow-hidden">
                                <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      {!wmoStats.length && (
                        <tr><td colSpan={4} className="px-2 py-4 text-center text-muted-foreground">Geen data.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="artikelen" className="animate-in fade-in duration-200 space-y-3">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Temperatuur-gevoelige artikelen</CardTitle>
                <CardDescription className="text-xs">
                  Vergelijkt gemiddelde weekverkoop in <strong>koude weken</strong> (&lt; {COLD_MAX}°C gem.) tegen <strong>warme weken</strong> (≥ {WARM_MIN}°C gem.).
                  Alleen artikelen die in beide types voorkomen. Ratio &gt; 1 = meer verkocht in warme weken.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <ArticleTable title="Meer bij warm weer" icon={<Sun className="h-3.5 w-3.5 text-orange-500" />} rows={topWarm} direction="warm" />
                <ArticleTable title="Meer bij koud weer" icon={<TrendingDown className="h-3.5 w-3.5 text-sky-500" />} rows={topCold} direction="cold" />
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}

function ArticleTable({ title, icon, rows, direction }: { title: string; icon: React.ReactNode; rows: ArticleTempStat[]; direction: 'warm' | 'cold' }) {
  return (
    <div className="border rounded-md overflow-hidden">
      <div className="bg-muted/50 px-2 py-1.5 text-xs font-semibold flex items-center gap-1.5">
        {icon} {title}
      </div>
      <div className="overflow-auto max-h-[420px]">
        <table className="w-full text-[11px]">
          <thead className="bg-muted/30 sticky top-0">
            <tr className="text-left">
              <th className="px-2 py-1 font-medium">Artikel</th>
              <th className="px-2 py-1 font-medium text-right">Koud</th>
              <th className="px-2 py-1 font-medium text-right">Warm</th>
              <th className="px-2 py-1 font-medium text-right">Ratio</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(r => {
              const ratioLabel = r.ratio >= 100 ? '∞' : r.ratio.toFixed(2) + '×';
              const good = direction === 'warm' ? r.ratio > 1 : r.ratio < 1;
              return (
                <tr key={r.artikelNr} className="border-t border-border/50 hover:bg-muted/30">
                  <td className="px-2 py-1 max-w-[240px]">
                    <div className="truncate font-medium" title={r.naam}>{r.naam}</div>
                    <div className="text-[9px] text-muted-foreground flex items-center gap-1">
                      <span className="font-sans">{r.artikelNr}</span>
                      {r.bestelgroep && <Badge variant="outline" className="h-3.5 px-1 text-[9px]">{r.bestelgroep}</Badge>}
                    </div>
                  </td>
                  <td className="px-2 py-1 text-right tabular-nums">{r.coldAvg.toFixed(1)}</td>
                  <td className="px-2 py-1 text-right tabular-nums">{r.warmAvg.toFixed(1)}</td>
                  <td className={`px-2 py-1 text-right tabular-nums font-semibold ${good ? 'text-emerald-600' : 'text-muted-foreground'}`}>
                    {ratioLabel}
                  </td>
                </tr>
              );
            })}
            {!rows.length && (
              <tr><td colSpan={4} className="px-2 py-4 text-center text-muted-foreground">Geen data. Voeg verkoop-PDF's toe voor zowel warme als koude weken.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}