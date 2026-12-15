import { useMemo, useState, useEffect } from 'react';
import { Header } from '@/components/Header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  Popover, PopoverTrigger, PopoverContent,
} from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Settings2, Tags, Plus, Trash2, AlertTriangle, Search, X, Save, Pencil, List, Link2, Unlink } from 'lucide-react';
import { toast } from 'sonner';

import { getAvailableArticleWeeks, getArticleWeekData } from '@/lib/article-storage';
import { getAvailableDervingWeeks, getDervingWeek } from '@/lib/derving-storage';
import { BESTELGROEPEN, Bestelgroep, ArticleMetaFile } from '@/lib/article-meta-types';
import {
  getAllMeta, getAllTags, addTag, deleteTag, renameTag,
  setBestelgroep, setTags, setNaamOverride, setOpvolgdDoor,
  bulkSetBestelgroep, bulkAddTag, bulkRemoveTag,
} from '@/lib/article-meta-storage';
import { resolveArtikelNr, getArtikelGroep } from '@/lib/article-links';
import { useArticleMetaFile } from '@/lib/use-article-meta';
import { ArticleFilterBar } from '@/components/ArticleFilterBar';
import { matchesArticleFilter } from '@/lib/use-article-meta';
import { cn } from '@/lib/utils';

interface ArticleEntry {
  artikelNr: string;
  omschrijving: string;
  inhoud: string;
  isWeighed: boolean;
  source: 'verkoop' | 'derving' | 'beide';
}

function gatherAllArticles(): ArticleEntry[] {
  const map = new Map<string, ArticleEntry>();

  // Verkoop: meest betrouwbare bron voor naam
  for (const w of getAvailableArticleWeeks()) {
    const data = getArticleWeekData(w.year, w.week);
    if (!data) continue;
    for (const a of data.articles) {
      const cur = map.get(a.artikelNr);
      if (!cur) {
        map.set(a.artikelNr, {
          artikelNr: a.artikelNr,
          omschrijving: a.omschrijving,
          inhoud: a.inhoud || '',
          isWeighed: !!a.isWeighed,
          source: 'verkoop',
        });
      } else if (a.omschrijving) {
        cur.omschrijving = a.omschrijving;
        if (!cur.inhoud && a.inhoud) cur.inhoud = a.inhoud;
      }
    }
  }

  // Derving: voeg art.nrs toe die nog niet bestaan
  for (const w of getAvailableDervingWeeks()) {
    const data = getDervingWeek(w.year, w.week);
    if (!data) continue;
    for (const a of data.articles) {
      const cur = map.get(a.artikelNr);
      if (!cur) {
        map.set(a.artikelNr, {
          artikelNr: a.artikelNr,
          omschrijving: '',
          inhoud: '',
          isWeighed: false,
          source: 'derving',
        });
      } else if (cur.source === 'verkoop') {
        cur.source = 'beide';
      }
    }
  }

  return Array.from(map.values()).sort((a, b) =>
    a.artikelNr.localeCompare(b.artikelNr));
}

/* ============================ Tab: Koppelingen ============================ */

interface KoppelStats {
  eerste: string;    // eerste week met verkoop, bijv. "2025-W03"
  laatste: string;   // laatste week met verkoop
  totaal: number;    // totale verkoop (stuks of kg)
  eK: number; lK: number; // sorteersleutels voor eerste/laatste
  weken: Set<string>; // alle weeklabels met verkoop (voor suggesties)
}

