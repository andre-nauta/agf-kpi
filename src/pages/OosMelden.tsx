import { useEffect, useMemo, useState } from 'react';
import { Header } from '@/components/Header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Search, Trash2, CalendarDays, PackageOpen, Sunrise, Sun, Moon, Ban,
  ChevronLeft, ChevronRight,
} from 'lucide-react';
import { toast } from 'sonner';
import { getAvailableArticleWeeks, getArticleWeekData, initArticleStorage } from '@/lib/article-storage';
import { BESTELGROEPEN } from '@/lib/article-meta-types';
import { useArticleMetaFile, matchesArticleFilter } from '@/lib/use-article-meta';
import {
  OosStatus, OosRecord, OOS_STATUSES, oosStatusLabel, oosStatusKort,
  getOosByDate, getOosByWeek, getOosRecord,
  initOosStorage, saveOosRecordAsync, clearOosRecordAsync,
  todayIso, isoWeekDateRange,
} from '@/lib/oos-storage';

function getIsoWeek(date: Date) {
  const copy = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = copy.getUTCDay() || 7;
  copy.setUTCDate(copy.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(copy.getUTCFullYear(), 0, 1));
  return { year: copy.getUTCFullYear(), week: Math.ceil((((copy.getTime() - yearStart.getTime()) / 86400000) + 1) / 7) };
}

