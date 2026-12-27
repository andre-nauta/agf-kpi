import { useEffect, useMemo, useState } from 'react';
import { Header } from '@/components/Header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ChartContainer, ChartTooltip } from '@/components/ui/chart';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Customized } from 'recharts';
import { WeekBoundaryLines } from '@/components/WeekReferenceLines';
import { ScanLine, Calendar, CalendarDays } from 'lucide-react';
import { cn } from '@/lib/utils';
import { initArticleStorage, getArticleWeekData } from '@/lib/article-storage';
import { getYearData, getAvailableYears } from '@/lib/kpi-storage';
import { weekTotals, DAYS, DAY_LABELS, type Day } from '@/lib/kpi-types';

const fmtEuro = (v: number) =>
  '€ ' + v.toLocaleString('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const fmtCompact = (v: number) => {
  const abs = Math.abs(v);
  if (abs >= 1000) return `${v < 0 ? '-' : ''}€${(abs / 1000).toLocaleString('nl-NL', { maximumFractionDigits: 1 })}k`;
  return `${v < 0 ? '-' : ''}€${Math.round(abs)}`;
};

const fmtPct = (v: number) => v.toFixed(1) + '%';

/** Heatmap-kleur: onder het gemiddelde rood, erboven groen (zelfde stijl als /jaar). */
const getCellColor = (value: number, s: { min: number; max: number; avg: number }) => {
  if (!s || value <= 0 || s.avg === 0) return '';
  if (value < s.avg) {
    const range = s.avg - s.min;
    const intensity = range > 0 ? (s.avg - value) / range : 0;
    const gb = Math.round(255 - 135 * intensity);
    return `rgb(255, ${gb}, ${gb})`;
  } else if (value > s.avg) {
    const range = s.max - s.avg;
    const intensity = range > 0 ? (value - s.avg) / range : 0;
    const rb = Math.round(255 - 135 * intensity);
    return `rgb(${rb}, 255, ${rb})`;
  }
  return '';
};

interface WeekRij {
  week: number;
  omzet: number;        // Ingevoerde weekomzet (handmatig weektotaal, anders som van de dagen)
  artikelOmzet: number; // Som van alle gescande artikelen
  nonScan: number;      // Positieve verschil, op 0 afgerond
  pct: number;          // Non-scan als % van de ingevoerde omzet
  heeftArtikelen: boolean;
  dagen: Record<Day, number>;
}

