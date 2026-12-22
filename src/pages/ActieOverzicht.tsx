import { useEffect, useMemo, useState } from 'react';
import { Header } from '@/components/Header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ArticleFilterBar } from '@/components/ArticleFilterBar';
import { Megaphone, Search, Tag } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  SALE_DAYS, SALE_DAY_LABELS,
  type ActieType, type SaleDay,
} from '@/lib/article-types';
import { initArticleStorage, getAvailableArticleWeeks, getArticleWeekData } from '@/lib/article-storage';
import { initArticleActies } from '@/lib/article-actie-storage';
import { getArtikelActieType } from '@/lib/article-utils';
import { useArticleMetaFile, matchesArticleFilter } from '@/lib/use-article-meta';
import { getWeekData } from '@/lib/kpi-storage';
import { getDateFromWeekAndDay } from '@/lib/weather-service';
import { getWeatherForDate } from '@/lib/weather-storage';
import { getTemperatureColor } from '@/lib/weather-colors-storage';

type ActieSoort = Exclude<ActieType, 'none'>;

const ACTIE_META: Record<ActieSoort, { label: string; short: string; icon: string }> = {
  week: {
    label: 'Week actie', short: 'Week',
    icon: 'text-red-500 dark:text-red-400',
  },
  weekend: {
    label: 'Weekend actie', short: 'Weekend',
    icon: 'text-amber-500 dark:text-amber-400',
  },
  'weekend-nieuwsbrief': {
    label: 'Weekend nieuwsbrief', short: 'Nieuwsbr.',
    icon: 'text-blue-500 dark:text-blue-400',
  },
  'eigen-actie': {
    label: 'Eigen actie', short: 'Eigen',
    icon: 'text-purple-500 dark:text-purple-400',
  },
};

const ACTIE_SOORTEN: ActieSoort[] = ['week', 'weekend', 'weekend-nieuwsbrief', 'eigen-actie'];

/** Prestatie: alleen de eerste rijen direct renderen, de rest laadt bij het scrollen. */
const AANTAL_INITIEEL = 60;
const AANTAL_PER_KEER = 150;

interface ActieRij {
  year: number;
  week: number;
  artikelNr: string;
  merk: string;
  omschrijving: string;
  inhoud: string;
  isWeighed: boolean;
  type: ActieSoort;
  gemPrijs: number;
  normPrijs: number;
  kortingPct: number;
  liftPct: number;
  dagen: Record<SaleDay, number>;
  klantPct: Record<SaleDay, number | null>;
  opbouw: Record<SaleDay, number | null>;
  weer: Array<number | null>;
  gemTemp: number | null;
  totaalAantal: number;
  totaalOmzet: number;
}

type SortVeld =
  | 'week' | 'type' | 'artikelNr' | 'omschrijving' | 'prijs' | 'normPrijs'
  | 'korting' | 'lift' | 'totaal' | 'omzet' | `dag_${SaleDay}`;

const TEKST_VELDEN: SortVeld[] = ['artikelNr', 'omschrijving', 'type'];

const fmtAantal = (v: number, weighed: boolean) =>
  v.toLocaleString('nl-NL', { maximumFractionDigits: weighed ? 2 : 0 });

const fmtPrijs = (v: number) => `€${v.toFixed(2)}`;

const fmtCompact = (v: number) => {
  const abs = Math.abs(v);
  if (abs >= 1000) return `${v < 0 ? '-' : ''}€${(abs / 1000).toLocaleString('nl-NL', { maximumFractionDigits: 1 })}k`;
  return `${v < 0 ? '-' : ''}€${Math.round(abs)}`;
};

