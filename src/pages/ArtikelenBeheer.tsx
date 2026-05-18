"use client";

import { useMemo, useState, useEffect } from 'react';
import { NavBar } from '@/components/NavBar';
import { LogoBanner } from '@/components/LogoBanner';
import { AppMenu } from '@/components/AppMenu';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent,
  DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator,
  DropdownMenuCheckboxItem,
} from '@/components/ui/dropdown-menu';
import { Settings2, Tags, Plus, Trash2, AlertTriangle, Search, X, Save } from 'lucide-react';
import { toast } from 'sonner';

import { getAvailableArticleWeeks, getArticleWeekData } from '@/lib/article-storage';
import { getAvailableDervingWeeks, getDervingWeek } from '@/lib/derving-storage';
import { BESTELGROEPEN, Bestelgroep } from '@/lib/article-meta-types';
import {
  getAllMeta, getAllTags, addTag, deleteTag,
  setBestelgroep, setTags, setNaamOverride,
  bulkSetBestelgroep, bulkAddTag, bulkRemoveTag,
} from '@/lib/article-meta-storage';
import { useArticleMetaFile } from '@/lib/use-article-meta';
import { ArticleFilterBar } from '@/components/ArticleFilterBar';
import { matchesArticleFilter } from '@/lib/use-article-meta';
import { cn } from '@/lib/utils';
import { LoadingScreen } from '@/components/LoadingScreen';

interface ArticleEntry {
  artikelNr: string;
  omschrijving: string;
  inhoud: string;
  source: 'verkoop' | 'derving' | 'beide';
}

async function gatherAllArticles(): Promise<ArticleEntry[]> {
  const map = new Map<string, ArticleEntry>();

  // Verkoop: meest betrouwbare bron voor naam
  const articleWeeks = await getAvailableArticleWeeks();
  for (const w of articleWeeks) {
    const data = await getArticleWeekData(w.year, w.week);
    if (!data) continue;
    for (const a of data.articles) {
      const cur = map.get(a.artikelNr);
      if (!cur) {
        map.set(a.artikelNr, {
          artikelNr: a.artikelNr,
          omschrijving: a.omschrijving,
          inhoud: a.inhoud || '',
          source: 'verkoop',
        });
      } else if (a.omschrijving) {
        cur.omschrijving = a.omschrijving;
        if (!cur.inhoud && a.inhoud) cur.inhoud = a.inhoud;
      }
    }
  }

  // Derving: voeg art.nrs toe die nog niet bestaan
  const dervingWeeks = getAvailableDervingWeeks(); // Momenteel nog synchroon in derving-storage
  for (const w of dervingWeeks) {
    const data = getDervingWeek(w.year, w.week);
    if (!data) continue;
    for (const a of data.articles) {
      const cur = map.get(a.artikelNr);
      if (!cur) {
        map.set(a.artikelNr, {
          artikelNr: a.artikelNr,
          omschrijving: '',
          inhoud: '',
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

export default function ArtikelenBeheer() {
  const metaFile = useArticleMetaFile();
  const [articles, setArticles] = useState<ArticleEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [bgFilter, setBgFilter] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editingName, setEditingName] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [newTagInput, setNewTagInput] = useState('');

  useEffect(() => {
    const load = async () => {
      setIsLoading(true);
      const all = await gatherAllArticles();
      setArticles(all);
      setIsLoading(false);
    };
    load();
  }, []);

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
    if (checked) setTags(nr, [...cur, tag]);
    else setTags(nr, cur.filter(t => t !== tag));
  };

  const handleAddTag = () => {
    const t = newTagInput.trim();
    if (!t) return;
    addTag(t);
    setNewTagInput('');
    toast.success(`Tag "${t}" aangemaakt`);
  };

  const selectedCount = selected.size;
  const allTags = getAllTags();

  // Stats
  const zonderBg = articles.filter(a => !metaFile.meta[a.artikelNr]?.bestelgroep).length;

  if (isLoading) return <LoadingScreen message="Artikelbestand wordt opgebouwd..." />;

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <LogoBanner />
        <div className="container mx-auto px-4 py-2 flex items-center justify-between">
          <NavBar />
          <AppMenu />
        </div>
      </header>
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

        {/* Tag beheer */}
        <Card>
          <CardHeader className="py-2 px-3">
            <CardTitle className="text-xs flex items-center gap-1.5">
              <Tags className="h-3.5 w-3.5 text-primary" /> Tags beheren
            </CardTitle>
          </CardHeader>
          <CardContent className="p-3 pt-0">
            <div className="flex flex-wrap gap-1.5 mb-2">
              {allTags.map(t => (
                <Badge key={t} variant="secondary" className="text-[10px] gap-1 pr-1">
                  {t}
                  <button
                    onClick={() => { if (confirm(`Tag "${t}" verwijderen van alle artikelen?`)) deleteTag(t); }}
                    className="hover:bg-destructive/20 rounded-full p-0.5">
                    <X className="h-2.5 w-2.5" />
                  </button>
                </Badge>
              ))}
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

        {/* Filterbar + zoek */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="absolute left-2 top-2 h-3 w-3 text-muted-foreground" />
            <Input
              value={search}
              onChange={e => setSearch(e.target.value)}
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
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="sm" variant="outline" className="h-7 text-xs">
                    <Plus className="h-3 w-3 mr-1" /> Tag toevoegen
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  {allTags.map(t => (
                    <DropdownMenuItem key={t} onClick={() => {
                      bulkAddTag(Array.from(selected), t);
                      toast.success(`Tag "${t}" toegevoegd`);
                    }}>{t}</DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="sm" variant="outline" className="h-7 text-xs">
                    <Trash2 className="h-3 w-3 mr-1" /> Tag verwijderen
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  {allTags.map(t => (
                    <DropdownMenuItem key={t} onClick={() => {
                      bulkRemoveTag(Array.from(selected), t);
                      toast.success(`Tag "${t}" verwijderd`);
                    }}>{t}</DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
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
                  {filtered.map(a => {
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
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button size="icon" variant="ghost" className="h-5 w-5">
                                  <Plus className="h-3 w-3" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="start">
                                <DropdownMenuLabel className="text-[10px]">Tags</DropdownMenuLabel>
                                <DropdownMenuSeparator />
                                {allTags.length === 0 && (
                                  <DropdownMenuItem disabled className="text-[10px]">Nog geen tags</DropdownMenuItem>
                                )}
                                {allTags.map(t => (
                                  <DropdownMenuCheckboxItem
                                    key={t}
                                    checked={tags.includes(t)}
                                    onCheckedChange={(c) => toggleArticleTag(a.artikelNr, t, !!c)}>
                                    {t}
                                  </DropdownMenuCheckboxItem>
                                ))}
                              </DropdownMenuContent>
                            </DropdownMenu>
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
      </main>
    </div>
  );
}