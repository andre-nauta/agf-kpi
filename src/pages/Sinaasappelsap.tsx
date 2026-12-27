import { useEffect, useMemo, useState } from 'react';
import { Header } from '@/components/Header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ChartContainer, ChartTooltip } from '@/components/ui/chart';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Customized } from 'recharts';
import { WeekBoundaryLines } from '@/components/WeekReferenceLines';
import { Citrus, Calendar, CalendarDays, Calculator, Droplets } from 'lucide-react';
import { cn } from '@/lib/utils';
import { SALE_DAYS, SALE_DAY_LABELS, type SaleDay } from '@/lib/article-types';
import { initArticleStorage, getAvailableArticleWeeks, getArticleWeekData } from '@/lib/article-storage';

/** De drie verkoopartikelen van vers geperste sinaasappelsap. */
const SAP_ARTIKELEN = [
  { artikelNr: '9501762', short: '1 L', liters: 1 },
  { artikelNr: '9501746', short: '0,5 L', liters: 0.5 },
  { artikelNr: '9508821', short: '0,25 L', liters: 0.25 },
] as const;
const SAP_NRS = new Set(SAP_ARTIKELEN.map(a => a.artikelNr));

/** Uitschieters: weken met minimaal 30% meer sap dan het jaargemiddelde. */
const UITSCHIETER_FACTOR = 1.3;

const DAG_NAMEN: Record<SaleDay, string> = {
  maandag: 'Maandag', dinsdag: 'Dinsdag', woensdag: 'Woensdag',
  donderdag: 'Donderdag', vrijdag: 'Vrijdag', zaterdag: 'Zaterdag',
};

const fmtAantal = (v: number, weighed = false) =>
  v.toLocaleString('nl-NL', { maximumFractionDigits: weighed ? 2 : 0 });

const fmtLiter = (v: number) =>
  `${v.toLocaleString('nl-NL', { maximumFractionDigits: v >= 100 ? 0 : 1 })} L`;

const fmtCompact = (v: number) => {
  const abs = Math.abs(v);
  if (abs >= 1000) return `${v < 0 ? '-' : ''}€${(abs / 1000).toLocaleString('nl-NL', { maximumFractionDigits: 1 })}k`;
  return `${v < 0 ? '-' : ''}€${Math.round(abs)}`;
};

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

interface DagRij {
  aantal: Record<string, number>;
  sap: number;
  omzet: number;
}

interface WeekRij {
  week: number;
  aantal: Record<string, number>;
  omzet: Record<string, number>;
  weighed: Record<string, boolean>;
  sap: number;
  omzetTotaal: number;
  flessen: number;
  dagen: Record<SaleDay, DagRij>;
  uitschieter: boolean;
}