const ActieOverzicht = () => {
  const [ready, setReady] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedArtikel, setSelectedArtikel] = useState('');
  const [bestelgroep, setBestelgroep] = useState('');
  const [tag, setTag] = useState('');
  const [jaarFilter, setJaarFilter] = useState('alle');
  const [types, setTypes] = useState<Record<ActieSoort, boolean>>({
    week: true, weekend: true, 'weekend-nieuwsbrief': true, 'eigen-actie': true,
  });
  const [sortVeld, setSortVeld] = useState<SortVeld>('week');
  const [sortAsc, setSortAsc] = useState(false);
  const [zichtbaar, setZichtbaar] = useState(AANTAL_INITIEEL);

  const metaFile = useArticleMetaFile();

  useEffect(() => {
    initArticleStorage()
      .then(() => initArticleActies())
      .then(() => setReady(true))
      .catch(() => setReady(true));
  }, []);

  const alleWeken = useMemo(() => {
    if (!ready) return [] as Array<{ year: number; week: number }>;
    return getAvailableArticleWeeks().sort((a, b) => (a.year - b.year) || (a.week - b.week));
  }, [ready]);

  const beschikbareJaren = useMemo(() => {
    const set = new Set(alleWeken.map(w => w.year));
    return [...set].sort((a, b) => b - a);
  }, [alleWeken]);

  const allRows = useMemo(() => {
    if (!ready) return [] as ActieRij[];
    // Historie per artikel: gem. prijs en aantal van de laatste (max 4) voorgaande weken
    const hist = new Map<string, { prijzen: number[]; aantallen: number[] }>();
    const rows: ActieRij[] = [];

    for (const { year, week } of alleWeken) {
      const data = getArticleWeekData(year, week);
      if (!data) continue;
      const wd = getWeekData(year, week);

      // Weer is voor elke rij in dezelfde week gelijk: maximaal één keer berekenen.
      let weerInfo: { weer: Array<number | null>; gemTemp: number | null } | null = null;
      const berekenWeer = () => {
        const weer: Array<number | null> = [];
        for (const d of SALE_DAYS) {
          const date = getDateFromWeekAndDay(year, week, d);
          const w = getWeatherForDate(date);
          weer.push(w && !isNaN(w.maxTemp) ? w.maxTemp : null);
        }
        const tempMetingen = weer.filter((t): t is number => t !== null);
        const gemTemp = tempMetingen.length > 0
          ? tempMetingen.reduce((s, t) => s + t, 0) / tempMetingen.length : null;
        return { weer, gemTemp };
      };

      for (const a of data.articles) {
        if (a.totaalAantal <= 0) continue;
        const gemPrijs = a.totaalOmzet / a.totaalAantal;

        const h = hist.get(a.artikelNr);
        const normPrijs = h && h.prijzen.length > 0
          ? h.prijzen.reduce((s, v) => s + v, 0) / h.prijzen.length : 0;
        const normAantal = h && h.aantallen.length > 0
          ? h.aantallen.reduce((s, v) => s + v, 0) / h.aantallen.length : 0;

        // Historie bijwerken met de huidige week (vóór de volgende week)
        if (!h) hist.set(a.artikelNr, { prijzen: [], aantallen: [] });
        const hh = hist.get(a.artikelNr)!;
        hh.prijzen.push(gemPrijs);
        hh.aantallen.push(a.totaalAantal);
        if (hh.prijzen.length > 4) { hh.prijzen.shift(); hh.aantallen.shift(); }

        const type = getArtikelActieType(a.artikelNr, year, week);
        if (type === 'none') continue;

        const dagen = {} as Record<SaleDay, number>;
        const klantPct = {} as Record<SaleDay, number | null>;
        const opbouw = {} as Record<SaleDay, number | null>;
        let cumSom = 0;
        for (const d of SALE_DAYS) {
          dagen[d] = a.dagen[d]?.aantal ?? 0;
          const klanten = wd?.days?.[d]?.klanten ?? 0;
          klantPct[d] = dagen[d] > 0 && klanten > 0 ? (dagen[d] / klanten) * 100 : null;
          cumSom += dagen[d];
          opbouw[d] = dagen[d] > 0 && a.totaalAantal > 0 ? (cumSom / a.totaalAantal) * 100 : null;
        }
        if (!weerInfo) weerInfo = berekenWeer();

        rows.push({
          year, week,
          artikelNr: a.artikelNr, merk: a.merk || '', omschrijving: a.omschrijving || '',
          inhoud: a.inhoud || '', isWeighed: a.isWeighed,
          type,
          gemPrijs,
          normPrijs,
          kortingPct: normPrijs > 0 ? ((normPrijs - gemPrijs) / normPrijs) * 100 : 0,
          liftPct: normAantal > 0 ? ((a.totaalAantal - normAantal) / normAantal) * 100 : 0,
          dagen, klantPct, opbouw,
          weer: weerInfo.weer, gemTemp: weerInfo.gemTemp,
          totaalAantal: a.totaalAantal,
          totaalOmzet: a.totaalOmzet,
        });
      }
    }
    return rows;
  }, [alleWeken, ready]);

  const uniekeArtikelen = useMemo(() => {
    const map = new Map<string, { artikelNr: string; omschrijving: string; inhoud: string; merk: string }>();
    for (const row of allRows) {
      if (!map.has(row.artikelNr)) {
        map.set(row.artikelNr, { artikelNr: row.artikelNr, omschrijving: row.omschrijving, inhoud: row.inhoud, merk: row.merk });
      }
    }
    return [...map.values()].sort((a, b) => (a.omschrijving || '').localeCompare(b.omschrijving || ''));
  }, [allRows]);

  const suggesties = useMemo(() => {
    if (selectedArtikel) return [];
    const q = search.trim().toLowerCase();
    if (q.length < 2) return [];
    return uniekeArtikelen.filter(a =>
      a.artikelNr.toLowerCase().includes(q) ||
      a.omschrijving.toLowerCase().includes(q) ||
      a.merk.toLowerCase().includes(q)
    ).slice(0, 20);
  }, [search, selectedArtikel, uniekeArtikelen]);

  const rows = useMemo(() => {
    let r = allRows;
    if (jaarFilter !== 'alle') r = r.filter(x => x.year === Number(jaarFilter));
    r = r.filter(x => types[x.type]);
    if (selectedArtikel) {
      r = r.filter(x => x.artikelNr === selectedArtikel);
    } else {
      const q = search.trim().toLowerCase();
      if (q) {
        r = r.filter(x =>
          x.artikelNr.toLowerCase().includes(q) ||
          x.omschrijving.toLowerCase().includes(q) ||
          x.merk.toLowerCase().includes(q)
        );
      }
    }
    r = r.filter(x => matchesArticleFilter(x.artikelNr, metaFile.meta, bestelgroep, tag));

    const dir = sortAsc ? 1 : -1;
    const cmp = (a: ActieRij, b: ActieRij): number => {
      switch (sortVeld) {
        case 'type': return a.type.localeCompare(b.type) * dir;
        case 'artikelNr': return a.artikelNr.localeCompare(b.artikelNr, 'nl', { numeric: true }) * dir;
        case 'omschrijving': return (a.omschrijving || '').localeCompare(b.omschrijving || '') * dir;
        case 'prijs': return (a.gemPrijs - b.gemPrijs) * dir;
        case 'normPrijs': return (a.normPrijs - b.normPrijs) * dir;
        case 'korting': return (a.kortingPct - b.kortingPct) * dir;
        case 'lift': return (a.liftPct - b.liftPct) * dir;
        case 'totaal': return (a.totaalAantal - b.totaalAantal) * dir;
        case 'omzet': return (a.totaalOmzet - b.totaalOmzet) * dir;
        default: {
          if (sortVeld.startsWith('dag_')) {
            const d = sortVeld.slice(4) as SaleDay;
            return (a.dagen[d] - b.dagen[d]) * dir;
          }
          return ((a.year - b.year) || (a.week - b.week)) * dir;
        }
      }
    };
    return [...r].sort(cmp);
  }, [allRows, jaarFilter, types, search, selectedArtikel, bestelgroep, tag, sortVeld, sortAsc, metaFile.meta]);

  // Bij gewijzigde filters of sortering opnieuw beginnen met de eerste rijen
  useEffect(() => { setZichtbaar(AANTAL_INITIEEL); }, [rows]);

  const stats = useMemo(() => {
    const uniek = new Set(rows.map(r => r.artikelNr));
    const omzet = rows.reduce((s, r) => s + r.totaalOmzet, 0);
    const verkocht = rows.reduce((s, r) => s + r.totaalAantal, 0);
    const metKorting = rows.filter(r => r.normPrijs > 0);
    const gemKorting = metKorting.length > 0
      ? metKorting.reduce((s, r) => s + r.kortingPct, 0) / metKorting.length : 0;
    return { aantal: rows.length, artikelen: uniek.size, omzet, verkocht, gemKorting };
  }, [rows]);

  const toggleSort = (veld: SortVeld) => {
    if (veld === sortVeld) {
      setSortAsc(!sortAsc);
    } else {
      setSortVeld(veld);
      setSortAsc(TEKST_VELDEN.includes(veld));
    }
  };

  const SortIcon = ({ veld }: { veld: SortVeld }) => (
    <span className="inline-block ml-0.5 text-[8px] align-middle">
      {sortVeld === veld ? (sortAsc ? '▲' : '▼') : '↕'}
    </span>
  );

  const renderKpi = (label: string, waarde: string, extra?: string) => (
    <Card className="relative overflow-hidden">
      <CardContent className="p-1.5 sm:p-2">
        <p className="text-[8px] sm:text-[9px] font-medium uppercase tracking-wide text-muted-foreground truncate">{label}</p>
        <p className="text-[11px] sm:text-sm font-bold leading-tight mt-1 truncate">{waarde}</p>
        {extra && <p className="text-[8px] sm:text-[10px] text-muted-foreground truncate">{extra}</p>}
      </CardContent>
    </Card>
  );

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main className="container mx-auto px-2 sm:px-4 py-4 space-y-4">
        {/* Titel */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Megaphone className="h-5 w-5 text-primary" />
            <h1 className="text-base font-black">Actie Overzicht</h1>
          </div>
          <div className="flex items-center gap-2 bg-white px-3 py-1 rounded-md border shadow-sm h-[30px]">
            <Tag className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="text-[10px] font-bold uppercase text-muted-foreground mr-1">Jaar:</span>
            <Select value={jaarFilter} onValueChange={setJaarFilter}>
              <SelectTrigger className="h-7 w-[90px] text-xs font-bold border-none shadow-none focus:ring-0">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="alle">Alle jaren</SelectItem>
                {beschikbareJaren.map(j => (
                  <SelectItem key={j} value={String(j)}>{j}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => { setSearch(e.target.value); setSelectedArtikel(''); }}
              placeholder="Zoek artikel, nr of merk..."
              className="h-8 pl-7 text-xs w-[180px] bg-white"
            />
            {suggesties.length > 0 && (
              <div className="absolute z-30 mt-1 w-[240px] max-h-48 overflow-auto rounded-md border bg-background shadow-md">
                {suggesties.map(a => (
                  <button
                    key={a.artikelNr}
                    type="button"
                    className="flex w-full flex-col items-start border-b px-2 py-1 text-left last:border-0 hover:bg-muted"
                    onClick={() => { setSelectedArtikel(a.artikelNr); setSearch(a.omschrijving || a.artikelNr); }}
                  >
                    <span className="text-[11px] font-medium leading-tight">
                      {a.omschrijving || 'Geen omschrijving'}
                      {a.inhoud && <span className="ml-1 text-[9px] font-normal text-muted-foreground">{a.inhoud}</span>}
                    </span>
                    <span className="text-[9px] text-muted-foreground">{a.artikelNr}</span>
                  </button>
                ))}
              </div>
            )}
            {selectedArtikel && (
              <button
                type="button"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-muted-foreground hover:text-foreground"
                title="Selectie wissen"
                onClick={() => { setSearch(''); setSelectedArtikel(''); }}
              >
                ✕
              </button>
            )}
          </div>

          <ArticleFilterBar
            bestelgroep={bestelgroep}
            tag={tag}
            onChange={(next) => {
              setBestelgroep(next.bestelgroep ?? bestelgroep);
              setTag(next.tag ?? tag);
            }}
          />

          {ACTIE_SOORTEN.map((soort) => (
            <button
              key={soort}
              type="button"
              onClick={() => setTypes(t => ({ ...t, [soort]: !t[soort] }))}
              className={cn(
                'flex items-center gap-1.5 bg-white px-2.5 py-1.5 rounded-md border shadow-sm text-xs font-bold select-none transition-colors',
                types[soort] ? 'border-primary/40 text-foreground' : 'opacity-50 text-muted-foreground'
              )}
            >
              <span className={cn(
                'inline-flex h-3.5 w-3.5 items-center justify-center rounded-[3px] border text-[9px] leading-none',
                types[soort] ? 'bg-primary border-primary text-primary-foreground' : 'bg-white border-muted-foreground/40'
              )}>
                {types[soort] ? '✓' : ''}
              </span>
              <Megaphone className={cn('h-3.5 w-3.5 shrink-0', ACTIE_META[soort].icon)} />
              <span className="hidden sm:inline">{ACTIE_META[soort].label}</span>
              <span className="sm:hidden">{ACTIE_META[soort].short}</span>
            </button>
          ))}
        </div>

        {/* KPI-cards */}
        <div className="grid grid-cols-5 gap-1 sm:gap-2">
          {renderKpi('Acties', String(stats.aantal))}
          {renderKpi('Artikelen', String(stats.artikelen))}
          {renderKpi('Verkocht', fmtAantal(stats.verkocht, false))}
          {renderKpi('Omzet', fmtCompact(stats.omzet))}
          {renderKpi('Gem. korting', stats.gemKorting > 0 ? `${stats.gemKorting.toFixed(0)}%` : '-')}
        </div>

        {/* Tabel */}
        <Card className="border shadow-sm overflow-hidden">
          <CardHeader className="py-2 px-3 bg-muted/5 border-b">
            <CardTitle className="text-xs font-bold flex items-center gap-1.5 uppercase tracking-wider">
              <Megaphone className="h-3.5 w-3.5 text-primary" /> Alle acties — {stats.aantal} resultaten
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {!ready ? (
              <div className="text-center text-xs text-muted-foreground py-8">Gegevens laden...</div>
            ) : rows.length === 0 ? (
              <div className="text-center text-xs text-muted-foreground py-8">Geen acties gevonden met deze filters.</div>
            ) : (
              <div
                className="overflow-auto max-h-[65vh]"
                onScroll={(e) => {
                  const el = e.currentTarget;
                  if (zichtbaar < rows.length && el.scrollHeight - el.scrollTop - el.clientHeight < 400) {
                    setZichtbaar((z) => Math.min(z + AANTAL_PER_KEER, rows.length));
                  }
                }}
              >
                <table className="w-full text-[10px] border-collapse table-fixed">
                  <thead>
                    <tr className="bg-muted/50 sticky top-0 z-20 border-b">
                      <th
                        className="bg-card px-1 py-1 text-center font-semibold cursor-pointer w-10"
                        title="Weeknummer; daaronder weersomstandigheden per dag (Ma t/m Za) en de gemiddelde temperatuur"
                        onClick={() => toggleSort('week')}
                      >
                        Wk <SortIcon veld="week" />
                      </th>
                      <th className="bg-card px-1 py-1 text-center font-semibold cursor-pointer w-10" onClick={() => toggleSort('type')}>
                        Type <SortIcon veld="type" />
                      </th>
                      <th className="bg-card px-1 py-1 text-left font-semibold cursor-pointer w-12" onClick={() => toggleSort('artikelNr')}>
                        Art.nr <SortIcon veld="artikelNr" />
                      </th>
                      <th className="bg-card px-1 py-1 text-left font-semibold cursor-pointer w-[170px] min-w-[170px] whitespace-nowrap" onClick={() => toggleSort('omschrijving')}>
                        Artikelnaam <SortIcon veld="omschrijving" />
                      </th>
                      <th className="bg-card px-1 py-1 text-center font-semibold cursor-pointer w-12 border-l" onClick={() => toggleSort('prijs')}>
                        Prijs <SortIcon veld="prijs" />
                      </th>
                      <th className="bg-card px-1 py-1 text-center font-semibold cursor-pointer w-12 border-l" onClick={() => toggleSort('normPrijs')}>
                        Norm. <SortIcon veld="normPrijs" />
                      </th>
                      <th className="bg-card px-1 py-1 text-center font-semibold cursor-pointer w-12 border-l" onClick={() => toggleSort('korting')}>
                        Korting <SortIcon veld="korting" />
                      </th>
                      <th className="bg-card px-1 py-1 text-center font-semibold cursor-pointer w-12 border-l" onClick={() => toggleSort('lift')}>
                        Lift <SortIcon veld="lift" />
                      </th>
                      {SALE_DAYS.map(day => (
                        <th
                          key={day}
                          className="bg-card px-1 py-1 text-center font-semibold cursor-pointer border-l w-12"
                          title="Verkocht (onder: % van het aantal klanten die dag)"
                          onClick={() => toggleSort(`dag_${day}` as SortVeld)}
                        >
                          {SALE_DAY_LABELS[day]} <SortIcon veld={`dag_${day}` as SortVeld} />
                        </th>
                      ))}
                      <th className="bg-card px-1 py-1 text-center font-semibold cursor-pointer border-l w-12" onClick={() => toggleSort('totaal')}>
                        Totaal <SortIcon veld="totaal" />
                      </th>
                      <th className="bg-card px-1 py-1 text-center font-semibold cursor-pointer border-l w-14" onClick={() => toggleSort('omzet')}>
                        Omzet <SortIcon veld="omzet" />
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.slice(0, zichtbaar).map((r) => {
                      const meta = ACTIE_META[r.type];
                      return (
                        <tr key={`${r.year}-${r.week}-${r.artikelNr}`} className="border-b hover:bg-muted/10">
                          <td className="px-1 text-center font-bold tabular-nums whitespace-nowrap">
                            <div>{r.week}<span className="font-normal text-muted-foreground">/{String(r.year).slice(2)}</span></div>
                            <div
                              className="flex items-stretch h-[10px] w-[30px] mx-auto gap-0 overflow-hidden"
                              title="Weer per verkoopdag (Ma t/m Za); daaronder de gemiddelde temperatuur"
                            >
                              {r.weer.map((temp, idx) => (
                                <div
                                  key={idx}
                                  className="w-[5px] h-full"
                                  style={{ backgroundColor: temp !== null ? getTemperatureColor(temp) : 'rgba(0,0,0,0.06)' }}
                                />
                              ))}
                            </div>
                            {r.gemTemp !== null && (
                              <div className="text-[8px] font-normal text-muted-foreground tabular-nums" title="Gemiddelde maximumtemperatuur van de actiedagen">
                                {r.gemTemp.toFixed(0)}°
                              </div>
                            )}
                          </td>
                          <td className="px-1 text-center" title={meta.label}>
                            <Megaphone className={cn('h-3.5 w-3.5 mx-auto', meta.icon)} />
                          </td>
                          <td className="px-1 text-left tabular-nums">{r.artikelNr}</td>
                          <td className="px-1 text-left truncate" title={`${r.omschrijving} ${r.inhoud}`}>
                            <div className="leading-tight font-medium truncate">{r.omschrijving} <span className="text-[9px] text-muted-foreground font-normal">{r.inhoud}</span></div>
                          </td>
                          <td className="px-1 text-center tabular-nums border-l">{fmtPrijs(r.gemPrijs)}</td>
                          <td className="px-1 text-center tabular-nums text-muted-foreground border-l">
                            {r.normPrijs > 0 ? fmtPrijs(r.normPrijs) : '-'}
                          </td>
                          <td className={cn(
                            'px-1 text-center tabular-nums border-l font-semibold',
                            r.normPrijs > 0 ? (r.kortingPct > 0 ? 'text-green-600' : r.kortingPct < 0 ? 'text-red-600' : '') : 'text-muted-foreground'
                          )}>
                            {r.normPrijs > 0 ? `${r.kortingPct.toFixed(0)}%` : '-'}
                          </td>
                          <td className={cn(
                            'px-1 text-center tabular-nums border-l',
                            r.liftPct > 0 ? 'text-emerald-600' : r.liftPct < 0 ? 'text-red-600' : ''
                          )}>
                            {r.liftPct !== 0 ? `${r.liftPct > 0 ? '+' : ''}${r.liftPct.toFixed(0)}%` : '-'}
                          </td>
                          {SALE_DAYS.map(day => (
                            <td key={day} className="px-1 text-center border-l leading-tight">
                              <div className="tabular-nums">{r.dagen[day] > 0 ? fmtAantal(r.dagen[day], r.isWeighed) : '-'}</div>
                              {(r.klantPct[day] !== null || r.opbouw[day] !== null) && (
                                <div className="flex justify-between gap-1 text-[8px] tabular-nums">
                                  {r.klantPct[day] !== null ? (
                                    <span className="text-muted-foreground" title="Aandeel van het aantal klanten die dag">
                                      {r.klantPct[day]!.toFixed(0)}%
                                    </span>
                                  ) : <span />}
                                  {r.opbouw[day] !== null && (
                                    <span className="text-primary/70 font-semibold" title="Opbouw: cumulatief aandeel in de totale verkoop van de actie">
                                      {r.opbouw[day]!.toFixed(0)}%
                                    </span>
                                  )}
                                </div>
                              )}
                            </td>
                          ))}
                          <td className="px-1 text-center font-bold tabular-nums border-l">{fmtAantal(r.totaalAantal, r.isWeighed)}</td>
                          <td className="px-1 text-center font-semibold tabular-nums border-l">{fmtCompact(r.totaalOmzet)}</td>
                        </tr>
                      );
                    })}
                    {zichtbaar < rows.length && (
                      <tr className="border-b">
                        <td colSpan={16} className="py-2 text-center text-muted-foreground">
                          <span className="inline-flex items-center gap-1 text-[10px]">
                            <Megaphone className="h-3 w-3 animate-pulse" />
                            Scroll voor meer ({zichtbaar} van {rows.length})
                          </span>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
};

export default ActieOverzicht;
