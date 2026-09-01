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
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent,
  DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator,
  DropdownMenuCheckboxItem,
} from '@/components/ui/dropdown-menu';
import { Settings2, Tags, Plus, Trash2, AlertTriangle, Search, X, Save, Pencil, Flame, Check, Minus } from 'lucide-react';
import { toast } from 'sonner';

import { getAvailableArticleWeeks, getArticleWeekData } from '@/lib/article-storage';
import { getAvailableDervingWeeks, getDervingWeek } from '@/lib/derving-storage';
import { BESTELGROEPEN, Bestelgroep } from '@/lib/article-meta-types';
import {
  getAllMeta, getAllTags, addTag, deleteTag, renameTag,
  setBestelgroep, setTags, setNaamOverride, setIsActie,
  bulkSetBestelgroep, bulkAddTag, bulkRemoveTag, bulkSetIsActie,
} from '@/lib/article-meta-storage';
import { useArticleMetaFile } from '@/lib/use-article-meta';
import { ArticleFilterBar } from '@/components/ArticleFilterBar';
import { matchesArticleFilter } from '@/lib/use-article-meta';
import { cn } from '@/lib/utils';

interface ArticleEntry {
  artikelNr: string;
  omschrijving: string;
  inhoud: string;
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

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 50;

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
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="sm" variant="outline" className="h-7 text-xs">
                    <Flame className="h-3 w-3 mr-1" /> Actie
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  <DropdownMenuItem onClick={() => {
                    bulkSetIsActie(Array.from(selected), true);
                    toast.success(`Actie aangezet voor ${selectedCount} artikelen`);
                  }}>
                    <Check className="h-3 w-3 mr-1" /> Als actie markeren
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => {
                    bulkSetIsActie(Array.from(selected), false);
                    toast.success(`Actie uitgezet voor ${selectedCount} artikelen`);
                  }}>
                    <Minus className="h-3 w-3 mr-1" /> Als geen actie markeren
                  </DropdownMenuItem>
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
                                  <th className="px-2 py-1.5 text-left font-semibold w-24">Actie</th>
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
                        <td className="px-2 py-1">
                          <button
                            onClick={() => {
                              const cur = metaFile.meta[a.artikelNr]?.isActie;
                              if (cur === true) {
                                setIsActie(a.artikelNr, false);
                                toast.success(`Actie uitgezet voor artikel ${a.artikelNr}`);
                              } else if (cur === false) {
                                setIsActie(a.artikelNr, null);
                                toast.success(`Handmatige override opgeheven voor artikel ${a.artikelNr}`);
                              } else {
                                setIsActie(a.artikelNr, true);
                                toast.success(`Actie aangezet voor artikel ${a.artikelNr}`);
                              }
                            }}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[9px] font-medium transition-colors ${
                              m?.isActie === true
                                ? 'bg-red-100 text-red-700 hover:bg-red-200 dark:bg-red-950/30 dark:text-red-400 dark:hover:bg-red-950/50'
                                : m?.isActie === false
                                  ? 'bg-gray-100 text-gray-500 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-400 dark:hover:bg-gray-700'
                                  : 'bg-muted text-muted-foreground hover:bg-muted-foreground/20'
                            }`}
                            title={m?.isActie === true ? 'Altijd actie' : m?.isActie === false ? 'Nooit actie' : 'Automatisch (handmatige override opgeheven)'}
                          >
                            {m?.isActie === true ? (
                              <><Flame className="h-2.5 w-2.5" /> Actie</>
                            ) : m?.isActie === false ? (
                              <><Minus className="h-2.5 w-2.5" /> Geen</>
                            ) : (
                              <><Minus className="h-2.5 w-2.5" /> Auto</>
                            )}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {filtered.length === 0 && (
                    <tr>
                      <td colSpan={6} className="text-center py-8 text-xs text-muted-foreground">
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
      </main>
    </div>
  );
}