function KoppelingenTab({ articles, metaFile }: { articles: ArticleEntry[]; metaFile: ArticleMetaFile }) {
  const [oudTerm, setOudTerm] = useState('');
  const [nieuwTerm, setNieuwTerm] = useState('');
  const [oud, setOud] = useState('');
  const [nieuw, setNieuw] = useState('');

  // Verkoopperiode en totaal verkoop per artikelnummer over alle beschikbare weken
  const stats = useMemo(() => {
    const map = new Map<string, KoppelStats>();
    for (const w of getAvailableArticleWeeks()) {
      const data = getArticleWeekData(w.year, w.week);
      if (!data) continue;
      const label = `${w.year}-W${String(w.week).padStart(2, '0')}`;
      const key = w.year * 53 + w.week;
      for (const a of data.articles) {
        const cur = map.get(a.artikelNr);
        if (!cur) {
          map.set(a.artikelNr, { eerste: label, laatste: label, totaal: a.totaalAantal, eK: key, lK: key, weken: new Set([label]) });
        } else {
          if (key < cur.eK) { cur.eerste = label; cur.eK = key; }
          if (key > cur.lK) { cur.laatste = label; cur.lK = key; }
          cur.totaal += a.totaalAantal;
          cur.weken.add(label);
        }
      }
    }
    return map;
  }, []);

  const zoek = (term: string, exclude: string): ArticleEntry[] => {
    const t = term.toLowerCase().trim();
    if (!t) return [];
    return articles
      .filter(a => a.artikelNr !== exclude)
      .filter(a => a.artikelNr.toLowerCase().includes(t) || (a.omschrijving || '').toLowerCase().includes(t))
      .slice(0, 12);
  };

  const oudResultaten = useMemo(() => zoek(oudTerm, nieuw), [oudTerm, nieuw, articles]);
  const nieuwResultaten = useMemo(() => zoek(nieuwTerm, oud), [nieuwTerm, oud, articles]);

  const oudEntry = articles.find(a => a.artikelNr === oud);
  const nieuwEntry = articles.find(a => a.artikelNr === nieuw);
  const oudStats = stats.get(oud);
  const nieuwStats = stats.get(nieuw);
  const oudMeta = metaFile.meta[oud];

  const isWeighedConflict = !!oudEntry && !!nieuwEntry && oudEntry.isWeighed !== nieuwEntry.isWeighed;
  const zouLusMaken = !!oud && !!nieuw && resolveArtikelNr(nieuw) === oud;
  const alGekoppeld = !!oudMeta?.opvolgdDoor && oudMeta.opvolgdDoor !== nieuw;
  const inhoudVerschil = !!oudEntry && !!nieuwEntry && !!oudEntry.inhoud && oudEntry.inhoud !== nieuwEntry.inhoud;
  const kanKoppelen = !!oud && !!nieuw && !isWeighedConflict && !zouLusMaken;

  const koppel = (oudNr: string, nieuwNr: string) => {
    const oE = articles.find(a => a.artikelNr === oudNr);
    const nE = articles.find(a => a.artikelNr === nieuwNr);
    if (resolveArtikelNr(nieuwNr) === oudNr) {
      toast.error('Kan niet: deze koppeling zou een lus in de keten veroorzaken');
      return;
    }
    if (oE && nE && oE.isWeighed !== nE.isWeighed) {
      toast.error('Kan niet: het ene artikel wordt per stuk verkocht en het andere op gewicht');
      return;
    }
    const ok = setOpvolgdDoor(oudNr, nieuwNr);
    if (ok) {
      toast.success(`Artikel ${oudNr} gekoppeld aan ${nieuwNr}`);
      if (oudNr === oud) { setOud(''); setOudTerm(''); }
      if (nieuwNr === nieuw) { setNieuw(''); setNieuwTerm(''); }
    } else {
      toast.error('Koppeling zou een lus in de keten veroorzaken');
    }
  };

  const handleKoppelen = () => {
    if (!kanKoppelen) return;
    koppel(oud, nieuw);
  };

  const bekijkSuggestie = (oudNr: string, nieuwNr: string) => {
    const naam = (nr: string) => articles.find(a => a.artikelNr === nr)?.omschrijving || 'Zonder naam';
    setOud(oudNr);
    setOudTerm(`${naam(oudNr)} · ${oudNr}`);
    setNieuw(nieuwNr);
    setNieuwTerm(`${naam(nieuwNr)} · ${nieuwNr}`);
  };

  const koppelingen = Object.entries(metaFile.meta)
    .filter(([, m]) => !!m.opvolgdDoor)
    .sort((a, b) => a[0].localeCompare(b[0], 'nl', { numeric: true }));

  // Mogelijke koppelingen: gelijknamige artikelen (op cijfers na) die nooit in
  // dezelfde week verkocht zijn en waarvan het ene nummer stopt vlak voordat
  // het andere begint. Sterkste signalen staan bovenaan.
  const suggesties = useMemo(() => {
    type Suggestie = {
      oud: string; nieuw: string;
      naam: string;
      oudLaatste: string; nieuwEerste: string;
      zelfdeInhoud: boolean; naadloos: boolean;
    };
    const normaliseer = (s: string) => (s || '').toLowerCase().replace(/[^a-z]+/g, ' ').trim();
    const naamGroepen = new Map<string, ArticleEntry[]>();
    for (const a of articles) {
      const k = normaliseer(a.omschrijving);
      if (!k) continue;
      const lijst = naamGroepen.get(k);
      if (lijst) lijst.push(a); else naamGroepen.set(k, [a]);
    }
    const uit: Suggestie[] = [];
    for (const leden of naamGroepen.values()) {
      if (leden.length < 2 || leden.length > 12) continue;
      for (const a of leden) {
        for (const b of leden) {
          if (a.artikelNr >= b.artikelNr) continue;
          const sa = stats.get(a.artikelNr);
          const sb = stats.get(b.artikelNr);
          if (!sa || !sb) continue;
          if (resolveArtikelNr(a.artikelNr) === resolveArtikelNr(b.artikelNr)) continue;
          const [oudE, nieuwE, so, sn] = sa.lK <= sb.eK ? [a, b, sa, sb] : [b, a, sb, sa];
          if (so.lK > sn.eK) continue;          // periodes overlappen
          if (sn.eK - so.lK > 5) continue;      // tussenruimte te groot
          let samen = false;
          for (const w of so.weken) { if (sn.weken.has(w)) { samen = true; break; } }
          if (samen) continue;                  // toch dezelfde week verkocht
          if (metaFile.meta[oudE.artikelNr]?.opvolgdDoor) continue; // oud is al gekoppeld
          if (a.isWeighed !== b.isWeighed) continue;
          uit.push({
            oud: oudE.artikelNr,
            nieuw: nieuwE.artikelNr,
            naam: oudE.omschrijving || nieuwE.omschrijving,
            oudLaatste: so.laatste,
            nieuwEerste: sn.eerste,
            zelfdeInhoud: !!oudE.inhoud && oudE.inhoud === nieuwE.inhoud,
            naadloos: sn.eK - so.lK <= 2,
          });
        }
      }
    }
    uit.sort((x, y) =>
      (Number(y.zelfdeInhoud) - Number(x.zelfdeInhoud)) ||
      (Number(y.naadloos) - Number(x.naadloos)) ||
      x.oud.localeCompare(y.oud, 'nl', { numeric: true }));
    return uit.slice(0, 15);
  }, [articles, stats, metaFile]);

  // Ketenweergave van het gekozen artikel
  const ketenRoot = nieuw ? resolveArtikelNr(nieuw) : oud ? resolveArtikelNr(oud) : null;
  const keten = ketenRoot ? getArtikelGroep(ketenRoot) : [];

  const naamVan = (nr: string) => {
    const m = metaFile.meta[nr];
    const entry = articles.find(a => a.artikelNr === nr);
    return m?.naamOverride || entry?.omschrijving || m?.omschrijving || '';
  };
  const inhoudVan = (nr: string) => metaFile.meta[nr]?.inhoud || articles.find(a => a.artikelNr === nr)?.inhoud || '';

  return (
    <div className="space-y-3">
      {/* Nieuwe koppeling */}
      <Card>
        <CardHeader className="py-2 px-3">
          <CardTitle className="text-xs flex items-center gap-1.5">
            <Link2 className="h-3.5 w-3.5 text-primary" /> Artikelen koppelen
          </CardTitle>
          <p className="text-[10px] text-muted-foreground">
            Koppel een oud artikelnummer aan het nieuwe nummer. De verkopen van beide nummers worden daarna samen weergegeven en OOS-registraties tellen voor beide mee.
          </p>
        </CardHeader>
        <CardContent className="p-3 pt-0 space-y-3">
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">Oud artikelnummer (eerdere nummer)</label>
            <div className="relative">
              <Search className="absolute left-2 top-2 h-3.5 w-3.5 text-muted-foreground" />
              <Input value={oudTerm} onChange={e => { setOudTerm(e.target.value); setOud(''); }} placeholder="Zoek op nummer of naam…" className="h-7 pl-7 text-xs" />
            </div>
            {oudTerm.trim() && !oud && (
              <div className="max-h-40 overflow-auto rounded-md border">
                {oudResultaten.length ? oudResultaten.map(a => (
                  <button key={a.artikelNr} type="button" className="w-full border-b px-2 py-1.5 text-left last:border-0 hover:bg-muted"
                    onClick={() => { setOud(a.artikelNr); setOudTerm(`${a.omschrijving || 'Zonder naam'} · ${a.artikelNr}`); }}>
                    <span className="text-xs font-medium">{a.omschrijving || 'Zonder naam'}</span>
                    {a.inhoud && <span className="ml-1 text-[10px] text-muted-foreground">{a.inhoud}</span>}
                    <span className="ml-2 text-[10px] text-muted-foreground">{a.artikelNr}</span>
                  </button>
                )) : <p className="p-2 text-xs text-muted-foreground">Geen artikelen gevonden.</p>}
              </div>
            )}
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">Nieuw artikelnummer (hoofdartikel)</label>
            <div className="relative">
              <Search className="absolute left-2 top-2 h-3.5 w-3.5 text-muted-foreground" />
              <Input value={nieuwTerm} onChange={e => { setNieuwTerm(e.target.value); setNieuw(''); }} placeholder="Zoek op nummer of naam…" className="h-7 pl-7 text-xs" />
            </div>
            {nieuwTerm.trim() && !nieuw && (
              <div className="max-h-40 overflow-auto rounded-md border">
                {nieuwResultaten.length ? nieuwResultaten.map(a => (
                  <button key={a.artikelNr} type="button" className="w-full border-b px-2 py-1.5 text-left last:border-0 hover:bg-muted"
                    onClick={() => { setNieuw(a.artikelNr); setNieuwTerm(`${a.omschrijving || 'Zonder naam'} · ${a.artikelNr}`); }}>
                    <span className="text-xs font-medium">{a.omschrijving || 'Zonder naam'}</span>
                    {a.inhoud && <span className="ml-1 text-[10px] text-muted-foreground">{a.inhoud}</span>}
                    <span className="ml-2 text-[10px] text-muted-foreground">{a.artikelNr}</span>
                  </button>
                )) : <p className="p-2 text-xs text-muted-foreground">Geen artikelen gevonden.</p>}
              </div>
            )}
          </div>

          {oud && nieuw && (
            <div className="rounded-md border bg-muted/20 p-2 space-y-2">
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div>
                  <p className="text-[10px] font-semibold text-muted-foreground mb-0.5">Oud: {oud}</p>
                  <p className="font-medium leading-tight">{oudEntry?.omschrijving || 'Zonder naam'}</p>
                  <p className="text-muted-foreground">{oudEntry?.inhoud || 'inhoud onbekend'}</p>
                  <p className="text-[10px] text-muted-foreground">
                    {oudStats ? `${oudStats.eerste} t/m ${oudStats.laatste} · ${oudStats.totaal.toLocaleString('nl-NL')} totaal` : 'geen verkoop'}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold text-muted-foreground mb-0.5">Nieuw (hoofd): {nieuw}</p>
                  <p className="font-medium leading-tight">{nieuwEntry?.omschrijving || 'Zonder naam'}</p>
                  <p className="text-muted-foreground">{nieuwEntry?.inhoud || 'inhoud onbekend'}</p>
                  <p className="text-[10px] text-muted-foreground">
                    {nieuwStats ? `${nieuwStats.eerste} t/m ${nieuwStats.laatste} · ${nieuwStats.totaal.toLocaleString('nl-NL')} totaal` : 'geen verkoop'}
                  </p>
                </div>
              </div>
              <ul className="space-y-0.5 text-[11px]">
                {zouLusMaken && <li className="text-destructive">Kan niet: {nieuw} volgt via een keten al op {oud}.</li>}
                {isWeighedConflict && <li className="text-destructive">Kan niet: het ene artikel wordt per stuk verkocht en het andere op gewicht.</li>}
                {alGekoppeld && <li className="text-orange-600">Let op: {oud} is nu gekoppeld aan {oudMeta?.opvolgdDoor}; opslaan vervangt dat.</li>}
                {inhoudVerschil && <li className="text-muted-foreground">Let op: inhoud verschilt ({oudEntry?.inhoud} vs {nieuwEntry?.inhoud}). Dat mag, de inhoud blijft per nummer zichtbaar in de historie.</li>}
              </ul>
              <Button size="sm" className="w-full h-8 text-xs" disabled={!kanKoppelen} onClick={handleKoppelen}>
                <Link2 className="h-3.5 w-3.5 mr-1" /> Koppelen
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Ketenweergave */}
      {keten.length > 1 && ketenRoot && (
        <Card>
          <CardHeader className="py-2 px-3">
            <CardTitle className="text-xs flex items-center gap-1.5">
              <Link2 className="h-3.5 w-3.5 text-primary" /> Keten van {ketenRoot}
            </CardTitle>
            <p className="text-[10px] text-muted-foreground">Alle nummers die hetzelfde product zijn, van oud naar nieuw.</p>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-[11px]">
                <thead>
                  <tr className="border-b bg-muted/40 text-left">
                    <th className="px-2 py-1 font-semibold">Nummer</th>
                    <th className="px-2 py-1 font-semibold">Naam</th>
                    <th className="px-2 py-1 font-semibold">Inhoud</th>
                    <th className="px-2 py-1 font-semibold">Periode</th>
                    <th className="px-2 py-1 text-right font-semibold">Totaal</th>
                    <th className="w-8" />
                  </tr>
                </thead>
                <tbody>
                  {keten.map(nr => {
                    const s = stats.get(nr);
                    const isRoot = nr === ketenRoot;
                    return (
                      <tr key={nr} className={cn('border-b', isRoot && 'bg-primary/5')}>
                        <td className="px-2 py-1 font-mono text-[10px]">{nr}{isRoot && <span className="ml-1 font-sans text-[9px] text-primary">hoofd</span>}</td>
                        <td className="px-2 py-1">{naamVan(nr) || '-'}</td>
                        <td className="px-2 py-1 text-muted-foreground">{inhoudVan(nr) || '-'}</td>
                        <td className="px-2 py-1 text-[10px] text-muted-foreground">{s ? `${s.eerste} t/m ${s.laatste}` : '-'}</td>
                        <td className="px-2 py-1 text-right tabular-nums">{s ? s.totaal.toLocaleString('nl-NL') : '-'}</td>
                        <td className="px-2 py-1">
                          {!isRoot && (
                            <Button size="icon" variant="ghost" className="h-6 w-6" title="Koppeling verwijderen"
                              onClick={() => { setOpvolgdDoor(nr, null); toast.success(`Koppeling van ${nr} verwijderd`); }}>
                              <Unlink className="h-3 w-3" />
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Bestaande koppelingen */}
      <Card>
        <CardHeader className="py-2 px-3">
          <CardTitle className="text-xs flex items-center gap-1.5">
            <Link2 className="h-3.5 w-3.5 text-primary" /> Bestaande koppelingen
            <Badge variant="secondary" className="text-[9px]">{koppelingen.length}</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-3 pt-0">
          {koppelingen.length ? (
            <div className="space-y-1">
              {koppelingen.map(([oudNr, m]) => {
                const root = resolveArtikelNr(m.opvolgdDoor!);
                return (
                  <div key={oudNr} className="flex items-center gap-2 rounded-md border px-2 py-1.5 text-xs">
                    <Link2 className="h-3 w-3 shrink-0 text-muted-foreground" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate">
                        <span className="font-mono text-[10px]">{oudNr}</span>
                        <span className="mx-1 text-muted-foreground">→</span>
                        <span className="font-mono text-[10px] font-semibold">{m.opvolgdDoor}</span>
                        {root !== m.opvolgdDoor && <span className="ml-1 text-[9px] text-muted-foreground">(keten t/m {root})</span>}
                      </p>
                      <p className="truncate text-[10px] text-muted-foreground">{naamVan(oudNr) || naamVan(m.opvolgdDoor!)}</p>
                    </div>
                    <Button size="icon" variant="ghost" className="h-6 w-6 shrink-0" title="Loskoppelen"
                      onClick={() => { setOpvolgdDoor(oudNr, null); toast.success(`Koppeling van ${oudNr} verwijderd`); }}>
                      <Unlink className="h-3 w-3" />
                    </Button>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="py-2 text-center text-xs text-muted-foreground">
              Nog geen koppelingen. Zoek hierboven een oud en een nieuw artikelnummer en koppel ze aan elkaar.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

      {/* Mogelijke koppelingen (suggesties) */}
      <Card>
        <CardHeader className="py-2 px-3">
          <CardTitle className="text-xs flex items-center gap-1.5">
            <Link2 className="h-3.5 w-3.5 text-primary" /> Mogelijke koppelingen
            <Badge variant="secondary" className="text-[9px]">{suggesties.length}</Badge>
          </CardTitle>
          <p className="text-[10px] text-muted-foreground">
            Artikelen met dezelfde naam die nooit in dezelfde week verkocht zijn en waarvan het ene nummer stopt vlak voordat het andere begint. Check altijd even met "Bekijken" of het echt hetzelfde product is.
          </p>
        </CardHeader>
        <CardContent className="p-3 pt-0">
          {suggesties.length ? (
            <div className="space-y-1">
              {suggesties.map(s => (
                <div key={`${s.oud}-${s.nieuw}`} className="flex items-center gap-2 rounded-md border px-2 py-1.5 text-xs">
                  <Link2 className="h-3 w-3 shrink-0 text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate">
                      <span className="font-mono text-[10px]">{s.oud}</span>
                      <span className="mx-1 text-muted-foreground">→</span>
                      <span className="font-mono text-[10px] font-semibold">{s.nieuw}</span>
                      <span className="ml-2 text-[10px] text-muted-foreground">{s.naam}</span>
                    </p>
                    <div className="mt-0.5 flex flex-wrap gap-1">
                      <Badge variant="outline" className="text-[9px] h-4">{s.oudLaatste} → {s.nieuwEerste}</Badge>
                      {s.zelfdeInhoud && <Badge variant="secondary" className="text-[9px] h-4">zelfde inhoud</Badge>}
                      {s.naadloos && <Badge variant="secondary" className="text-[9px] h-4">sluit naadloos aan</Badge>}
                    </div>
                  </div>
                  <Button size="sm" variant="outline" className="h-7 shrink-0 text-[10px]" onClick={() => bekijkSuggestie(s.oud, s.nieuw)}>
                    Bekijken
                  </Button>
                  <Button size="sm" className="h-7 shrink-0 text-[10px]" onClick={() => koppel(s.oud, s.nieuw)}>
                    Koppelen
                  </Button>
                </div>
              ))}
            </div>
          ) : (
            <p className="py-2 text-center text-xs text-muted-foreground">
              Geen suggesties gevonden. De app zoekt naar gelijknamige artikelen die nooit tegelijk verkocht zijn en na elkaar in de tijd liggen.
            </p>
          )}
        </CardContent>
      </Card>


export default function ArtikelenBeheer() {
  const metaFile = useArticleMetaFile();
  const [articles, setArticles] = useState<ArticleEntry[]>([]);
  const [search, setSearch] = useState('');
  const [tempSearch, setTempSearch] = useState('');
  const [bgFilter, setBgFilter] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editingName, setEditingName] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [newTagInput, setNewTagInput] = useState('');

  // States for renaming a tag globally
  const [editingTag, setEditingTag] = useState<string | null>(null);
  const [tagRenameValue, setTagRenameValue] = useState('');

  // Per-row tag popover state
  const [openTagPopover, setOpenTagPopover] = useState<string | null>(null);
  const [tagSearch, setTagSearch] = useState('');

  // Bulk tag popover state
  const [openBulkTagPopover, setOpenBulkTagPopover] = useState<'add' | 'remove' | null>(null);
  const [bulkTagSearch, setBulkTagSearch] = useState('');

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 50;

  // Tabs state
  const [activeTab, setActiveTab] = useState('articles');

  useEffect(() => {
    setArticles(gatherAllArticles());
  }, []);

  // Debouncing search to prevent slow UI on fast typing
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(tempSearch);
    }, 250);
    return () => clearTimeout(timer);
  }, [tempSearch]);

  // Reset to first page when filtering changes
  useEffect(() => {
    setCurrentPage(1);
  }, [search, bgFilter, tagFilter]);

  const filtered = useMemo(() => {
    const term = search.toLowerCase();
    return articles.filter(a => {
      const m = metaFile.meta[a.artikelNr];
      const naam = m?.naamOverride || a.omschrijving || `Artikel ${a.artikelNr}`;
      if (term && !naam.toLowerCase().includes(term) && !a.artikelNr.toLowerCase().includes(term))
        return false;
      return matchesArticleFilter(a.artikelNr, metaFile.meta, bgFilter, tagFilter);
    });
  }, [articles, search, bgFilter, tagFilter, metaFile]);

  // Paginated articles
  const totalPages = Math.ceil(filtered.length / itemsPerPage);
  const paginatedArticles = useMemo(() => {
    const startIdx = (currentPage - 1) * itemsPerPage;
    return filtered.slice(startIdx, startIdx + itemsPerPage);
  }, [filtered, currentPage]);

  const allFilteredSelected = filtered.length > 0 && filtered.every(a => selected.has(a.artikelNr));
  const toggleSelectAll = () => {
    setSelected(prev => {
      const next = new Set(prev);
      if (allFilteredSelected) filtered.forEach(a => next.delete(a.artikelNr));
      else filtered.forEach(a => next.add(a.artikelNr));
      return next;
    });
  };
  const toggleSelect = (nr: string) => setSelected(prev => {
    const next = new Set(prev);
    if (next.has(nr)) next.delete(nr); else next.add(nr);
    return next;
  });

  const handleBgChange = (nr: string, value: string) => {
    const bg = value === '__none__' ? null : (value as Bestelgroep);
    setBestelgroep(nr, bg);
  };

  const handleSaveName = (nr: string, fallback: string) => {
    const v = editValue.trim();
    setNaamOverride(nr, v && v !== fallback ? v : null);
    setEditingName(null);
    setEditValue('');
  };

  const toggleArticleTag = (nr: string, tag: string, checked: boolean) => {
    const cur = metaFile.meta[nr]?.tags || [];
    if (checked) {
      setTags(nr, [...cur, tag]);
      toast.success(`Tag "${tag}" toegevoegd aan artikel ${nr}`);
    } else {
      setTags(nr, cur.filter(t => t !== tag));
      toast.success(`Tag "${tag}" verwijderd van artikel ${nr}`);
    }
  };

  const handleAddTag = () => {
    const t = newTagInput.trim();
    if (!t) return;
    addTag(t);
    setNewTagInput('');
    toast.success(`Tag "${t}" aangemaakt`);
  };

  const handleStartRenameTag = (tag: string) => {
    setEditingTag(tag);
    setTagRenameValue(tag);
  };

  const handleSaveRenameTag = (oldTag: string) => {
    const next = tagRenameValue.trim();
    if (!next || next === oldTag) {
      setEditingTag(null);
      return;
    }
    
    renameTag(oldTag, next);
    setEditingTag(null);
    toast.success(`Tag "${oldTag}" hernoemd naar "${next}"`);
  };

  const selectedCount = selected.size;
  const allTags = getAllTags();

  // Stats
  const zonderBg = articles.filter(a => !metaFile.meta[a.artikelNr]?.bestelgroep).length;

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="max-w-[1400px] mx-auto p-3 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Settings2 className="h-4 w-4 text-primary" />
            <h1 className="text-sm font-semibold">Artikelen beheer</h1>
          </div>
          <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
            <span>{articles.length} artikelen</span>
            {zonderBg > 0 && (
              <Badge variant="destructive" className="text-[10px] gap-1">
                <AlertTriangle className="h-3 w-3" /> {zonderBg} zonder bestelgroep
              </Badge>
            )}
          </div>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid grid-cols-3 w-full max-w-md h-9 p-1">
            <TabsTrigger value="articles" className="text-xs font-bold gap-2">
              <List className="h-3.5 w-3.5" /> Artikelen beheren
            </TabsTrigger>
            <TabsTrigger value="tags" className="text-xs font-bold gap-2">
              <Tags className="h-3.5 w-3.5" /> Tags beheren
            </TabsTrigger>
            <TabsTrigger value="koppelingen" className="text-xs font-bold gap-2">
              <Link2 className="h-3.5 w-3.5" /> Koppelingen
            </TabsTrigger>
          </TabsList>

          <TabsContent value="articles" className="space-y-3 animate-in fade-in duration-200">
            {/* Filterbar + zoek */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="absolute left-2 top-2 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  value={tempSearch}
                  onChange={e => setTempSearch(e.target.value)}
                  placeholder="Zoek op naam of artikelnummer…"
                  className="h-7 pl-7 text-xs" />
              </div>
              <ArticleFilterBar
                bestelgroep={bgFilter}
                tag={tagFilter}
                onChange={c => {
                  if (c.bestelgroep !== undefined) setBgFilter(c.bestelgroep);
                  if (c.tag !== undefined) setTagFilter(c.tag);
                }} />
            </div>

            {/* Bulk actiebalk */}
            {selectedCount > 0 && (
              <Card className="bg-primary/5 border-primary/30">
                <CardContent className="p-2 flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium">{selectedCount} geselecteerd</span>
                  <Select onValueChange={v => {
                    const bg = v === '__none__' ? null : (v as Bestelgroep);
                    bulkSetBestelgroep(Array.from(selected), bg);
                    toast.success(`Bestelgroep gewijzigd voor ${selectedCount} artikelen`);
                  }}>
                    <SelectTrigger className="w-44 h-7 text-xs"><SelectValue placeholder="Bestelgroep instellen…" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">— Wissen</SelectItem>
                      {BESTELGROEPEN.map(b => <SelectItem key={b} value={b}>{b}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <Popover
                    open={openBulkTagPopover === 'add'}
                    onOpenChange={(open) => {
                      setOpenBulkTagPopover(open ? 'add' : null);
                      if (open) setBulkTagSearch('');
                    }}
                  >
                    <PopoverTrigger asChild>
                      <Button size="sm" variant="outline" className="h-7 text-xs">
                        <Plus className="h-3 w-3 mr-1" /> Tag toevoegen
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent align="start" className="w-56 p-2">
                      <div className="space-y-1.5">
                        <div className="text-[10px] font-medium text-muted-foreground px-1">Tag toevoegen aan {selectedCount} artikelen</div>
                        <div className="relative">
                          <Search className="absolute left-2 top-1.5 h-3 w-3 text-muted-foreground" />
                          <Input
                            autoFocus
                            value={bulkTagSearch}
                            onChange={e => setBulkTagSearch(e.target.value)}
                            placeholder="Zoek tag…"
                            className="h-7 pl-7 text-xs"
                          />
                        </div>
                        <ScrollArea className="h-48">
                          <div className="space-y-0.5 pr-2">
                            {allTags
                              .filter(t => t.toLowerCase().includes(bulkTagSearch.toLowerCase()))
                              .map(t => (
                                <button
                                  key={t}
                                  className="w-full text-left px-1.5 py-1 rounded hover:bg-muted text-xs truncate"
                                  onClick={() => {
                                    bulkAddTag(Array.from(selected), t);
                                    toast.success(`Tag "${t}" toegevoegd`);
                                  }}
                                >{t}</button>
                              ))}
                            {allTags.length > 0 &&
                              !allTags.some(t => t.toLowerCase().includes(bulkTagSearch.toLowerCase())) && (
                                <div className="text-[10px] text-muted-foreground px-1 py-1">Geen tags gevonden</div>
                            )}
                          </div>
                        </ScrollArea>
                      </div>
                    </PopoverContent>
                  </Popover>
                  <Popover
                    open={openBulkTagPopover === 'remove'}
                    onOpenChange={(open) => {
                      setOpenBulkTagPopover(open ? 'remove' : null);
                      if (open) setBulkTagSearch('');
                    }}
                  >
                    <PopoverTrigger asChild>
                      <Button size="sm" variant="outline" className="h-7 text-xs">
                        <Trash2 className="h-3 w-3 mr-1" /> Tag verwijderen
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent align="start" className="w-56 p-2">
                      <div className="space-y-1.5">
                        <div className="text-[10px] font-medium text-muted-foreground px-1">Tag verwijderen bij {selectedCount} artikelen</div>
                        <div className="relative">
                          <Search className="absolute left-2 top-1.5 h-3 w-3 text-muted-foreground" />
                          <Input
                            autoFocus
                            value={bulkTagSearch}
                            onChange={e => setBulkTagSearch(e.target.value)}
                            placeholder="Zoek tag…"
                            className="h-7 pl-7 text-xs"
                          />
                        </div>
                        <ScrollArea className="h-48">
                          <div className="space-y-0.5 pr-2">
                            {allTags
                              .filter(t => t.toLowerCase().includes(bulkTagSearch.toLowerCase()))
                              .map(t => (
                                <button
                                  key={t}
                                  className="w-full text-left px-1.5 py-1 rounded hover:bg-muted text-xs truncate"
                                  onClick={() => {
                                    bulkRemoveTag(Array.from(selected), t);
                                    toast.success(`Tag "${t}" verwijderd`);
                                  }}
                                >{t}</button>
                              ))}
                            {allTags.length > 0 &&
                              !allTags.some(t => t.toLowerCase().includes(bulkTagSearch.toLowerCase())) && (
                                <div className="text-[10px] text-muted-foreground px-1 py-1">Geen tags gevonden</div>
                            )}
                          </div>
                        </ScrollArea>
                      </div>
                    </PopoverContent>
                  </Popover>
                  <Button size="sm" variant="ghost" className="h-7 text-xs ml-auto" onClick={() => setSelected(new Set())}>
                    <X className="h-3 w-3 mr-1" /> Selectie wissen
                  </Button>
                </CardContent>
              </Card>
            )}

            {/* Tabel */}
            <Card>
              <CardContent className="p-0">
                <div className="overflow-auto max-h-[70vh]">
                  <table className="w-full text-[11px] border-collapse">
                    <thead className="sticky top-0 bg-card border-b z-10">
                      <tr>
                        <th className="px-2 py-1.5 w-8 text-left">
                          <Checkbox checked={allFilteredSelected} onCheckedChange={toggleSelectAll} />
                        </th>
                        <th className="px-2 py-1.5 text-left font-semibold w-20">Art.nr</th>
                        <th className="px-2 py-1.5 text-left font-semibold">Productnaam</th>
                        <th className="px-2 py-1.5 text-left font-semibold w-44">Bestelgroep</th>
                        <th className="px-2 py-1.5 text-left font-semibold">Tags</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedArticles.map(a => {
                        const m = metaFile.meta[a.artikelNr];
                        const fallback = a.omschrijving || `Artikel ${a.artikelNr}`;
                        const naam = m?.naamOverride || fallback;
                        const isOverride = !!m?.naamOverride;
                        const isEditing = editingName === a.artikelNr;
                        const noBg = !m?.bestelgroep;
                        const tags = m?.tags || [];
                        return (
                          <tr key={a.artikelNr} className={cn(
                            "border-b hover:bg-muted/30 transition-colors",
                            selected.has(a.artikelNr) && "bg-primary/5",
                          )}>
                            <td className="px-2 py-1">
                              <Checkbox
                                checked={selected.has(a.artikelNr)}
                                onCheckedChange={() => toggleSelect(a.artikelNr)} />
                            </td>
                            <td className="px-2 py-1 font-mono text-[10px] text-muted-foreground">{a.artikelNr}</td>
                            <td className="px-2 py-1">
                              {isEditing ? (
                                <div className="flex items-center gap-1">
                                  <Input
                                    autoFocus
                                    value={editValue}
                                    onChange={e => setEditValue(e.target.value)}
                                    onKeyDown={e => {
                                      if (e.key === 'Enter') handleSaveName(a.artikelNr, fallback);
                                      if (e.key === 'Escape') { setEditingName(null); setEditValue(''); }
                                    }}
                                    className="h-6 text-xs" />
                                  <Button size="icon" variant="ghost" className="h-6 w-6"
                                    onClick={() => handleSaveName(a.artikelNr, fallback)}>
                                    <Save className="h-3 w-3" />
                                  </Button>
                                </div>
                              ) : (
                                <button
                                  onClick={() => { setEditingName(a.artikelNr); setEditValue(naam); }}
                                  className="text-left hover:underline">
                                  <span className={cn(isOverride && "text-primary font-medium")}>{naam}</span>
                                  {isOverride && <span className="text-[9px] text-muted-foreground ml-1">(custom)</span>}
                                  {a.inhoud && <span className="text-[9px] text-muted-foreground ml-1">· {a.inhoud}</span>}
                                </button>
                              )}
                            </td>
                            <td className="px-2 py-1">
                              <Select
                                value={m?.bestelgroep || '__none__'}
                                onValueChange={v => handleBgChange(a.artikelNr, v)}>
                                <SelectTrigger className={cn(
                                  "h-7 text-xs",
                                  noBg && "border-destructive/60 bg-destructive/5 text-destructive font-medium",
                                )}>
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="__none__">— geen —</SelectItem>
                                  {BESTELGROEPEN.map(b => <SelectItem key={b} value={b}>{b}</SelectItem>)}
                                </SelectContent>
                              </Select>
                            </td>
                            <td className="px-2 py-1">
                              <div className="flex flex-wrap items-center gap-1">
                                {tags.map(t => (
                                  <Badge key={t} variant="secondary" className="text-[9px] gap-0.5 pr-0.5">
                                    {t}
                                    <button onClick={() => toggleArticleTag(a.artikelNr, t, false)}
                                      className="hover:bg-destructive/20 rounded-full p-0.5">
                                      <X className="h-2 w-2" />
                                    </button>
                                  </Badge>
                                ))}
                                <Popover
                                  open={openTagPopover === a.artikelNr}
                                  onOpenChange={(open) => {
                                    setOpenTagPopover(open ? a.artikelNr : null);
                                    if (open) setTagSearch('');
                                  }}
                                >
                                  <PopoverTrigger asChild>
                                    <Button size="icon" variant="ghost" className="h-5 w-5">
                                      <Plus className="h-3 w-3" />
                                    </Button>
                                  </PopoverTrigger>
                                  <PopoverContent align="start" className="w-56 p-2">
                                    <div className="space-y-1.5">
                                      <div className="text-[10px] font-medium text-muted-foreground px-1">Tags kiezen</div>
                                      <div className="relative">
                                        <Search className="absolute left-2 top-1.5 h-3 w-3 text-muted-foreground" />
                                        <Input
                                          autoFocus
                                          value={tagSearch}
                                          onChange={e => setTagSearch(e.target.value)}
                                          placeholder="Zoek tag…"
                                          className="h-7 pl-7 text-xs"
                                        />
                                      </div>
                                      <ScrollArea className="h-48">
                                        <div className="space-y-0.5 pr-2">
                                          {allTags.length === 0 && (
                                            <div className="text-[10px] text-muted-foreground px-1 py-1">Nog geen tags</div>
                                          )}
                                          {allTags
                                            .filter(t => t.toLowerCase().includes(tagSearch.toLowerCase()))
                                            .map(t => (
                                              <label
                                                key={t}
                                                className="flex items-center gap-2 px-1.5 py-1 rounded hover:bg-muted cursor-pointer text-xs"
                                              >
                                                <Checkbox
                                                  checked={tags.includes(t)}
                                                  onCheckedChange={(c) => toggleArticleTag(a.artikelNr, t, !!c)}
                                                  className="h-3.5 w-3.5"
                                                />
                                                <span className="truncate">{t}</span>
                                              </label>
                                            ))}
                                          {allTags.length > 0 &&
                                            !allTags.some(t => t.toLowerCase().includes(tagSearch.toLowerCase())) && (
                                              <div className="text-[10px] text-muted-foreground px-1 py-1">Geen tags gevonden</div>
                                          )}
                                        </div>
                                      </ScrollArea>
                                    </div>
                                  </PopoverContent>
                                </Popover>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      {filtered.length === 0 && (
                        <tr>
                          <td colSpan={5} className="text-center py-8 text-xs text-muted-foreground">
                            Geen artikelen gevonden.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>

            {/* Pagination Controls */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between px-3 py-2 bg-card border rounded-md text-xs shadow-sm">
                <span className="text-muted-foreground">
                  Toont {Math.min(filtered.length, (currentPage - 1) * itemsPerPage + 1)}–{Math.min(filtered.length, currentPage * itemsPerPage)} van {filtered.length} artikelen
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs px-2.5"
                    disabled={currentPage === 1}
                    onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                  >
                    Vorige
                  </Button>
                  <span className="font-semibold px-2">
                    Pagina {currentPage} van {totalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs px-2.5"
                    disabled={currentPage === totalPages}
                    onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                  >
                    Volgende
                  </Button>
                </div>
              </div>
            )}
          </TabsContent>

          <TabsContent value="tags" className="space-y-3 animate-in fade-in duration-200">
            {/* Tag beheer */}
            <Card>
              <CardHeader className="py-2 px-3">
                <CardTitle className="text-xs flex items-center gap-1.5">
                  <Tags className="h-3.5 w-3.5 text-primary" /> Tags beheren
                </CardTitle>
              </CardHeader>
              <CardContent className="p-3 pt-0">
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {allTags.map(t => {
                    const isRenamingThisTag = editingTag === t;
                    return (
                      <Badge key={t} variant="secondary" className="text-[10px] gap-1 pr-1 py-0.5">
                        {isRenamingThisTag ? (
                          <div className="flex items-center gap-1">
                            <Input
                              autoFocus
                              value={tagRenameValue}
                              onChange={e => setTagRenameValue(e.target.value)}
                              onKeyDown={e => {
                                if (e.key === 'Enter') handleSaveRenameTag(t);
                                if (e.key === 'Escape') setEditingTag(null);
                              }}
                              className="h-5 text-[10px] px-1 w-24 bg-background border-primary" />
                            <button onClick={() => handleSaveRenameTag(t)} className="p-0.5 hover:bg-primary/20 rounded">
                              <Save className="h-2.5 w-2.5 text-primary" />
                            </button>
                            <button onClick={() => setEditingTag(null)} className="p-0.5 hover:bg-destructive/20 rounded">
                              <X className="h-2.5 w-2.5 text-destructive" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <span>{t}</span>
                            <button
                              onClick={() => handleStartRenameTag(t)}
                              className="hover:bg-primary/20 rounded p-0.5"
                              title="Hernoemen">
                              <Pencil className="h-2.5 w-2.5 text-muted-foreground hover:text-foreground" />
                            </button>
                            <button
                              onClick={() => { if (confirm(`Tag "${t}" herroepen en verwijderen van alle artikelen?`)) deleteTag(t); }}
                              className="hover:bg-destructive/20 rounded-full p-0.5"
                              title="Verwijderen">
                              <X className="h-2.5 w-2.5 text-destructive" />
                            </button>
                          </>
                        )}
                      </Badge>
                    );
                  })}
                  {allTags.length === 0 && <span className="text-[10px] text-muted-foreground">Nog geen tags</span>}
                </div>
                <div className="flex items-center gap-1.5">
                  <Input
                    value={newTagInput}
                    onChange={e => setNewTagInput(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') handleAddTag(); }}
                    placeholder="Nieuwe tag…"
                    className="h-7 text-xs w-44" />
                  <Button size="sm" className="h-7 text-xs" onClick={handleAddTag}>
                    <Plus className="h-3 w-3 mr-1" /> Toevoegen
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="koppelingen" className="space-y-3 animate-in fade-in duration-200">
            <KoppelingenTab articles={articles} metaFile={metaFile} />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
