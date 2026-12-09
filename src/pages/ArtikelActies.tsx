import { useEffect, useMemo, useState } from 'react';
import { Header } from '@/components/Header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Search, Tag, Trash2, CalendarDays, Megaphone, ChevronLeft, ChevronRight, Download } from 'lucide-react';
import { toast } from 'sonner';
import { getAvailableArticleWeeks, getArticleWeekData, initArticleStorage } from '@/lib/article-storage';
import { ActieType } from '@/lib/article-types';
import { BESTELGROEPEN } from '@/lib/article-meta-types';
import { useArticleMetaFile, matchesArticleFilter } from '@/lib/use-article-meta';
import { clearArtikelActieOverride, getAllArticleActies, initArticleActies, saveArtikelActieOverrideAsync } from '@/lib/article-actie-storage';

const ACTIONS: { value: ActieType; label: string }[] = [
  { value: 'week', label: 'Week actie' },
  { value: 'weekend', label: 'Weekend actie' },
  { value: 'weekend-nieuwsbrief', label: 'Weekend nieuwsbrief' },
  { value: 'eigen-actie', label: 'Eigen actie' },
];

function getIsoWeek(date: Date) {
  const copy = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = copy.getUTCDay() || 7;
  copy.setUTCDate(copy.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(copy.getUTCFullYear(), 0, 1));
  return { year: copy.getUTCFullYear(), week: Math.ceil((((copy.getTime() - yearStart.getTime()) / 86400000) + 1) / 7) };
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

function actionLabel(value: ActieType) {
  return ACTIONS.find(action => action.value === value)?.label ?? value;
}

const ACTION_STYLES: Record<ActieType, { color: string; bg: string }> = {
  none: { color: 'text-muted-foreground', bg: 'bg-muted' },
  week: { color: 'text-red-600', bg: 'bg-red-50 dark:bg-red-950/30' },
  weekend: { color: 'text-orange-600', bg: 'bg-amber-50 dark:bg-amber-950/30' },
  'weekend-nieuwsbrief': { color: 'text-blue-600', bg: 'bg-blue-50 dark:bg-blue-950/30' },
  'eigen-actie': { color: 'text-purple-600', bg: 'bg-purple-50 dark:bg-purple-950/30' },
};

const FALLBACK_ACTION_STYLE = { color: 'text-muted-foreground', bg: 'bg-muted' };

function getActionStyle(value: ActieType | string) {
  return ACTION_STYLES[value as ActieType] ?? FALLBACK_ACTION_STYLE;
}

function ActionIcon({ value }: { value: ActieType | string }) {
  const style = getActionStyle(value);
  return <Megaphone aria-hidden="true" className={`size-4 ${style.color}`} />;
}

function ActionOption({ value, label }: { value: ActieType; label: string }) {
  const style = getActionStyle(value);
  return <div className="flex items-center gap-2"><span className={`flex size-7 items-center justify-center rounded-full ${style.bg}`}><ActionIcon value={value} /></span><span>{label}</span></div>;
}

export default function ArtikelActies() {
  const today = getIsoWeek(new Date());
  const [year, setYear] = useState(today.year);
  const [week, setWeek] = useState(today.week);
  const [articles, setArticles] = useState<{ artikelNr: string; omschrijving: string; inhoud: string }[]>([]);
  const [search, setSearch] = useState('');
  const [bestelgroep, setBestelgroep] = useState('');
  const [selectedArticle, setSelectedArticle] = useState('');
  const [action, setAction] = useState<ActieType>('weekend');
  const [acties, setActies] = useState<Record<string, ActieType>>({});
  const metaFile = useArticleMetaFile();

  useEffect(() => {
    initArticleStorage().then(() => setArticles(allArticles()));
    initArticleActies().then(() => setActies(getAllArticleActies()));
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

  const weekActions = useMemo(() => Object.entries(acties).filter(([key]) => key.startsWith(`${year}-${week}-`)), [acties, year, week]);
  const articleByNr = useMemo(() => new Map(articles.map(article => [article.artikelNr, article])), [articles]);

  async function saveAction() {
    if (!selectedArticle) {
      toast.error('Selecteer eerst een artikel');
      return;
    }
    await saveArtikelActieOverrideAsync(selectedArticle, year, week, action);
    setActies(getAllArticleActies());
    setSelectedArticle('');
    setSearch('');
    toast.success('Actie opgeslagen');
  }

  function removeAction(key: string) {
    const parts = key.split('-');
    const articleNr = parts.slice(2).join('-');
    clearArtikelActieOverride(articleNr, year, week);
    setActies(getAllArticleActies());
    toast.success('Actie verwijderd');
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
          <div className="flex items-center gap-2 text-primary"><Tag className="size-5" /><h1 className="text-xl font-semibold">Artikel acties</h1></div>
          <p className="mt-1 text-sm text-muted-foreground">Koppel alvast acties aan artikelen voor een week.</p>
          <div className="mt-2">
            <Button variant="outline" size="sm" onClick={async () => {
              await initArticleActies();
              const acties = getAllArticleActies();
              const count = Object.keys(acties).length;
              if (!count) { toast.error('Geen acties om te exporteren.'); return; }
              const blob = new Blob([JSON.stringify({ type: 'agf-acties', exportdatum: new Date().toISOString(), acties }, null, 2)], { type: 'application/json' });
              const a = document.createElement('a');
              a.href = URL.createObjectURL(blob);
              a.download = 'agf-acties-' + new Date().toISOString().slice(0, 10) + '.json';
              a.click();
              URL.revokeObjectURL(a.href);
              toast.success('Acties geexporteerd: ' + count + ' regels.');
            }}>
              <Download className="size-4" /> Exporteren voor SCS-extensie
            </Button>
          </div>
        </div>

        <Card>
          <CardHeader className="pb-3"><CardTitle className="text-base">Nieuwe actie</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-4">
            <fieldset className="flex flex-col gap-1"><legend className="text-xs font-medium text-muted-foreground">Bestelgroep</legend><div className="grid grid-cols-5 gap-1" role="group" aria-label="Bestelgroep kiezen">{bestelgroepen.slice(0, 5).map(group => { const selected = bestelgroep === group; return <button type="button" key={group} aria-pressed={selected} onClick={() => { setBestelgroep(selected ? '' : group); setSelectedArticle(''); }} className={`min-h-10 rounded-md border px-1 text-[10px] font-medium leading-tight transition-colors ${selected ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-muted/40 text-muted-foreground hover:bg-muted'}`}>{group}</button>; })}</div></fieldset>
            <div className="flex flex-col gap-1"><label className="text-xs font-medium text-muted-foreground" htmlFor="actie-artikel-zoeken">Artikel zoeken</label><div className="relative"><Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" /><Input id="actie-artikel-zoeken" value={search} onChange={e => { setSearch(e.target.value); setSelectedArticle(''); }} placeholder="Artikelnummer of omschrijving" className="pl-9" /></div></div>
            {(search || bestelgroep) && !selectedArticle && <div className="flex max-h-44 flex-col overflow-auto rounded-md border">{filteredArticles.length ? filteredArticles.map(article => <button type="button" key={article.artikelNr} className="flex flex-col gap-0.5 border-b p-3 text-left last:border-0 hover:bg-muted" onClick={() => { setSelectedArticle(article.artikelNr); setSearch(`${article.omschrijving || 'Geen omschrijving'} – ${article.inhoud || 'Inhoud onbekend'}`); }}><span className="text-sm font-medium">{article.omschrijving || 'Geen omschrijving'}{article.inhoud && <span className="ml-1 text-[11px] font-normal text-muted-foreground">{article.inhoud}</span>}</span><span className="text-sm font-medium text-muted-foreground">{article.artikelNr}</span></button>) : <p className="p-3 text-sm text-muted-foreground">Geen artikelen gevonden.</p>}</div>}
            <fieldset className="flex flex-col gap-1"><legend className="text-xs font-medium text-muted-foreground">Soort actie</legend><div className="grid grid-cols-2 gap-2" role="group" aria-label="Soort actie kiezen">{ACTIONS.map(item => { const selected = action === item.value; const style = getActionStyle(item.value); return <button type="button" key={item.value} aria-pressed={selected} onClick={() => setAction(item.value)} className={`flex min-h-12 items-center gap-2 rounded-md border px-2 text-left text-xs font-medium transition-colors ${selected ? `border-current ${style.color} ${style.bg}` : 'border-border bg-muted/40 text-muted-foreground hover:bg-muted'}`}><span className={`flex size-7 shrink-0 items-center justify-center rounded-full ${style.bg}`}><ActionIcon value={item.value} /></span><span className="leading-tight">{item.label}</span></button>; })}</div></fieldset>
            <div className="flex gap-2">
              <div className="flex flex-1 flex-col gap-1"><label htmlFor="actie-jaar" className="text-xs font-medium text-muted-foreground">Jaar</label><Input id="actie-jaar" type="number" value={year} onChange={e => setYear(Number(e.target.value))} /></div>
              <div className="flex flex-1 flex-col gap-1"><label htmlFor="actie-week" className="text-xs font-medium text-muted-foreground">Week</label><Input id="actie-week" type="number" min={1} max={53} value={week} onChange={e => setWeek(Number(e.target.value))} /></div>
            </div>
            <Button onClick={saveAction} className="w-full">Actie toevoegen</Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-3"><div className="flex items-center gap-1"><Button variant="ghost" size="icon" className="size-8" onClick={() => changeWeek(-1)} aria-label="Vorige week"><ChevronLeft className="size-4" /></Button><CardTitle className="flex items-center gap-2 px-1 text-base"><CalendarDays className="size-4" />Week {week}</CardTitle><Button variant="ghost" size="icon" className="size-8" onClick={() => changeWeek(1)} aria-label="Volgende week"><ChevronRight className="size-4" /></Button></div><Badge variant="secondary">{weekActions.length}</Badge></CardHeader>
          <CardContent className="flex flex-col gap-2">{weekActions.length ? weekActions.map(([key, value]) => { const articleNr = key.split('-').slice(2).join('-'); const article = articleByNr.get(articleNr); const meta = metaFile.meta[articleNr]; const actionStyle = getActionStyle(value); return <div key={key} className="flex items-center gap-2 rounded-md border px-2.5 py-2"><div className="flex w-16 shrink-0 flex-col items-center gap-0.5" title={actionLabel(value)}><span className={`flex size-7 items-center justify-center rounded-full ${actionStyle.bg}`}><ActionIcon value={value} /></span><span className={`line-clamp-2 w-full text-center text-[9px] font-medium leading-3 ${actionStyle.color}`}>{actionLabel(value)}</span></div><div className="min-w-0 flex-1"><p className="line-clamp-2 text-sm font-medium leading-5">{article?.omschrijving || `Artikel ${articleNr}`}{article?.inhoud && <span className="ml-1 text-[11px] font-normal text-muted-foreground">{article.inhoud}</span>}</p><p className="text-[11px] leading-4 text-muted-foreground">{articleNr}</p><div className="flex min-w-0 flex-wrap gap-x-2 text-[10px] leading-4 text-muted-foreground"><span className="truncate">{meta?.bestelgroep || 'Geen bestelgroep'}</span>{meta?.tags?.length ? <span className="truncate">{meta.tags.join(', ')}</span> : <span>Geen tag</span>}</div></div><Button variant="ghost" size="icon" className="size-7 shrink-0" onClick={() => removeAction(key)} aria-label={`Verwijder actie voor ${articleNr}`}><Trash2 className="size-3.5" /></Button></div>; }) : <p className="py-4 text-center text-sm text-muted-foreground">Nog geen acties toegevoegd voor deze week.</p>}</CardContent>
        </Card>
      </main>
    </div>
  );
}