const Sinaasappelsap = () => {
  const [ready, setReady] = useState(false);
  const [jaar, setJaar] = useState<number>(new Date().getFullYear());
  const [week, setWeek] = useState<number | null>(null);

  useEffect(() => {
    initArticleStorage().then(() => setReady(true)).catch(() => setReady(true));
  }, []);

  const beschikbareJaren = useMemo(() => {
    if (!ready) return [] as number[];
    const set = new Set(getAvailableArticleWeeks().map(w => w.year));
    return [...set].sort((a, b) => b - a);
  }, [ready]);

  // Automatisch het laatste beschikbare jaar kiezen
  useEffect(() => {
    if (beschikbareJaren.length > 0 && !beschikbareJaren.includes(jaar)) {
      setJaar(beschikbareJaren[0]);
    }
  }, [beschikbareJaren, jaar]);

  const weekRijen = useMemo(() => {
    if (!ready) return [] as WeekRij[];
    const rijen: WeekRij[] = [];
    for (const { year, week: wk } of getAvailableArticleWeeks()) {
      if (year !== jaar) continue;
      const data = getArticleWeekData(year, wk);
      if (!data) continue;

      const aantal: Record<string, number> = {};
      const omzet: Record<string, number> = {};
      const weighed: Record<string, boolean> = {};
      const dagen = {} as Record<SaleDay, DagRij>;
      for (const d of SALE_DAYS) dagen[d] = { aantal: {}, sap: 0, omzet: 0 };
      let sap = 0, omzetTotaal = 0, flessen = 0;

      for (const a of data.articles) {
        if (!SAP_NRS.has(a.artikelNr)) continue;
        const liters = SAP_ARTIKELEN.find(x => x.artikelNr === a.artikelNr)!.liters;
        aantal[a.artikelNr] = (aantal[a.artikelNr] ?? 0) + a.totaalAantal;
        omzet[a.artikelNr] = (omzet[a.artikelNr] ?? 0) + a.totaalOmzet;
        weighed[a.artikelNr] = a.isWeighed;
        sap += a.totaalAantal * liters;
        omzetTotaal += a.totaalOmzet;
        flessen += a.totaalAantal;
        for (const d of SALE_DAYS) {
          const n = a.dagen[d]?.aantal ?? 0;
          if (n > 0) {
            dagen[d].aantal[a.artikelNr] = (dagen[d].aantal[a.artikelNr] ?? 0) + n;
            dagen[d].sap += n * liters;
            dagen[d].omzet += a.dagen[d]?.omzet ?? 0;
          }
        }
      }
      rijen.push({ week: wk, aantal, omzet, weighed, sap, omzetTotaal, flessen, dagen, uitschieter: false });
    }

    // Uitschieters bepalen t.o.v. het jaargemiddelde van weken met verkoop
    const metSap = rijen.filter(r => r.sap > 0);
    const gem = metSap.length > 0 ? metSap.reduce((s, r) => s + r.sap, 0) / metSap.length : 0;
    for (const r of rijen) r.uitschieter = gem > 0 && r.sap >= gem * UITSCHIETER_FACTOR;
    return rijen;
  }, [ready, jaar]);

  /** Geselecteerde week: gekozen week, anders de laatste week met sap. */
  const geselecteerdeWeek = useMemo(() => {
    if (week !== null) {
      const hit = weekRijen.find(r => r.week === week);
      if (hit) return hit;
    }
    const metSap = weekRijen.filter(r => r.sap > 0);
    return metSap.length > 0 ? metSap[metSap.length - 1] : null;
  }, [weekRijen, week]);

  const totals = useMemo(() => {
    const sap = weekRijen.reduce((s, r) => s + r.sap, 0);
    const flessen = weekRijen.reduce((s, r) => s + r.flessen, 0);
    const omzet = weekRijen.reduce((s, r) => s + r.omzetTotaal, 0);
    const aantal: Record<string, number> = {};
    for (const r of weekRijen) {
      for (const a of SAP_ARTIKELEN) {
        aantal[a.artikelNr] = (aantal[a.artikelNr] ?? 0) + (r.aantal[a.artikelNr] ?? 0);
      }
    }
    const metSap = weekRijen.filter(r => r.sap > 0);
    const gemWeek = metSap.length > 0 ? sap / metSap.length : 0;
    const beste = metSap.length > 0
      ? metSap.reduce((b, r) => (r.sap > b.sap ? r : b), metSap[0])
      : null;
    return { sap, flessen, omzet, aantal, gemWeek, beste };
  }, [weekRijen]);

  const chartData = useMemo(
    () => weekRijen.map(r => ({ week: r.week, sap: r.sap })),
    [weekRijen],
  );

  /** Schatting liters per doos op basis van de verkoop in normale weken. */
  const doosSchatting = useMemo(() => {
    const normaleWeken = weekRijen.filter(r => r.sap > 0 && !r.uitschieter);
    const maDo: SaleDay[] = ['maandag', 'dinsdag', 'woensdag', 'donderdag'];
    const dagWaarden: number[] = [];
    for (const r of normaleWeken) {
      for (const d of maDo) dagWaarden.push(r.dagen[d].sap);
    }
    const gemDag = dagWaarden.length > 0 ? dagWaarden.reduce((s, v) => s + v, 0) / dagWaarden.length : 0;
    const gemWeek = normaleWeken.length > 0
      ? normaleWeken.reduce((s, r) => s + r.sap, 0) / normaleWeken.length : 0;
    return {
      gemDag,
      perDag: gemDag > 0 ? gemDag / 8 : 0,
      gemWeek,
      perWeek: gemWeek > 0 ? gemWeek / 54 : 0,
      weken: normaleWeken.length,
    };
  }, [weekRijen]);

  /** Min/gem/max voor de heatmapkleuren. */
  const weekStats = useMemo(() => {
    const values = weekRijen.map(r => r.sap).filter(v => v > 0);
    return {
      min: values.length ? Math.min(...values) : 0,
      max: values.length ? Math.max(...values) : 0,
      avg: values.length ? values.reduce((s, v) => s + v, 0) / values.length : 0,
    };
  }, [weekRijen]);

  const dagStats = useMemo(() => {
    const values: number[] = [];
    for (const r of weekRijen) {
      for (const d of SALE_DAYS) {
        if (r.dagen[d].sap > 0) values.push(r.dagen[d].sap);
      }
    }
    return {
      min: values.length ? Math.min(...values) : 0,
      max: values.length ? Math.max(...values) : 0,
      avg: values.length ? values.reduce((s, v) => s + v, 0) / values.length : 0,
    };
  }, [weekRijen]);

  const renderTooltip = ({ active, payload, label }: { active?: boolean; payload?: Array<{ value?: number }>; label?: number }) => {
    if (!active || payload === undefined || !label) return null;
    const rij = weekRijen.find(r => r.week === label);
    if (!rij) return null;
    return (
      <div className="rounded-lg border bg-background px-2.5 py-1.5 text-xs shadow-md min-w-[150px]">
        <div className="font-semibold mb-1">Week {label} <span className="text-muted-foreground font-normal">/ {String(jaar).slice(2)}</span></div>
        <div className="flex justify-between gap-4">
          <span className="text-muted-foreground">Totaal sap</span>
          <span className="font-medium tabular-nums">{fmtLiter(rij.sap)}</span>
        </div>
        {SAP_ARTIKELEN.map(a => {
          const n = rij.aantal[a.artikelNr] ?? 0;
          return (
            <div key={a.artikelNr} className="flex justify-between gap-4">
              <span className="text-muted-foreground">{a.short}</span>
              <span className="font-medium tabular-nums">{fmtAantal(n, rij.weighed[a.artikelNr] ?? false)}</span>
            </div>
          );
        })}
        <div className="flex justify-between gap-4 border-t mt-1 pt-1">
          <span className="text-muted-foreground">Omzet</span>
          <span className="font-semibold tabular-nums">{fmtCompact(rij.omzetTotaal)}</span>
        </div>
        {rij.uitschieter && (
          <div className="mt-1 text-amber-600 font-bold">● Uitschieter</div>
        )}
      </div>
    );
  };

  const fmtSchatting = (v: number) => `≈ ${v.toLocaleString('nl-NL', { maximumFractionDigits: 1 })} L per doos`;

  const renderKpi = (label: string, waarde: string, extra?: string) => (
    <Card className="relative overflow-hidden">
      <CardContent className="p-1.5 sm:p-2">
        <p className="text-[8px] sm:text-[9px] font-medium uppercase tracking-wide text-muted-foreground truncate">{label}</p>
        <p className="text-[11px] sm:text-sm font-bold leading-tight mt-1 truncate">{waarde}</p>
        {extra && <p className="text-[8px] sm:text-[10px] text-muted-foreground truncate">{extra}</p>}
      </CardContent>
    </Card>
  );

  const chartConfig = { sap: { label: 'Sap', color: 'hsl(var(--primary))' } };

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main className="container mx-auto px-2 sm:px-4 py-4 space-y-4">
        {/* Titel + jaarselectie */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Citrus className="h-5 w-5 text-primary" />
            <h1 className="text-base font-black">Sinaasappelsap</h1>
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
            Geen verkoopgegevens van sinaasappelsap gevonden in {jaar}.
          </div>
        ) : (
          <>
            {/* KPI-cards */}
            <div className="grid grid-cols-5 gap-1 sm:gap-2">
              {renderKpi('Sap (jaar)', fmtLiter(totals.sap))}
              {renderKpi('Gem. / week', fmtLiter(totals.gemWeek))}
              {renderKpi('Beste week', totals.beste ? `Wk ${totals.beste.week}` : '-', totals.beste ? fmtLiter(totals.beste.sap) : undefined)}
              {renderKpi('Dozen (5 L)', `± ${Math.round(totals.sap / 5)}`, `${fmtAantal(totals.flessen)} flessen`)}
              {renderKpi('Omzet', fmtCompact(totals.omzet))}
            </div>

            {/* Grafiek: liters sap per week */}
            <Card className="border shadow-sm">
              <CardHeader className="py-2 px-3 bg-muted/5 border-b">
                <CardTitle className="text-xs font-bold flex items-center gap-1.5 uppercase tracking-wider">
                  <Droplets className="h-3.5 w-3.5 text-primary" /> Sap per week — {jaar}
                </CardTitle>
              </CardHeader>
              <CardContent className="pb-2 pt-3">
                <div className="h-56 w-full">
                  <ChartContainer config={chartConfig} className="h-full w-full">
                    <BarChart data={chartData} margin={{ top: 5, right: 5, bottom: 15, left: 0 }} onClick={(e: any) => {
                      const wk = e?.activePayload?.[0]?.payload?.week;
                      if (typeof wk === 'number') setWeek(wk);
                    }}>
                      <CartesianGrid stroke="hsl(var(--border))" strokeOpacity={0.7} horizontal vertical strokeDasharray="3 3" />
                      <Customized component={WeekBoundaryLines} axisType="number" />
                      <XAxis dataKey="week" type="number" domain={[1, 53]}
                        ticks={[1, 5, 9, 13, 17, 21, 25, 29, 33, 37, 41, 45, 49, 53]}
                        tick={{ fontSize: 10 }}
                        label={{ value: 'Week', position: 'bottom', fontSize: 10, offset: 0 }} />
                      <YAxis tick={{ fontSize: 10 }} width={45} tickFormatter={(v: number) => `${v} L`} />
                      <ChartTooltip content={renderTooltip} />
                      <Bar dataKey="sap" fill="hsl(var(--primary))" radius={[3, 3, 0, 0]} cursor="pointer" />
                    </BarChart>
                  </ChartContainer>
                </div>
                <p className="text-[9px] text-muted-foreground mt-1">
                  Klik op een staaf of tabelrij voor het dagoverzicht. Uitschieters (Pasen, Kerst, weekendacties) zijn oranje gemarkeerd in de tabellen.
                </p>
              </CardContent>
            </Card>

            {/* Schatting: liters per doos */}
            <Card className="border shadow-sm">
              <CardHeader className="py-2 px-3 bg-muted/5 border-b">
                <CardTitle className="text-xs font-bold flex items-center gap-1.5 uppercase tracking-wider">
                  <Calculator className="h-3.5 w-3.5 text-primary" /> Schatting: liters per doos
                </CardTitle>
              </CardHeader>
              <CardContent className="p-3">
                {doosSchatting.weken === 0 ? (
                  <p className="text-xs text-muted-foreground">Nog geen normale weken met sapverkoop om een schatting te maken.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-md border bg-muted/5 px-3 py-2">
                      <p className="text-[9px] font-bold uppercase text-muted-foreground">Via dagen (ma t/m do)</p>
                      <p className="text-sm font-black">{fmtSchatting(doosSchatting.perDag)}</p>
                      <p className="text-[9px] text-muted-foreground mt-0.5">
                        Gem. {doosSchatting.gemDag.toLocaleString('nl-NL', { maximumFractionDigits: 1 })} L per dag ÷ 8 dozen
                      </p>
                    </div>
                    <div className="rounded-md border bg-muted/5 px-3 py-2">
                      <p className="text-[9px] font-bold uppercase text-muted-foreground">Via week</p>
                      <p className="text-sm font-black">{fmtSchatting(doosSchatting.perWeek)}</p>
                      <p className="text-[9px] text-muted-foreground mt-0.5">
                        Gem. {doosSchatting.gemWeek.toLocaleString('nl-NL', { maximumFractionDigits: 1 })} L per week ÷ 54 dozen
                      </p>
                    </div>
                  </div>
                )}
                {doosSchatting.weken > 0 && (
                  <p className="text-[9px] text-muted-foreground mt-2">
                    Gebaseerd op {doosSchatting.weken} normale week{doosSchatting.weken === 1 ? '' : 'ken'} (zonder uitschieters zoals Pasen en Kerst). Hoe meer weekdata, hoe betrouwbaarder de schatting. Uitgangspunt voor de dooskolommen op de rest van de pagina: 1 doos = 5 liter, dus gemiddeld ± {Math.round(doosSchatting.gemWeek / 5)} dozen per week (jouw bestelling: ~54).
                  </p>
                )}
              </CardContent>
            </Card>

            {/* Week- en dagoverzicht naast elkaar */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Weekoverzicht */}
              <Card className="border shadow-sm overflow-hidden">
                <CardHeader className="py-2 px-3 bg-muted/5 border-b">
                  <CardTitle className="text-xs font-bold flex items-center gap-1.5 uppercase tracking-wider">
                    <Citrus className="h-3.5 w-3.5 text-primary" /> Per week
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                  <div className="overflow-auto max-h-[50vh]">
                    <table className="w-full text-[10px] border-collapse table-fixed">
                      <thead>
                        <tr className="bg-muted/50 sticky top-0 z-20 border-b">
                          <th className="bg-card px-1 py-1 text-center font-semibold w-10">Wk</th>
                          {SAP_ARTIKELEN.map(a => (
                            <th key={a.artikelNr} className="bg-card px-1 py-1 text-center font-semibold border-l w-12">{a.short}</th>
                          ))}
                          <th className="bg-card px-1 py-1 text-center font-semibold border-l w-14">Sap</th>
                          <th className="bg-card px-1 py-1 text-center font-semibold border-l w-12">Dozen</th>
                          <th className="bg-card px-1 py-1 text-center font-semibold border-l w-14">Omzet</th>
                        </tr>
                      </thead>
                      <tbody>
                        {weekRijen.map(r => {
                          const geselecteerd = geselecteerdeWeek?.week === r.week;
                          return (
                            <tr
                              key={r.week}
                              onClick={() => setWeek(r.week)}
                              className={cn(
                                'border-b cursor-pointer hover:bg-muted/10',
                                geselecteerd && 'bg-primary/10'
                              )}
                            >
                              <td className="px-1 text-center font-bold tabular-nums">{r.week}</td>
                              {SAP_ARTIKELEN.map(a => (
                                <td key={a.artikelNr} className="px-1 text-center tabular-nums border-l">
                                  {r.aantal[a.artikelNr] ? fmtAantal(r.aantal[a.artikelNr], r.weighed[a.artikelNr] ?? false) : '-'}
                                </td>
                              ))}
                              <td
                                className={cn(
                                  'px-1 text-center font-bold tabular-nums border-l',
                                  r.uitschieter && 'text-amber-600'
                                )}
                                style={{ backgroundColor: r.sap > 0 ? getCellColor(r.sap, weekStats) : '' }}
                                title={r.uitschieter ? 'Uitschieter' : undefined}
                              >
                                {r.sap > 0 ? fmtLiter(r.sap) : '-'}
                              </td>
                              <td className="px-1 text-center font-semibold tabular-nums border-l">
                                {r.sap > 0 ? `± ${Math.round(r.sap / 5)}` : '-'}
                              </td>
                              <td className="px-1 text-center tabular-nums border-l">{r.omzetTotaal > 0 ? fmtCompact(r.omzetTotaal) : '-'}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>

              {/* Dagoverzicht geselecteerde week */}
              <Card className="border shadow-sm overflow-hidden">
                <CardHeader className="py-2 px-3 bg-muted/5 border-b flex flex-row items-center justify-between">
                  <CardTitle className="text-xs font-bold flex items-center gap-1.5 uppercase tracking-wider">
                    <Droplets className="h-3.5 w-3.5 text-primary" /> Per dag
                  </CardTitle>
                  <Select value={String(geselecteerdeWeek?.week ?? '')} onValueChange={(v) => setWeek(Number(v))}>
                    <SelectTrigger className="h-7 w-[90px] text-xs font-bold border-none shadow-none focus:ring-0">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {weekRijen.map(r => (
                        <SelectItem key={r.week} value={String(r.week)}>Week {r.week}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </CardHeader>
                <CardContent className="p-0">
                  {!geselecteerdeWeek ? (
                    <div className="text-center text-xs text-muted-foreground py-8">Geen week met sapverkoop geselecteerd.</div>
                  ) : (
                    <table className="w-full text-[10px] border-collapse table-fixed">
                      <thead>
                        <tr className="bg-muted/50 border-b">
                          <th className="bg-card px-1 py-1 text-left font-semibold w-[70px]">Dag</th>
                          {SAP_ARTIKELEN.map(a => (
                            <th key={a.artikelNr} className="bg-card px-1 py-1 text-center font-semibold border-l w-12">{a.short}</th>
                          ))}
                          <th className="bg-card px-1 py-1 text-center font-semibold border-l w-14">Sap</th>
                          <th className="bg-card px-1 py-1 text-center font-semibold border-l w-12">Dozen</th>
                          <th className="bg-card px-1 py-1 text-center font-semibold border-l w-14">Omzet</th>
                        </tr>
                      </thead>
                      <tbody>
                        {SALE_DAYS.map(d => {
                          const dag = geselecteerdeWeek.dagen[d];
                          return (
                            <tr key={d} className="border-b">
                              <td className="px-1 text-left font-medium">{DAG_NAMEN[d]}</td>
                              {SAP_ARTIKELEN.map(a => (
                                <td key={a.artikelNr} className="px-1 text-center tabular-nums border-l">
                                  {dag.aantal[a.artikelNr] ? fmtAantal(dag.aantal[a.artikelNr], geselecteerdeWeek.weighed[a.artikelNr] ?? false) : '-'}
                                </td>
                              ))}
                              <td className="px-1 text-center font-semibold tabular-nums border-l">{dag.sap > 0 ? fmtLiter(dag.sap) : '-'}</td>
                              <td className="px-1 text-center font-semibold tabular-nums border-l">{dag.sap > 0 ? `± ${Math.round(dag.sap / 5)}` : '-'}</td>
                              <td className="px-1 text-center tabular-nums border-l">{dag.omzet > 0 ? fmtCompact(dag.omzet) : '-'}</td>
                            </tr>
                          );
                        })}
                        <tr className="border-t-2 font-bold">
                          <td className="px-1 text-left">Totaal</td>
                          {SAP_ARTIKELEN.map(a => (
                            <td key={a.artikelNr} className="px-1 text-center tabular-nums border-l">
                              {geselecteerdeWeek.aantal[a.artikelNr] ? fmtAantal(geselecteerdeWeek.aantal[a.artikelNr], geselecteerdeWeek.weighed[a.artikelNr] ?? false) : '-'}
                            </td>
                          ))}
                          <td className={cn(
                            'px-1 text-center tabular-nums border-l',
                            geselecteerdeWeek.uitschieter && 'text-amber-600'
                          )}>
                            {fmtLiter(geselecteerdeWeek.sap)}
                          </td>
                          <td className="px-1 text-center font-semibold tabular-nums border-l">
                            ± {Math.round(geselecteerdeWeek.sap / 5)}
                          </td>
                          <td className="px-1 text-center tabular-nums border-l">{fmtCompact(geselecteerdeWeek.omzetTotaal)}</td>
                        </tr>
                      </tbody>
                    </table>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Sap per week per dag (heatmap) */}
            <Card className="border shadow-sm overflow-hidden">
              <CardHeader className="py-2 px-3 bg-muted/5 border-b">
                <CardTitle className="text-xs font-bold flex items-center gap-1.5 uppercase tracking-wider">
                  <CalendarDays className="h-3.5 w-3.5 text-primary" /> Sap per week per dag — {jaar} (liters)
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-auto max-h-[50vh]">
                  <table className="w-full text-[10px] border-collapse table-fixed">
                    <thead>
                      <tr className="bg-muted/50 sticky top-0 z-20 border-b">
                        <th className="bg-card px-1 py-1 text-center font-semibold w-10">Wk</th>
                        {SALE_DAYS.map(d => (
                          <th key={d} className="bg-card px-1 py-1 text-center font-semibold border-l">{SALE_DAY_LABELS[d]}</th>
                        ))}
                        <th className="bg-card px-1 py-1 text-center font-semibold border-l w-14">Totaal</th>
                        <th className="bg-card px-1 py-1 text-center font-semibold border-l w-12">Dozen</th>
                      </tr>
                    </thead>
                    <tbody>
                      {weekRijen.map(r => {
                        const geselecteerd = geselecteerdeWeek?.week === r.week;
                        return (
                          <tr
                            key={r.week}
                            onClick={() => setWeek(r.week)}
                            className={cn('border-b cursor-pointer hover:bg-muted/10', geselecteerd && 'bg-primary/10')}
                          >
                            <td className="px-1 text-center font-bold tabular-nums">{r.week}</td>
                            {SALE_DAYS.map(d => {
                              const sap = r.dagen[d].sap;
                              return (
                                <td
                                  key={d}
                                  className="px-1 text-center tabular-nums border-l"
                                  style={{ backgroundColor: sap > 0 ? getCellColor(sap, dagStats) : '' }}
                                >
                                  {sap > 0 ? sap.toLocaleString('nl-NL', { maximumFractionDigits: 1 }) : '-'}
                                </td>
                              );
                            })}
                            <td
                              className={cn(
                                'px-1 text-center font-bold tabular-nums border-l',
                                r.uitschieter && 'text-amber-600'
                              )}
                              style={{ backgroundColor: r.sap > 0 ? getCellColor(r.sap, weekStats) : '' }}
                              title={r.uitschieter ? 'Uitschieter' : undefined}
                            >
                              {r.sap > 0 ? r.sap.toLocaleString('nl-NL', { maximumFractionDigits: 1 }) : '-'}
                            </td>
                            <td className="px-1 text-center font-semibold tabular-nums border-l">
                              {r.sap > 0 ? `± ${Math.round(r.sap / 5)}` : '-'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <p className="text-[9px] text-muted-foreground px-3 py-1.5">
                  Achtergrondkleur is een heatmap t.o.v. het dag- respectievelijk weekgemiddelde: rood = onder gemiddelde, groen = boven gemiddelde. Dozen = liters ÷ 5 (aanname: 1 doos ≈ 5 liter sap).
                </p>
              </CardContent>
            </Card>
          </>
        )}
      </main>
    </div>
  );
};

export default Sinaasappelsap;