const NonScan = () => {
  const [ready, setReady] = useState(false);
  const [jaar, setJaar] = useState<number>(new Date().getFullYear());

  useEffect(() => {
    initArticleStorage().then(() => setReady(true)).catch(() => setReady(true));
  }, []);

  const beschikbareJaren = useMemo(() => {
    if (!ready) return [] as number[];
    return getAvailableYears();
  }, [ready]);

  // Automatisch het laatste beschikbare jaar kiezen
  useEffect(() => {
    if (beschikbareJaren.length > 0 && !beschikbareJaren.includes(jaar)) {
      setJaar(beschikbareJaren[beschikbareJaren.length - 1]);
    }
  }, [beschikbareJaren, jaar]);

  const weekRijen = useMemo(() => {
    if (!ready) return [] as WeekRij[];
    const rijen: WeekRij[] = [];
    for (const wd of getYearData(jaar)) {
      const t = weekTotals(wd);
      if (t.omzet <= 0) continue;
      const art = getArticleWeekData(jaar, wd.week);
      const artikelOmzet = art ? art.articles.reduce((s, a) => s + a.totaalOmzet, 0) : 0;
      const nonScan = Math.max(0, t.omzet - artikelOmzet);
      const dagen = {} as Record<Day, number>;
      for (const d of DAYS) {
        if (!art) {
          dagen[d] = 0;
          continue;
        }
        let artDag = 0;
        for (const a of art.articles) artDag += a.dagen[d]?.omzet ?? 0;
        dagen[d] = Math.max(0, (wd.days[d]?.omzet ?? 0) - artDag);
      }
      rijen.push({
        week: wd.week,
        omzet: t.omzet,
        artikelOmzet,
        nonScan,
        pct: (nonScan / t.omzet) * 100,
        heeftArtikelen: !!art,
        dagen,
      });
    }
    return rijen.sort((a, b) => a.week - b.week);
  }, [ready, jaar]);

  /** Alleen weken met artikelgegevens tellen mee: zonder kassa-artikeldata is geen non-scan te berekenen. */
  const meetbareWeken = useMemo(() => weekRijen.filter(r => r.heeftArtikelen), [weekRijen]);

  const totals = useMemo(() => {
    const nonScan = meetbareWeken.reduce((s, r) => s + r.nonScan, 0);
    const omzet = meetbareWeken.reduce((s, r) => s + r.omzet, 0);
    const gemWeek = meetbareWeken.length > 0 ? nonScan / meetbareWeken.length : 0;
    const beste = meetbareWeken.length > 0
      ? meetbareWeken.reduce((b, r) => (r.nonScan > b.nonScan ? r : b), meetbareWeken[0])
      : null;
    return {
      nonScan,
      omzet,
      gemWeek,
      beste,
      pct: omzet > 0 ? (nonScan / omzet) * 100 : 0,
      weken: meetbareWeken.length,
    };
  }, [meetbareWeken]);

  const chartData = useMemo(
    () => meetbareWeken.map(r => ({ week: r.week, nonScan: r.nonScan })),
    [meetbareWeken],
  );

  /** Min/gem/max voor de heatmapkleuren. */
  const weekStats = useMemo(() => {
    const values = meetbareWeken.map(r => r.nonScan).filter(v => v > 0);
    return {
      min: values.length ? Math.min(...values) : 0,
      max: values.length ? Math.max(...values) : 0,
      avg: values.length ? values.reduce((s, v) => s + v, 0) / values.length : 0,
    };
  }, [meetbareWeken]);

  const dagStats = useMemo(() => {
    const values: number[] = [];
    for (const r of meetbareWeken) {
      for (const d of DAYS) {
        if (r.dagen[d] > 0) values.push(r.dagen[d]);
      }
    }
    return {
      min: values.length ? Math.min(...values) : 0,
      max: values.length ? Math.max(...values) : 0,
      avg: values.length ? values.reduce((s, v) => s + v, 0) / values.length : 0,
    };
  }, [meetbareWeken]);

  const renderTooltip = ({ active, payload, label }: { active?: boolean; payload?: Array<{ value?: number }>; label?: number }) => {
    if (!active || payload === undefined || !label) return null;
    const rij = weekRijen.find(r => r.week === label);
    if (!rij) return null;
    return (
      <div className="rounded-lg border bg-background px-2.5 py-1.5 text-xs shadow-md min-w-[150px]">
        <div className="font-semibold mb-1">Week {label} <span className="text-muted-foreground font-normal">/ {String(jaar).slice(2)}</span></div>
        <div className="flex justify-between gap-4">
          <span className="text-muted-foreground">Omzet ingevoerd</span>
          <span className="font-medium tabular-nums">{fmtEuro(rij.omzet)}</span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-muted-foreground">Gescande artikelen</span>
          <span className="font-medium tabular-nums">{fmtEuro(rij.artikelOmzet)}</span>
        </div>
        <div className="flex justify-between gap-4 border-t mt-1 pt-1">
          <span className="text-muted-foreground">Non-scan</span>
          <span className="font-bold tabular-nums">{fmtEuro(rij.nonScan)}</span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-muted-foreground">% van omzet</span>
          <span className="font-medium tabular-nums">{fmtPct(rij.pct)}</span>
        </div>
      </div>
    );
  };

  const renderKpi = (label: string, waarde: string, extra?: string) => (
    <Card className="relative overflow-hidden">
      <CardContent className="p-1.5 sm:p-2">
        <p className="text-[8px] sm:text-[9px] font-medium uppercase tracking-wide text-muted-foreground truncate">{label}</p>
        <p className="text-[11px] sm:text-sm font-bold leading-tight mt-1 truncate">{waarde}</p>
        {extra && <p className="text-[8px] sm:text-[10px] text-muted-foreground truncate">{extra}</p>}
      </CardContent>
    </Card>
  );

  const chartConfig = { nonScan: { label: 'Non-scan', color: 'hsl(var(--chart-spending))' } };

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main className="container mx-auto px-2 sm:px-4 py-4 space-y-4">
        {/* Titel + jaarselectie */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ScanLine className="h-5 w-5 text-primary" />
            <h1 className="text-base font-black">Non-scan</h1>
          </div>
          <div className="flex items-center gap-2 bg-white px-3 py-1 rounded-md border shadow-sm h-[30px]">
            <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="text-[10px] font-bold uppercase text-muted-foreground mr-1">Jaar:</span>
            <Select value={String(jaar)} onValueChange={(v) => setJaar(Number(v))}>
              <SelectTrigger className="h-7 w-[70px] text-xs font-bold border-none shadow-none focus:ring-0">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {beschikbareJaren.map(y => (
                  <SelectItem key={y} value={String(y)}>{y}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {!ready ? (
          <div className="text-center text-xs text-muted-foreground py-8">Gegevens laden...</div>
        ) : weekRijen.length === 0 ? (
          <div className="text-center text-xs text-muted-foreground py-8">
            Geen omzetgegevens gevonden in {jaar}.
          </div>
        ) : meetbareWeken.length === 0 ? (
          <div className="text-center text-xs text-muted-foreground py-8">
            Er is omzet in {jaar}, maar geen enkele week met artikelgegevens. Importeer de kassa-artikelgegevens om non-scan te berekenen.
          </div>
        ) : (
          <>
            {/* Samenvatting om op te hangen */}
            <Card className="border shadow-sm">
              <CardContent className="p-4">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Non-scan {jaar}</p>
                <div className="flex flex-wrap items-baseline gap-3 mt-1">
                  <p className="text-3xl sm:text-4xl font-black tracking-tight">{fmtEuro(totals.nonScan)}</p>
                  <p className="text-sm font-semibold text-muted-foreground">{fmtPct(totals.pct)} van de omzet</p>
                </div>
                <p className="text-xs text-muted-foreground mt-2 max-w-2xl">
                  Dit bedrag is bij de kassa afgerond maar níet op een artikel gescand: afgerekend op de groep AGF.
                  Gemiddeld {fmtEuro(totals.gemWeek)} per week over {totals.weken} weken.
                </p>
              </CardContent>
            </Card>

            {/* KPI-cards */}
            <div className="grid grid-cols-4 gap-1 sm:gap-2">
              {renderKpi('Non-scan (jaar)', fmtEuro(totals.nonScan))}
              {renderKpi('Gem. / week', fmtEuro(totals.gemWeek))}
              {renderKpi('Hoogste week', totals.beste ? `Wk ${totals.beste.week}` : '-', totals.beste ? fmtEuro(totals.beste.nonScan) : undefined)}
              {renderKpi('% van omzet', fmtPct(totals.pct))}
            </div>

            {/* Grafiek: non-scan per week */}
            <Card className="border shadow-sm">
              <CardHeader className="py-2 px-3 bg-muted/5 border-b">
                <CardTitle className="text-xs font-bold flex items-center gap-1.5 uppercase tracking-wider">
                  <ScanLine className="h-3.5 w-3.5 text-primary" /> Non-scan per week — {jaar}
                </CardTitle>
              </CardHeader>
              <CardContent className="pb-2 pt-3">
                <div className="h-56 w-full">
                  <ChartContainer config={chartConfig} className="h-full w-full">
                    <BarChart data={chartData} margin={{ top: 5, right: 5, bottom: 15, left: 0 }}>
                      <CartesianGrid stroke="hsl(var(--border))" strokeOpacity={0.7} horizontal vertical strokeDasharray="3 3" />
                      <Customized component={WeekBoundaryLines} axisType="number" />
                      <XAxis dataKey="week" type="number" domain={[1, 53]}
                        ticks={[1, 5, 9, 13, 17, 21, 25, 29, 33, 37, 41, 45, 49, 53]}
                        tick={{ fontSize: 10 }}
                        label={{ value: 'Week', position: 'bottom', fontSize: 10, offset: 0 }} />
                      <YAxis tick={{ fontSize: 10 }} width={45} tickFormatter={(v: number) => fmtCompact(v)} />
                      <ChartTooltip content={renderTooltip} />
                      <Bar dataKey="nonScan" fill="hsl(var(--chart-spending))" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ChartContainer>
                </div>
              </CardContent>
            </Card>

            {/* Weektabel */}
            <Card className="border shadow-sm overflow-hidden">
              <CardHeader className="py-2 px-3 bg-muted/5 border-b">
                <CardTitle className="text-xs font-bold flex items-center gap-1.5 uppercase tracking-wider">
                  <Calendar className="h-3.5 w-3.5 text-primary" /> Per week — {jaar}
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-auto max-h-[50vh]">
                  <table className="w-full text-[10px] border-collapse table-fixed">
                    <thead>
                      <tr className="bg-muted/50 sticky top-0 z-20 border-b">
                        <th className="bg-card px-1 py-1 text-center font-semibold w-10">Wk</th>
                        <th className="bg-card px-1 py-1 text-right font-semibold border-l">Omzet</th>
                        <th className="bg-card px-1 py-1 text-right font-semibold border-l">Artikelen</th>
                        <th className="bg-card px-1 py-1 text-right font-semibold border-l">Non-scan</th>
                        <th className="bg-card px-1 py-1 text-right font-semibold border-l w-14">%</th>
                      </tr>
                    </thead>
                    <tbody>
                      {weekRijen.map(r => (
                        <tr
                          key={r.week}
                          className={cn('border-b', !r.heeftArtikelen && 'text-muted-foreground/50')}
                          title={!r.heeftArtikelen ? 'Geen artikelgegevens voor deze week' : undefined}
                        >
                          <td className="px-1 text-center font-bold tabular-nums">{r.week}</td>
                          <td className="px-1 text-right tabular-nums border-l">{fmtEuro(r.omzet)}</td>
                          <td className="px-1 text-right tabular-nums border-l">
                            {r.heeftArtikelen ? fmtEuro(r.artikelOmzet) : 'geen artikeldata'}
                          </td>
                          <td
                            className="px-1 text-right font-bold tabular-nums border-l"
                            style={{ backgroundColor: r.heeftArtikelen && r.nonScan > 0 ? getCellColor(r.nonScan, weekStats) : '' }}
                          >
                            {r.heeftArtikelen ? fmtEuro(r.nonScan) : '-'}
                          </td>
                          <td className="px-1 text-right tabular-nums border-l">{r.heeftArtikelen ? fmtPct(r.pct) : '-'}</td>
                        </tr>
                      ))}
                      <tr className="border-t-2 font-bold bg-muted/30">
                        <td className="px-1 text-center">Σ</td>
                        <td className="px-1 text-right tabular-nums border-l">{fmtEuro(totals.omzet)}</td>
                        <td className="px-1 text-right tabular-nums border-l">
                          {fmtEuro(meetbareWeken.reduce((s, r) => s + r.artikelOmzet, 0))}
                        </td>
                        <td className="px-1 text-right tabular-nums border-l">{fmtEuro(totals.nonScan)}</td>
                        <td className="px-1 text-right tabular-nums border-l">{fmtPct(totals.pct)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>

            {/* Non-scan per week per dag (heatmap) */}
            <Card className="border shadow-sm overflow-hidden">
              <CardHeader className="py-2 px-3 bg-muted/5 border-b">
                <CardTitle className="text-xs font-bold flex items-center gap-1.5 uppercase tracking-wider">
                  <CalendarDays className="h-3.5 w-3.5 text-primary" /> Non-scan per week per dag — {jaar} (in euro)
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-auto max-h-[50vh]">
                  <table className="w-full text-[10px] border-collapse table-fixed">
                    <thead>
                      <tr className="bg-muted/50 sticky top-0 z-20 border-b">
                        <th className="bg-card px-1 py-1 text-center font-semibold w-10">Wk</th>
                        {DAYS.map(d => (
                          <th key={d} className="bg-card px-1 py-1 text-center font-semibold border-l">{DAY_LABELS[d]}</th>
                        ))}
                        <th className="bg-card px-1 py-1 text-center font-semibold border-l w-16">Totaal</th>
                      </tr>
                    </thead>
                    <tbody>
                      {weekRijen.map(r => {
                        const dagTotaal = DAYS.reduce((s, d) => s + r.dagen[d], 0);
                        return (
                          <tr key={r.week} className={cn('border-b', !r.heeftArtikelen && 'text-muted-foreground/50')}>
                            <td className="px-1 text-center font-bold tabular-nums">{r.week}</td>
                            {DAYS.map(d => {
                              const v = r.dagen[d];
                              return (
                                <td
                                  key={d}
                                  className="px-1 text-center tabular-nums border-l"
                                  style={{ backgroundColor: r.heeftArtikelen && v > 0 ? getCellColor(v, dagStats) : '' }}
                                >
                                  {r.heeftArtikelen && v > 0 ? fmtCompact(v) : '-'}
                                </td>
                              );
                            })}
                            <td className="px-1 text-center font-bold tabular-nums border-l">
                              {r.heeftArtikelen && dagTotaal > 0 ? fmtEuro(dagTotaal) : '-'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <p className="text-[9px] text-muted-foreground px-3 py-1.5">
                  Achtergrondkleur is een heatmap t.o.v. het dag- respectievelijk weektotaal: rood = onder gemiddelde, groen = boven gemiddelde.
                  Non-scan = ingevoerde weekomzet minus de som van alle gescane artikelomzet; negatieve verschillen zijn op 0 afgerond.
                  Weken zonder artikelgegevens zijn niet meegerekend in de totalen.
                </p>
              </CardContent>
            </Card>
          </>
        )}
      </main>
    </div>
  );
};

export default NonScan;
