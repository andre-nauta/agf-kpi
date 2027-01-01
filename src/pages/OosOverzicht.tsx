import { useMemo, useState } from 'react';
import { Header } from '@/components/Header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ArticleFilterBar } from '@/components/ArticleFilterBar';
import { OosWeekDetail } from '@/components/OosWeekDetail';
import { OosWeekMatrix } from '@/components/OosWeekMatrix';
import { OosKalender } from '@/components/OosKalender';
import { useArticleMetaFile, matchesArticleFilter } from '@/lib/use-article-meta';
import { getAllOos, getOosByWeek, isoWeekDateRange, OosRecord } from '@/lib/oos-storage';
import { getAvailableArticleWeeks } from '@/lib/article-storage';
import { getMergedWeekArticleData, resolveArtikelNr } from '@/lib/article-links';
import { bestelgroepKleur } from '@/lib/article-meta-types';
import {
  computeOosGroepWeekCards,
  computeOosOverzicht,
  computeOosTotaalWeekCard,
  datumToIsoWeek,
  OosGroepWeekCard,
  OosWeekInput,
  OosWeekPeriod,
} from '@/lib/oos-overzicht';
import { DAYS, DAY_LABELS, type Day } from '@/lib/kpi-types';
import { getDateFromWeekAndDay } from '@/lib/weather-service';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, BarChart3, CalendarDays, Columns, PackageOpen, Percent } from 'lucide-react';
import { cn } from '@/lib/utils';

const PERIODE_OPTIES = [
  { value: '4', label: 'Laatste 4 weken' },
  { value: '8', label: 'Laatste 8 weken' },
  { value: '12', label: 'Laatste 12 weken' },
  { value: '26', label: 'Laatste 26 weken' },
  { value: '52', label: 'Laatste 52 weken' },
  { value: 'all', label: 'Alle weken' },
];

function fmtPct(n: number) {
  return `${n.toFixed(1).replace('.', ',')}%`;
}

const DAY_COLORS: Record<Day, string> = {
  maandag: 'hsl(var(--chart-day-ma))',
  dinsdag: 'hsl(var(--chart-day-di))',
  woensdag: 'hsl(var(--chart-day-wo))',
  donderdag: 'hsl(var(--chart-day-do))',
  vrijdag: 'hsl(var(--chart-day-vr))',
  zaterdag: 'hsl(var(--chart-day-za))',
};

function GroepWeekCardView({ g, totaal = false }: { g: OosGroepWeekCard; totaal?: boolean }) {
  return (
    <Card
      className="border-l-4 p-3"
      style={{ borderLeftColor: totaal ? 'hsl(var(--foreground))' : bestelgroepKleur(g.bestelgroep) }}
    >
      <div className="flex items-start justify-between gap-2 mb-1">
        <p className="text-[10px] font-bold uppercase text-muted-foreground truncate" title={g.bestelgroep}>
          {g.bestelgroep}
        </p>
        <div className="text-right shrink-0">
          <p className="text-lg font-bold leading-tight text-foreground">
            {g.verkochteArtikelen > 0 ? fmtPct(g.legeVakkenPercentage) : '-'}
          </p>
          <p className="text-[9px] uppercase font-bold text-muted-foreground leading-tight">lege vakken</p>
        </div>
      </div>
      <div className="mt-1 space-y-0.5 text-[10px]">
        <div className="flex items-center justify-between gap-1">
          <span className="text-muted-foreground">Artikelen met OOS</span>
          <span className="font-semibold">{g.artikelenMetOos}</span>
        </div>
        <div className="flex items-center justify-between gap-1">
          <span className="text-muted-foreground">Totaal aantal artikelen</span>
          <span className="font-semibold">{g.verkochteArtikelen}</span>
        </div>
        <div className="flex items-center justify-between gap-1">
          <span className="text-muted-foreground">% artikelen OOS</span>
          <span className="font-semibold">
            {g.verkochteArtikelen > 0 ? fmtPct(g.percentage) : '-'}
          </span>
        </div>
        <div className="flex items-center justify-between gap-1 border-t pt-0.5 mt-0.5">
          <span className="text-muted-foreground">Meerdere keren OOS</span>
          <span className="font-semibold">{g.meerdereKeerOos}</span>
        </div>
      </div>
    </Card>
  );
}

