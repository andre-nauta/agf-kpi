import { useMemo, useState } from 'react';
import { Header } from '@/components/Header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Search, Plus, Trash2, Tag } from 'lucide-react';
import { toast } from 'sonner';
import { getAvailableArticleWeeks, getArticleWeekData } from '@/lib/article-storage';
import { ActieType } from '@/lib/article-types';
import { clearArtikelActieOverride, getAllArticleActies, saveArtikelActieOverrideAsync, makeActieKey } from '@/lib/article-actie-storage';

const ACTIE_LABELS: Record<ActieType, string> = {
  none: 'Geen actie',
  week: 'Week actie',
  weekend: 'Weekend actie',
  'weekend-nieuwsbrief': 'Weekend nieuwsbrief',
  'eigen-actie': 'Eigen actie',
};

function getCurrentWeek() {
  const date = new Date();
  const day = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const weekday = day.getUTCDay() || 7;
  day.setUTCDate(day.getUTCDate() + 4 - weekday);
  const yearStart = new Date(Date.UTC(day.getUTCFullYear(), 0, 1));
  return { year: day.getUTCFullYear(), week: Math.ceil((((day.getTime() - yearStart.getTime()) / 86400000) + 1) / 7) };
}

function formatWeek(year: number, week: number) {
  return `${year} · week ${String(week).padStart(2, '0')}`;
}

export default function ArtikelActies() {
  const current = getCurrentWeek();
  const [year, setYear] = useState(String(current.year));
  const [week, setWeek] = useState(String(current.week));
  const [search, setSearch] = useState('');
  const [selectedArticle, setSelectedArticle] = useState('');
  const [actie, setActie] = useState<ActieType>('weekend');
  const [refresh, setRefresh] = useState(0);

  const articles = useMemo(() => {
    const map = new Map<string, { artikelNr: string; omschrijving: string; inhoud: string }>();
    for (const available of getAvailableArticleWeeks()) {
      const data = getArticleWeekData(available.year, available.week);
      data?.articles.forEach(article => {
        if (!map.has(article.artikelNr)) map.set(article.artikelNr, { artikelNr: article.artikelNr, omschrijving: article.omschrijving, inhoud: article.inhoud });
      });
    }
    return Array.from(map.values()).sort((a, b) => a.omschrijving.localeCompare(b.omschrijving));
  }, [refresh]);

  const weekActions = useMemo(() => {
    const prefix = `${year}-${week}-`;
    return Object.entries(getAllArticleActies())
      .filter(([key, value]) => key.startsWith(prefix) && value !== 'none')
      .map(([key, value]) => {
        const artikelNr = key.slice(prefix.length);
        const article = articles.find(item => item.artikelNr === artikelNr);
        return { artikelNr, omschrijving: article?.omschrijving || `Artikel ${artikelNr}`, inhoud: article?.inhoud || '', value };
      })
      .sort((a, b) => a.omschrijving.localeCompare(b.omschrijving));
  }, [year, week, articles, refresh]);

  const filteredArticles = articles.filter(article => {
    const term = search.toLowerCase();
    return !term || article.artikelNr.toLowerCase().includes(term) || article.omschrijving.toLowerCase().includes(term);
  });

  const addAction = async () => {
    if (!selectedArticle) { toast.error('Selecteer eerst een artikel'); return; }
    await saveArtikelActieOverrideAsync(selectedArticle, Number(year), Number(week), actie);
    toast.success('Actie opgeslagen');
    setSelectedArticle('');
    setRefresh(value => value + 1);
  };

  const removeAction = (artikelNr: string) => {
    clearArtikelActieOverride(artikelNr, Number(year), Number(week));
    toast.success('Actie verwijderd');
    setRefresh(value => value + 1);
  };

  const years = Array.from(new Set([current.year, ...getAvailableArticleWeeks().map(item => item.year)])).sort((a, b) => a - b);

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="mx-auto flex w-full max-w-lg flex-col gap-3 p-3 pb-8">
        <div className="flex items-center gap-2 px-1">
          <Tag className="size-4 text-primary" />
          <div>
            <h1 className="text-base font-semibold">Artikel acties</h1>
            <p className="text-[11px] text-muted-foreground">Koppel acties alvast aan artikelen</p>
          </div>
        </div>

        <Card>
          <CardHeader className="p-3 pb-2"><CardTitle className="text-sm">Actie toevoegen</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-3 p-3 pt-0">
            <div className="grid grid-cols-2 gap-2">
              <Select value={year} onValueChange={setYear}><SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger><SelectContent>{years.map(item => <SelectItem key={item} value={String(item)}>{item}</SelectItem>)}</SelectContent></Select>
              <Select value={week} onValueChange={setWeek}><SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger><SelectContent>{Array.from({ length: 53 }, (_, i) => i + 1).map(item => <SelectItem key={item} value={String(item)}>Week {String(item).padStart(2, '0')}</SelectItem>)}</SelectContent></Select>
            </div>
            <div className="relative"><Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" /><Input value={search} onChange={event => setSearch(event.target.value)} placeholder="Zoek artikelnummer of omschrijving…" className="h-9 pl-8 text-xs" /></div>
            <Select value={selectedArticle} onValueChange={setSelectedArticle}><SelectTrigger className="h-10 text-xs"><SelectValue placeholder={`${filteredArticles.length} artikelen beschikbaar`} /></SelectTrigger><SelectContent>{filteredArticles.slice(0, 100).map(article => <SelectItem key={article.artikelNr} value={article.artikelNr}><span className="font-medium">{article.artikelNr}</span> · {article.omschrijving}{article.inhoud ? ` (${article.inhoud})` : ''}</SelectItem>)}</SelectContent></Select>
            <div className="flex gap-2"><Select value={actie} onValueChange={value => setActie(value as ActieType)}><SelectTrigger className="h-10 flex-1 text-xs"><SelectValue /></SelectTrigger><SelectContent>{Object.entries(ACTIE_LABELS).filter(([key]) => key !== 'none').map(([key, label]) => <SelectItem key={key} value={key}>{label}</SelectItem>)}</SelectContent></Select><Button onClick={addAction} className="h-10"><Plus data-icon="inline-start" />Toevoegen</Button></div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="p-3 pb-2"><CardTitle className="flex items-center justify-between text-sm"><span>Acties voor {formatWeek(Number(year), Number(week))}</span><Badge variant="secondary">{weekActions.length}</Badge></CardTitle></CardHeader>
          <CardContent className="p-3 pt-0">{weekActions.length === 0 ? <p className="py-5 text-center text-xs text-muted-foreground">Nog geen acties toegevoegd voor deze week.</p> : <div className="flex flex-col gap-2">{weekActions.map(item => <div key={makeActieKey(Number(year), Number(week), item.artikelNr)} className="flex items-center justify-between gap-2 rounded-md border p-2"><div className="min-w-0"><p className="truncate text-xs font-medium">{item.omschrijving}</p><p className="text-[10px] text-muted-foreground">{item.artikelNr}{item.inhoud ? ` · ${item.inhoud}` : ''}</p></div><div className="flex shrink-0 items-center gap-2"><Badge variant="outline" className="text-[10px]">{ACTIE_LABELS[item.value]}</Badge><Button variant="ghost" size="icon" className="size-7" onClick={() => removeAction(item.artikelNr)} aria-label={`Verwijder actie voor ${item.omschrijving}`}><Trash2 className="size-3.5 text-destructive" /></Button></div></div>)}</div>}</CardContent>
        </Card>
      </main>
    </div>
  );
}

export { getCurrentWeek };