/** ISO-datum + n dagen, lokaal berekend (zomeruur bestand via 12:00). */
function isoOffsetDays(iso: string, days: number): string {
  const d = new Date(iso + 'T12:00:00');
  d.setDate(d.getDate() + days);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function allArticles() {
  const map = new Map<string, { omschrijving: string; inhoud: string }>();
  for (const period of getAvailableArticleWeeks()) {
    const data = getArticleWeekData(period.year, period.week);
    data?.articles.forEach(article => {
      if (!map.has(article.artikelNr) || article.omschrijving || article.inhoud) {
        map.set(article.artikelNr, { omschrijving: article.omschrijving, inhoud: article.inhoud });
      }
    });
  }
  return Array.from(map, ([artikelNr, details]) => ({ artikelNr, ...details })).sort((a, b) => a.artikelNr.localeCompare(b.artikelNr));
}

const STATUS_ICONS: Record<OosStatus, any> = {
  'hele-dag': Ban,
  vroeg: Sunrise,
  middag: Sun,
  avond: Moon,
};

const STATUS_STYLES: Record<OosStatus, { color: string; bg: string }> = {
  'hele-dag': { color: 'text-red-600', bg: 'bg-red-50 dark:bg-red-950/30' },
  vroeg: { color: 'text-orange-600', bg: 'bg-orange-50 dark:bg-orange-950/30' },
  middag: { color: 'text-yellow-600', bg: 'bg-yellow-50 dark:bg-yellow-950/30' },
  avond: { color: 'text-blue-600', bg: 'bg-blue-50 dark:bg-blue-950/30' },
};

function StatusIcon({ value }: { value: OosStatus }) {
  const Icon = STATUS_ICONS[value] ?? Ban;
  const style = STATUS_STYLES[value] ?? STATUS_STYLES['hele-dag'];
  return <Icon aria-hidden="true" className={`size-4 ${style.color}`} />;
}

function StatusOption({ value, label }: { value: OosStatus; label: string }) {
  const style = STATUS_STYLES[value];
  return (
    <div className="flex items-center gap-2">
      <span className={`flex size-7 items-center justify-center rounded-full ${style.bg}`}>
        <StatusIcon value={value} />
      </span>
      <span>{label}</span>
    </div>
  );
}

const DAGEN = ['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za'];

function dagLabel(datum: string): string {
  return DAGEN[new Date(datum + 'T12:00:00').getDay()];
}

function kortDatum(datum: string): string {
  return `${datum.slice(8, 10)}-${datum.slice(5, 7)}`;
}

export default function OosMelden() {
  const isoWeekVandaag = getIsoWeek(new Date());
  const [datum, setDatum] = useState(todayIso());
  const [weergave, setWeergave] = useState<'dag' | 'week'>('dag');
  const [year, setYear] = useState(isoWeekVandaag.year);
  const [week, setWeek] = useState(isoWeekVandaag.week);
  const [articles, setArticles] = useState<{ artikelNr: string; omschrijving: string; inhoud: string }[]>([]);
  const [search, setSearch] = useState('');
  const [bestelgroep, setBestelgroep] = useState('');
  const [selectedArticle, setSelectedArticle] = useState('');
  const [status, setStatus] = useState<OosStatus>('hele-dag');
  const [oosVersion, setOosVersion] = useState(0);
  const metaFile = useArticleMetaFile();

  useEffect(() => {
    initArticleStorage().then(() => setArticles(allArticles()));
    initOosStorage().then(() => setOosVersion(v => v + 1));
  }, []);

  const filteredArticles = useMemo(() => {
    const term = search.toLowerCase().trim();
    return articles
      .filter(article => matchesArticleFilter(article.artikelNr, metaFile.meta, bestelgroep, ''))
      .filter(article => !term || article.artikelNr.toLowerCase().includes(term) || article.omschrijving.toLowerCase().includes(term))
      .slice(0, 40);
  }, [articles, search, bestelgroep, metaFile]);

  const bestelgroepen = useMemo(() => Array.from(new Set<string>([
    ...BESTELGROEPEN,
    ...Object.values(metaFile.meta).map(meta => meta.bestelgroep as string | undefined).filter((group): group is string => Boolean(group)),
  ])), [metaFile]);

  // oosVersion in de dependency-lijst: elke mutatie verhoogt hem en forceert
  // zo een verse lezing uit de in-memory cache van oos-storage.
  const dagRecords = useMemo(() => getOosByDate(datum), [datum, oosVersion]);
  const weekRecords = useMemo(() => getOosByWeek(year, week), [year, week, oosVersion]);
  const records = weergave === 'dag' ? dagRecords : weekRecords;
  const bestaand = selectedArticle ? getOosRecord(datum, selectedArticle) : undefined;
  const artikelByNr = useMemo(() => new Map(articles.map(a => [a.artikelNr, a])), [articles]);

  async function saveOos() {
    if (!selectedArticle) {
      toast.error('Selecteer eerst een artikel');
      return;
    }
    await saveOosRecordAsync(selectedArticle, datum, status, 'hand');
    setOosVersion(v => v + 1);
    toast.success(bestaand ? 'OOS gewijzigd' : 'OOS opgeslagen');
    setSelectedArticle('');
    setSearch('');
  }

  async function removeOos(rec: OosRecord) {
    await clearOosRecordAsync(rec.datum, rec.artikelNr);
    setOosVersion(v => v + 1);
    toast.success('OOS verwijderd');
  }

  function changeWeek(direction: -1 | 1) {
    if (direction === -1 && week === 1) {
      setYear(currentYear => currentYear - 1);
      setWeek(53);
      return;
    }
    if (direction === 1 && week === 53) {
      setYear(currentYear => currentYear + 1);
      setWeek(1);
      return;
    }
    setWeek(currentWeek => currentWeek + direction);
  }

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="mx-auto flex w-full max-w-lg flex-col gap-4 p-4 pb-8">
        <div>
          <div className="flex items-center gap-2 text-primary"><PackageOpen className="size-5" /><h1 className="text-xl font-semibold">OOS melden</h1></div>
          <p className="mt-1 text-sm text-muted-foreground">Leg per artikel per dag vast wanneer het op was.</p>
        </div>

        <Card>
          <CardHeader className="pb-3"><CardTitle className="text-base">Nieuwe OOS</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-4">
            <fieldset className="flex flex-col gap-1"><legend className="text-xs font-medium text-muted-foreground">Bestelgroep</legend><div className="grid grid-cols-5 gap-1" role="group" aria-label="Bestelgroep kiezen">{bestelgroepen.slice(0, 5).map(group => { const selected = bestelgroep === group; return <button type="button" key={group} aria-pressed={selected} onClick={() => { setBestelgroep(selected ? '' : group); setSelectedArticle(''); }} className={`min-h-10 rounded-md border px-1 text-[10px] font-medium leading-tight transition-colors ${selected ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-muted/40 text-muted-foreground hover:bg-muted'}`}>{group}</button>; })}</div></fieldset>
            <div className="flex flex-col gap-1"><label className="text-xs font-medium text-muted-foreground" htmlFor="oos-artikel-zoeken">Artikel zoeken</label><div className="relative"><Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" /><Input id="oos-artikel-zoeken" value={search} onChange={e => { setSearch(e.target.value); setSelectedArticle(''); }} placeholder="Artikelnummer of omschrijving" className="pl-9" /></div></div>
            {(search || bestelgroep) && !selectedArticle && <div className="flex max-h-44 flex-col overflow-auto rounded-md border">{filteredArticles.length ? filteredArticles.map(article => <button type="button" key={article.artikelNr} className="flex flex-col gap-0.5 border-b p-3 text-left last:border-0 hover:bg-muted" onClick={() => { setSelectedArticle(article.artikelNr); setSearch(`${article.omschrijving || 'Geen omschrijving'} - ${article.inhoud || 'Inhoud onbekend'}`); const rec = getOosRecord(datum, article.artikelNr); if (rec) setStatus(rec.status); }}><span className="text-sm font-medium">{article.omschrijving || 'Geen omschrijving'}{article.inhoud && <span className="ml-1 text-[11px] font-normal text-muted-foreground">{article.inhoud}</span>}</span><span className="text-sm font-medium text-muted-foreground">{article.artikelNr}</span></button>) : <p className="p-3 text-sm text-muted-foreground">Geen artikelen gevonden.</p>}</div>}
            <fieldset className="flex flex-col gap-1"><legend className="text-xs font-medium text-muted-foreground">Wanneer op</legend><div className="grid grid-cols-2 gap-2" role="group" aria-label="Wanneer op kiezen">{OOS_STATUSES.map(item => { const selected = status === item.value; const style = STATUS_STYLES[item.value]; return <button type="button" key={item.value} aria-pressed={selected} onClick={() => setStatus(item.value)} className={`flex min-h-12 items-center gap-2 rounded-md border px-2 text-left text-xs font-medium transition-colors ${selected ? `border-current ${style.color} ${style.bg}` : 'border-border bg-muted/40 text-muted-foreground hover:bg-muted'}`}><span className={`flex size-7 shrink-0 items-center justify-center rounded-full ${style.bg}`}><StatusIcon value={item.value} /></span><span className="leading-tight">{item.label}</span></button>; })}</div></fieldset>
            <div className="flex flex-col gap-1">
              <label htmlFor="oos-datum" className="text-xs font-medium text-muted-foreground">Datum</label>
              <div className="flex items-center gap-1">
                <Button type="button" variant="ghost" size="icon" className="size-9 shrink-0" onClick={() => setDatum(d => isoOffsetDays(d, -1))} aria-label="Vorige dag"><ChevronLeft className="size-4" /></Button>
                <Input id="oos-datum" type="date" value={datum} onChange={e => setDatum(e.target.value || todayIso())} />
                <Button type="button" variant="ghost" size="icon" className="size-9 shrink-0" onClick={() => setDatum(d => isoOffsetDays(d, 1))} aria-label="Volgende dag"><ChevronRight className="size-4" /></Button>
              </div>
              <div className="flex gap-2">
                <Button type="button" variant="outline" size="sm" className="flex-1" onClick={() => setDatum(todayIso())}>Vandaag</Button>
                <Button type="button" variant="outline" size="sm" className="flex-1" onClick={() => setDatum(isoOffsetDays(todayIso(), -1))}>Gisteren</Button>
              </div>
            </div>
            {bestaand && <p className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">Dit artikel staat op deze dag al geregistreerd als: <span className="font-medium">{oosStatusLabel(bestaand.status)}</span>. Opslaan wijzigt de registratie.</p>}
            <Button onClick={saveOos}>{bestaand ? 'OOS wijzigen' : 'OOS toevoegen'}</Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base"><CalendarDays className="size-4" />{weergave === 'dag' ? 'OOS deze dag' : 'OOS deze week'}</CardTitle>
              <div className="flex items-center gap-2">
                <Badge variant="secondary">{records.length}</Badge>
                <div className="flex rounded-md border" role="group" aria-label="Weergave kiezen">
                  <button type="button" aria-pressed={weergave === 'dag'} onClick={() => setWeergave('dag')} className={`px-2.5 py-1 text-xs font-medium transition-colors ${weergave === 'dag' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'}`}>Dag</button>
                  <button type="button" aria-pressed={weergave === 'week'} onClick={() => setWeergave('week')} className={`px-2.5 py-1 text-xs font-medium transition-colors ${weergave === 'week' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'}`}>Week</button>
                </div>
              </div>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {weergave === 'week' && (
              <div className="flex items-center gap-1">
                <Button variant="ghost" size="icon" className="size-8" onClick={() => changeWeek(-1)} aria-label="Vorige week"><ChevronLeft className="size-4" /></Button>
                <span className="flex-1 text-center text-sm font-medium">Week {week}</span>
                <Button variant="ghost" size="icon" className="size-8" onClick={() => changeWeek(1)} aria-label="Volgende week"><ChevronRight className="size-4" /></Button>
              </div>
            )}
            {records.map(rec => {
              const style = STATUS_STYLES[rec.status] ?? STATUS_STYLES['hele-dag'];
              const article = artikelByNr.get(rec.artikelNr);
              const meta = metaFile.meta[rec.artikelNr];
              return (
                <div key={rec.key} className="flex items-center gap-2 rounded-md border px-2.5 py-2">
                  <div className="flex w-16 shrink-0 flex-col items-center gap-0.5" title={oosStatusLabel(rec.status)}>
                    <span className={`flex size-7 items-center justify-center rounded-full ${style.bg}`}><StatusIcon value={rec.status} /></span>
                    <span className={`line-clamp-2 w-full text-center text-[9px] font-medium leading-3 ${style.color}`}>{oosStatusKort(rec.status)}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-sm font-medium leading-5">{article?.omschrijving || `Artikel ${rec.artikelNr}`}{article?.inhoud && <span className="ml-1 text-[11px] font-normal text-muted-foreground">{article.inhoud}</span>}</p>
                    <p className="text-[11px] leading-4 text-muted-foreground">{weergave === 'week' && <span className="font-medium">{dagLabel(rec.datum)} {kortDatum(rec.datum)} · </span>}{rec.artikelNr}</p>
                    <div className="flex min-w-0 flex-wrap gap-x-2 text-[10px] leading-4 text-muted-foreground"><span className="truncate">{meta?.bestelgroep || 'Geen bestelgroep'}</span>{meta?.tags?.length ? <span className="truncate">{meta.tags.join(', ')}</span> : <span>Geen tag</span>}</div>
                  </div>
                  <Button variant="ghost" size="icon" className="size-7 shrink-0" onClick={() => removeOos(rec)} aria-label={`Verwijder OOS voor ${rec.artikelNr} op ${rec.datum}`}><Trash2 className="size-3.5" /></Button>
                </div>
              );
            })}
            {!records.length && <p className="py-4 text-center text-sm text-muted-foreground">{weergave === 'dag' ? 'Nog geen OOS geregistreerd voor deze dag.' : 'Nog geen OOS geregistreerd in deze week.'}</p>}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