export default function OosOverzicht() {
  const [bgFilter, setBgFilter] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [periode, setPeriode] = useState('12');
  const [tab, setTab] = useState('periode');
  const metaFile = useArticleMetaFile();

  const allWeeks = useMemo(() => {
    const map = new Map<string, OosWeekPeriod>();
    for (const w of getAvailableArticleWeeks()) map.set(`${w.year}-W${w.week}`, w);
    for (const r of getAllOos()) {
      const p = datumToIsoWeek(r.datum);
      map.set(`${p.year}-W${p.week}`, p);
    }
    return [...map.values()].sort((a, b) => (a.year !== b.year ? a.year - b.year : a.week - b.week));
  }, []);

  const weken = useMemo(() => {
    if (periode === 'all') return allWeeks;
    return allWeeks.slice(-parseInt(periode));
  }, [allWeeks, periode]);

  const overzicht = useMemo(() => {
    const inputs: OosWeekInput[] = weken.map(w => {
      const data = getMergedWeekArticleData(w.year, w.week);
      const articles = (data?.articles ?? []).map(a => ({
        artikelNr: resolveArtikelNr(a.artikelNr),
        totaalAantal: a.totaalAantal,
        omschrijving: a.omschrijving,
        merk: a.merk,
        inhoud: a.inhoud,
      }));
      const oos = getOosByWeek(w.year, w.week).map(r => ({
        artikelNr: resolveArtikelNr(r.artikelNr),
        datum: r.datum,
      }));
      return { year: w.year, week: w.week, articles, oos };
    });
    return computeOosOverzicht(inputs, metaFile.meta, { bestelgroep: bgFilter, tag: tagFilter });
  }, [weken, metaFile, bgFilter, tagFilter]);

  const top10 = useMemo(
    () => overzicht.perArticle.slice(0, 10).map(a => ({
      naam: a.omschrijving ? `${a.omschrijving}${a.inhoud ? ` (${a.inhoud})` : ''}` : a.artikelNr,
      oosDagen: a.oosDagen,
    })),
    [overzicht],
  );

  const oosRecords = useMemo(() => {
    const seen = new Set<string>();
    const out: OosRecord[] = [];
    for (const r of getAllOos()) {
      const nr = resolveArtikelNr(r.artikelNr);
      if (!matchesArticleFilter(nr, metaFile.meta, bgFilter, tagFilter)) continue;
      const k = `${r.datum}|${nr}`;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push({ ...r, artikelNr: nr });
    }
    return out;
  }, [metaFile, bgFilter, tagFilter]);

  const recordsByDatum = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of oosRecords) map.set(r.datum, (map.get(r.datum) ?? 0) + 1);
    return map;
  }, [oosRecords]);

  const chartData = useMemo(() => {
    const pctByKey = new Map(overzicht.perWeek.map(w => [`${w.year}-W${w.week}`, w.percentage]));
    return weken.map(w => {
      const row: Record<string, number | string> = {
        label: `W${w.week}`,
        year: w.year,
        week: w.week,
        percentage: Math.round((pctByKey.get(`${w.year}-W${w.week}`) ?? 0) * 10) / 10,
      };
      for (const day of DAYS) {
        const date = getDateFromWeekAndDay(w.year, w.week, day);
        row[day] = date ? (recordsByDatum.get(date) ?? 0) : 0;
      }
      return row;
    });
  }, [weken, overzicht, recordsByDatum]);

  const detailWeekOptions = useMemo(() => {
    const map = new Map<string, OosWeekPeriod>();
    for (const r of oosRecords) {
      const p = datumToIsoWeek(r.datum);
      map.set(`${p.year}-W${p.week}`, p);
    }
    return [...map.entries()]
      .sort((a, b) => (a[1].year !== b[1].year ? b[1].year - a[1].year : b[1].week - a[1].week))
      .map(([key, p]) => ({ key, label: `${p.year} week ${p.week}` }));
  }, [oosRecords]);

  const [detailWeekChoice, setDetailWeekChoice] = useState('');
  const detailWeekKey = detailWeekOptions.some(o => o.key === detailWeekChoice)
    ? detailWeekChoice
    : (detailWeekOptions[0]?.key ?? '');

  const detailWeekRecords = useMemo(() => {
    if (!detailWeekKey) return [];
    const [y, w] = detailWeekKey.split('-W').map(Number);
    const { start, end } = isoWeekDateRange(y, w);
    return oosRecords.filter(r => r.datum >= start && r.datum <= end);
  }, [detailWeekKey, oosRecords]);

  const groepWeekInput = useMemo((): OosWeekInput | null => {
    if (!detailWeekKey) return null;
    const [y, w] = detailWeekKey.split('-W').map(Number);
    const data = getMergedWeekArticleData(y, w);
    const articles = (data?.articles ?? []).map(a => ({
      artikelNr: resolveArtikelNr(a.artikelNr),
      totaalAantal: a.totaalAantal,
    }));
    const { start, end } = isoWeekDateRange(y, w);
    const oos = getAllOos()
      .filter(r => r.datum >= start && r.datum <= end)
      .map(r => ({ artikelNr: resolveArtikelNr(r.artikelNr), datum: r.datum }));
    return { year: y, week: w, articles, oos };
  }, [detailWeekKey]);

  const groepCards = useMemo(
    () => (groepWeekInput ? computeOosGroepWeekCards(groepWeekInput, metaFile.meta, tagFilter) : []),
    [groepWeekInput, metaFile, tagFilter],
  );

  const totaalCard = useMemo(
    () => (groepWeekInput ? computeOosTotaalWeekCard(groepWeekInput, metaFile.meta, tagFilter) : null),
    [groepWeekInput, metaFile, tagFilter],
  );

  const kalenderJaren = useMemo(() => {
    const set = new Set<number>();
    for (const r of oosRecords) set.add(Number(r.datum.slice(0, 4)));
    return [...set].sort((a, b) => b - a);
  }, [oosRecords]);

  const [kalenderJaarChoice, setKalenderJaarChoice] = useState(0);
  const kalenderJaar = kalenderJaren.includes(kalenderJaarChoice)
    ? kalenderJaarChoice
    : (kalenderJaren[0] ?? new Date().getFullYear());

  const topArtikel = overzicht.perArticle[0];
  const { totaal } = overzicht;

  return (
    <div className="min-h-dvh bg-background">
      <Header />
      <main className="max-w-[1400px] mx-auto p-3 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-sm font-bold flex items-center gap-1.5 mr-2">
            <PackageOpen className="h-4 w-4 text-primary" /> OOS overzicht
          </h1>
          <ArticleFilterBar
            bestelgroep={bgFilter}
            tag={tagFilter}
            onChange={c => {
              if (c.bestelgroep !== undefined) setBgFilter(c.bestelgroep);
              if (c.tag !== undefined) setTagFilter(c.tag);
            }}
          />
        </div>

        {oosRecords.length > 0 && kalenderJaren.length > 0 && (
          <OosKalender
            year={kalenderJaar}
            years={kalenderJaren}
            onYearChange={setKalenderJaarChoice}
            records={oosRecords}
            meta={metaFile.meta}
          />
        )}

        {allWeeks.length === 0 ? (
          <Card><CardContent className="p-6 text-xs text-muted-foreground">
            Er zijn nog geen verkoopweken of OOS-registraties gevonden.
          </CardContent></Card>
        ) : (
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList className="h-8">
              <TabsTrigger value="periode" className="text-xs px-3 py-1">Periode</TabsTrigger>
              <TabsTrigger value="week" className="text-xs px-3 py-1">Week details</TabsTrigger>
            </TabsList>

            <TabsContent value="periode" className="mt-3 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Select value={periode} onValueChange={setPeriode}>
                  <SelectTrigger className="w-40 h-7 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {PERIODE_OPTIES.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <Card className="p-3">
                  <div className="flex items-center gap-1 mb-1"><PackageOpen className="h-3 w-3 text-muted-foreground" /><p className="text-[9px] uppercase font-bold text-muted-foreground">OOS-dagen</p></div>
                  <p className="text-lg font-bold">{totaal.oosDagen}</p>
                  <p className="text-[9px] text-muted-foreground">van {totaal.artikelDagen} artikel-dagen</p>
                </Card>
                <Card className="p-3">
                  <div className="flex items-center gap-1 mb-1"><Percent className="h-3 w-3 text-muted-foreground" /><p className="text-[9px] uppercase font-bold text-muted-foreground">Lege vakken</p></div>
                  <p className={cn('text-lg font-bold', totaal.percentage > 5 && 'text-destructive')}>{fmtPct(totaal.percentage)}</p>
                  <p className="text-[9px] text-muted-foreground">OOS-dagen / artikel-dagen</p>
                </Card>
                <Card className="p-3">
                  <div className="flex items-center gap-1 mb-1"><CalendarDays className="h-3 w-3 text-muted-foreground" /><p className="text-[9px] uppercase font-bold text-muted-foreground">Weken met OOS</p></div>
                  <p className="text-lg font-bold">{totaal.wekenMetOos} <span className="text-xs font-normal text-muted-foreground">van {overzicht.perWeek.length}</span></p>
                  <p className="text-[9px] text-muted-foreground">in de geselecteerde periode</p>
                </Card>
                <Card className="p-3">
                  <div className="flex items-center gap-1 mb-1"><AlertTriangle className="h-3 w-3 text-muted-foreground" /><p className="text-[9px] uppercase font-bold text-muted-foreground">Vaakst OOS</p></div>
                  <p className="text-lg font-bold truncate">{topArtikel ? (topArtikel.omschrijving || topArtikel.artikelNr) : '-'}</p>
                  <p className="text-[9px] text-muted-foreground">{topArtikel ? `${topArtikel.oosDagen} OOS-dagen in ${topArtikel.wekenMetOos} weken` : 'geen registraties'}</p>
                </Card>
              </div>

              {totaal.oosDagen === 0 && (
                <Card><CardContent className="p-4 text-xs text-muted-foreground">
                  Geen OOS-registraties in de geselecteerde periode{bgFilter || tagFilter ? ' (met de actieve filters)' : ''}.
                </CardContent></Card>
              )}

              {totaal.oosDagen > 0 && (
                <Card>
                  <CardHeader className="py-2 px-3 border-b">
                    <CardTitle className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                      <BarChart3 className="h-3.5 w-3.5 text-primary" /> OOS per week, gestapeld per dag
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-2 h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={chartData} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
                        <CartesianGrid stroke="hsl(var(--border))" strokeOpacity={0.7} strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="label" fontSize={9} tickLine={false} interval={Math.max(0, Math.floor(chartData.length / 26))} />
                        <YAxis yAxisId="links" fontSize={9} tickLine={false} allowDecimals={false} />
                        <YAxis yAxisId="rechts" orientation="right" fontSize={9} tickLine={false} tickFormatter={(v: number) => `${v}%`} />
                        <Tooltip
                          contentStyle={{ fontSize: 10, padding: '4px 6px' }}
                          labelFormatter={(_label, payload) => {
                            const p = payload?.[0]?.payload;
                            return p ? `${p.year} - week ${p.week}` : _label;
                          }}
                          formatter={(v: number, name: string) => [name === 'OOS %' ? fmtPct(v) : v, name]}
                        />
                        <Legend wrapperStyle={{ fontSize: 9 }} iconSize={7} />
                        {DAYS.map(day => (
                          <Bar
                            key={day}
                            yAxisId="links"
                            dataKey={day}
                            name={DAY_LABELS[day]}
                            stackId="oos"
                            fill={DAY_COLORS[day]}
                            isAnimationActive={false}
                          />
                        ))}
                        <Line yAxisId="rechts" dataKey="percentage" name="OOS %" stroke="hsl(var(--destructive))" strokeWidth={2} dot={{ r: 2 }} isAnimationActive={false} />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>
              )}

              <div className="grid gap-3">
                <Card>
                  <CardHeader className="py-2 px-3 border-b">
                    <CardTitle className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                      <Columns className="h-3.5 w-3.5 text-primary" /> Per bestelgroep
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-0 overflow-auto max-h-[320px]">
                    <table className="w-full text-[10px] border-collapse">
                      <thead>
                        <tr className="bg-muted/50 border-b sticky top-0 z-10">
                          <th className="bg-card px-2 py-2 text-left font-semibold">Bestelgroep</th>
                          <th className="bg-card px-1 py-2 text-right font-semibold border-l">Artikelen</th>
                          <th className="bg-card px-1 py-2 text-right font-semibold border-l">OOS-dagen</th>
                          <th className="bg-card px-1 py-2 text-right font-semibold border-l">Artikel-dagen</th>
                          <th className="bg-card px-1 py-2 text-right font-semibold border-l">Lege vakken</th>
                        </tr>
                      </thead>
                      <tbody>
                        {overzicht.perGroup.map(g => (
                          <tr key={g.bestelgroep} className={cn('border-b hover:bg-muted/30', g.bestelgroep === bgFilter && 'bg-primary/5')}>
                            <td className="px-2 py-1 font-medium">{g.bestelgroep}</td>
                            <td className="px-1 py-1 text-right border-l text-muted-foreground">{g.verkochteArtikelen}</td>
                            <td className="px-1 py-1 text-right border-l font-bold">{g.oosDagen}</td>
                            <td className="px-1 py-1 text-right border-l text-muted-foreground">{g.artikelDagen}</td>
                            <td className={cn('px-1 py-1 text-right border-l font-bold', g.percentage > 5 ? 'text-destructive' : 'text-primary')}>
                              {g.artikelDagen > 0 ? fmtPct(g.percentage) : '-'}
                            </td>
                          </tr>
                        ))}
                        {overzicht.perGroup.length === 0 && (
                          <tr><td colSpan={5} className="px-2 py-4 text-muted-foreground">Geen data in deze periode.</td></tr>
                        )}
                      </tbody>
                    </table>
                    {bgFilter && (
                      <p className="px-2 py-1.5 text-[9px] text-muted-foreground border-t">
                        Het bestelgroepfilter is op deze tabel niet toegepast, zodat je groepen kunt vergelijken; het tagfilter wel.
                      </p>
                    )}
                  </CardContent>
                </Card>
              </div>

              <Card>
                <CardHeader className="py-2 px-3 border-b">
                  <CardTitle className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                    <PackageOpen className="h-3.5 w-3.5 text-primary" /> Artikelen met OOS ({overzicht.perArticle.length})
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-0 overflow-auto max-h-[50dvh]">
                  <table className="w-full text-[10px] border-collapse">
                    <thead>
                      <tr className="bg-muted/50 border-b sticky top-0 z-10">
                        <th className="bg-card px-2 py-2 text-left font-semibold">Art.nr</th>
                        <th className="bg-card px-1 py-2 text-left font-semibold">Product</th>
                        <th className="bg-card px-1 py-2 text-left font-semibold border-l">Bestelgroep</th>
                        <th className="bg-card px-1 py-2 text-right font-semibold border-l">OOS-dagen</th>
                        <th className="bg-card px-1 py-2 text-right font-semibold border-l">Weken OOS</th>
                        <th className="bg-card px-1 py-2 text-right font-semibold border-l">Artikel-dagen</th>
                        <th className="bg-card px-1 py-2 text-right font-semibold border-l">Lege vakken</th>
                      </tr>
                    </thead>
                    <tbody>
                      {overzicht.perArticle.map(a => (
                        <tr key={a.artikelNr} className="border-b hover:bg-muted/30">
                          <td className="px-2 py-1 text-muted-foreground">{a.artikelNr}</td>
                          <td className="px-1 py-1 font-medium">
                            {a.omschrijving || '-'}
                            {a.inhoud && <span className="text-muted-foreground"> ({a.inhoud})</span>}
                          </td>
                          <td className="px-1 py-1 border-l text-muted-foreground">{a.bestelgroep}</td>
                          <td className="px-1 py-1 text-right border-l font-bold">{a.oosDagen}</td>
                          <td className="px-1 py-1 text-right border-l text-muted-foreground">{a.wekenMetOos}</td>
                          <td className="px-1 py-1 text-right border-l text-muted-foreground">{a.artikelDagen}</td>
                          <td className={cn('px-1 py-1 text-right border-l font-bold', a.percentage > 5 ? 'text-destructive' : 'text-primary')}>
                            {a.artikelDagen > 0 ? fmtPct(a.percentage) : '-'}
                          </td>
                        </tr>
                      ))}
                      {overzicht.perArticle.length === 0 && (
                        <tr><td colSpan={7} className="px-2 py-4 text-muted-foreground">Geen OOS-registraties in deze periode.</td></tr>
                      )}
                    </tbody>
                  </table>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="py-2 px-3 border-b">
                  <CardTitle className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5 text-primary" /> Vaakst OOS artikelen (top 10)
                  </CardTitle>
                </CardHeader>
                <CardContent
                  className="p-2"
                  style={top10.length > 0 ? { height: Math.max(180, top10.length * 28 + 40) } : undefined}
                >
                  {top10.length === 0 ? (
                    <p className="text-xs text-muted-foreground p-4">Geen OOS-registraties.</p>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={top10} layout="vertical" margin={{ top: 0, right: 16, left: 8, bottom: 0 }}>
                        <CartesianGrid stroke="hsl(var(--border))" strokeOpacity={0.7} strokeDasharray="3 3" horizontal={false} />
                        <XAxis type="number" fontSize={9} tickLine={false} allowDecimals={false} />
                        <YAxis type="category" dataKey="naam" fontSize={9} width={140} tickLine={false} />
                        <Tooltip contentStyle={{ fontSize: 10, padding: '4px 6px' }} formatter={(v: number) => [v, 'OOS-dagen']} />
                        <Bar dataKey="oosDagen" fill="hsl(var(--primary))" isAnimationActive={false} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="week" className="mt-3 space-y-3">
              {oosRecords.length === 0 ? (
                <Card><CardContent className="p-4 text-xs text-muted-foreground">
                  Geen OOS-registraties{bgFilter || tagFilter ? ' (met de actieve filters)' : ''}.
                </CardContent></Card>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <CalendarDays className="h-3.5 w-3.5 text-muted-foreground" />
                    <span className="text-xs font-bold">Week</span>
                    <Select value={detailWeekKey} onValueChange={setDetailWeekChoice}>
                      <SelectTrigger className="w-36 h-7 text-xs"><SelectValue placeholder="Kies week" /></SelectTrigger>
                      <SelectContent>
                        {detailWeekOptions.map(o => <SelectItem key={o.key} value={o.key}>{o.label}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>

                  {totaalCard && (
                    <div className="space-y-2">
                      <h2 className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                        <Columns className="h-3.5 w-3.5 text-primary" />
                        Per bestelgroep — week {detailWeekKey.split('-W')[1]} ({detailWeekKey.split('-W')[0]})
                      </h2>
                      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 items-start gap-3">
                        <GroepWeekCardView g={totaalCard} totaal />
                        {groepCards.map(g => <GroepWeekCardView key={g.bestelgroep} g={g} />)}
                      </div>
                      {bgFilter && (
                        <p className="text-[9px] text-muted-foreground">
                          Alle bestelgroepen worden getoond (het bestelgroepfilter is hier niet toegepast); het tagfilter wel.
                        </p>
                      )}
                    </div>
                  )}

                  <OosWeekMatrix weekKey={detailWeekKey} records={detailWeekRecords} meta={metaFile.meta} />

                  <OosWeekDetail weekKey={detailWeekKey} records={detailWeekRecords} meta={metaFile.meta} />
                </>
              )}
            </TabsContent>
          </Tabs>
        )}
      </main>
    </div>
  );
}
