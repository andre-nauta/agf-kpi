import { useMemo, useState } from 'react';
import { Header } from '@/components/Header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ArticleFilterBar } from '@/components/ArticleFilterBar';
import { useArticleMetaFile } from '@/lib/use-article-meta';
import { getAllOos, getOosByWeek } from '@/lib/oos-storage';
import { getAvailableArticleWeeks } from '@/lib/article-storage';
import { getMergedWeekArticleData, resolveArtikelNr } from '@/lib/article-links';
import {
  computeOosOverzicht,
  datumToIsoWeek,
  OosWeekInput,
  OosWeekPeriod,
} from '@/lib/oos-overzicht';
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
  { value: '12', label: 'Laatste 12 weken' },
  { value: '26', label: 'Laatste 26 weken' },
  { value: '52', label: 'Laatste 52 weken' },
  { value: 'all', label: 'Alle weken' },
];

function fmtPct(n: number) {
  return `${n.toFixed(1).replace('.', ',')}%`;
}

export default function OosOverzicht() {
  const [bgFilter, setBgFilter] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [periode, setPeriode] = useState('12');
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

  const chartData = useMemo(
    () => overzicht.perWeek.map(w => ({
      label: `W${w.week}`,
      year: w.year,
      week: w.week,
      oosDagen: w.oosDagen,
      percentage: Math.round(w.percentage * 10) / 10,
    })),
    [overzicht],
  );

  const top10 = useMemo(
    () => overzicht.perArticle.slice(0, 10).map(a => ({
      naam: a.omschrijving || a.artikelNr,
      oosDagen: a.oosDagen,
    })),
    [overzicht],
  );

  const topArtikel = overzicht.perArticle[0];
  const { totaal } = overzicht;

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="max-w-[1400px] mx-auto p-3 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-sm font-bold flex items-center gap-1.5 mr-2">
            <PackageOpen className="h-4 w-4 text-primary" /> OOS overzicht
          </h1>
          <Select value={periode} onValueChange={setPeriode}>
            <SelectTrigger className="w-40 h-7 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              {PERIODE_OPTIES.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
            </SelectContent>
          </Select>
          <ArticleFilterBar
            bestelgroep={bgFilter}
            tag={tagFilter}
            onChange={c => {
              if (c.bestelgroep !== undefined) setBgFilter(c.bestelgroep);
              if (c.tag !== undefined) setTagFilter(c.tag);
            }}
          />
        </div>

        {allWeeks.length === 0 ? (
          <Card><CardContent className="p-6 text-xs text-muted-foreground">
            Er zijn nog geen verkoopweken of OOS-registraties gevonden.
          </CardContent></Card>
        ) : (
          <>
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

            <Card>
              <CardHeader className="py-2 px-3 border-b">
                <CardTitle className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                  <BarChart3 className="h-3.5 w-3.5 text-primary" /> OOS per week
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
                    <Bar yAxisId="links" dataKey="oosDagen" name="OOS-dagen" fill="hsl(var(--primary))" isAnimationActive={false} />
                    <Line yAxisId="rechts" dataKey="percentage" name="OOS %" stroke="hsl(var(--destructive))" strokeWidth={2} dot={{ r: 2 }} isAnimationActive={false} />
                  </ComposedChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <div className="grid lg:grid-cols-2 gap-3">
              <Card>
                <CardHeader className="py-2 px-3 border-b">
                  <CardTitle className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5 text-primary" /> Vaakst OOS artikelen (top 10)
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-2" style={{ height: Math.max(180, top10.length * 28 + 40) }}>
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
              <CardContent className="p-0 overflow-auto max-h-[50vh]">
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
          </>
        )}
      </main>
    </div>
  );
}
