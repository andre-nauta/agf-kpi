import { useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { WeekArticleData } from '@/lib/article-types';
import { getMergedWeekArticleData } from '@/lib/article-links';
import { getArtikelActieType } from '@/lib/article-utils';
import { getWeeksInYear } from '@/lib/kpi-types';
import { matchesArticleFilter, useArticleMetaFile } from '@/lib/use-article-meta';
import { cn } from '@/lib/utils';

interface Props {
  /** Samengevoegde weekdata van de geselecteerde week. */
  weekData: WeekArticleData;
  /** Gekozen vergelijkingsweek (merged), of null: automatisch de vorige week. */
  compareData: WeekArticleData | null;
  bgFilter?: string;
  tagFilter?: string;
  onSelectArticle?: (artikelNr: string) => void;
}

interface MoverRow {
  artikelNr: string;
  name: string;
  current: number;
  previous: number;
  diff: number;
  pct: number | null;
  isNew: boolean;
  isGone: boolean;
}

const fmtEuro = (v: number) =>
  v.toLocaleString('nl-NL', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });

export default function ArticleMoversCard({
  weekData,
  compareData,
  bgFilter = '',
  tagFilter = '',
  onSelectArticle,
}: Props) {
  const metaFile = useArticleMetaFile();
  const meta = metaFile.meta;

  const result = useMemo(() => {
    // Vergelijkingsweek: de gekozen vergelijkingsweek, anders automatisch de vorige week.
    let base: WeekArticleData | null = compareData;
    let label: string;
    if (base) {
      label = 't.o.v. week ' + base.week;
    } else {
      const prevYear = weekData.week === 1 ? weekData.year - 1 : weekData.year;
      const prevWeek = weekData.week === 1 ? getWeeksInYear(prevYear) : weekData.week - 1;
      base = getMergedWeekArticleData(prevYear, prevWeek);
      label = 't.o.v. vorige week (W' + prevWeek + ')';
    }
    if (!base) return null;

    const omzetFor = (wd: WeekArticleData) => {
      const map = new Map<string, number>();
      const names = new Map<string, string>();
      for (const a of wd.articles) {
        if (!matchesArticleFilter(a.artikelNr, meta, bgFilter, tagFilter)) continue;
        map.set(a.artikelNr, (map.get(a.artikelNr) ?? 0) + (a.totaalOmzet || 0));
        if (!names.has(a.artikelNr)) {
          names.set(a.artikelNr, meta[a.artikelNr]?.naamOverride || a.omschrijving);
        }
      }
      return { map, names };
    };

    const cur = omzetFor(weekData);
    const prev = omzetFor(base);

    const rows: MoverRow[] = [];
    for (const nr of new Set([...cur.map.keys(), ...prev.map.keys()])) {
      // Actie-artikelen zijn vanzelf volatiel: uitsluiten zodra ze in één van beide weken actie zijn.
      if (getArtikelActieType(nr, weekData.year, weekData.week) !== 'none') continue;
      if (getArtikelActieType(nr, base.year, base.week) !== 'none') continue;
      const current = cur.map.get(nr) ?? 0;
      const previous = prev.map.get(nr) ?? 0;
      const diff = current - previous;
      if (diff === 0) continue;
      rows.push({
        artikelNr: nr,
        name: cur.names.get(nr) ?? prev.names.get(nr) ?? nr,
        current,
        previous,
        diff,
        pct: previous > 0 ? (diff / previous) * 100 : null,
        isNew: previous === 0 && current > 0,
        isGone: current === 0,
      });
    }

    const stijgers = rows.filter(r => r.diff > 0).sort((a, b) => b.diff - a.diff).slice(0, 5);
    const dalers = rows.filter(r => r.diff < 0).sort((a, b) => a.diff - b.diff).slice(0, 5);
    return { stijgers, dalers, label };
  }, [weekData, compareData, bgFilter, tagFilter, meta]);

  if (!result) return null;
  if (result.stijgers.length === 0 && result.dalers.length === 0) return null;

  const pctText = (r: MoverRow) =>
    r.pct !== null ? (r.diff > 0 ? '+' : '') + r.pct.toFixed(0) + '%' : r.isNew ? 'nieuw' : 'geen omzet';

  const renderList = (rows: MoverRow[], up: boolean) => {
    if (rows.length === 0) return null;
    const Icon = up ? TrendingUp : TrendingDown;
    return (
      <div className="min-w-0">
        <div className={cn('flex items-center gap-1 text-[9px] uppercase font-bold px-1 pb-1 border-b', up ? 'text-emerald-500' : 'text-red-500')}>
          <Icon className="h-3 w-3" />
          Top {rows.length} {up ? 'stijgers' : 'dalers'}
        </div>
        {rows.map((r, i) => (
          <button
            key={r.artikelNr}
            type="button"
            onClick={onSelectArticle ? () => onSelectArticle(r.artikelNr) : undefined}
            className={cn(
              'w-full flex items-center gap-1 text-left text-[9px] py-1 border-b border-border/30 last:border-0',
              onSelectArticle && 'hover:bg-muted/50'
            )}
          >
            <span className="w-3 shrink-0 text-muted-foreground tabular-nums">{i + 1}.</span>
            <span className="flex-1 min-w-0 leading-tight">
              <span className="block font-medium truncate" title={r.name}>{r.name}</span>
              <span className="block text-muted-foreground tabular-nums whitespace-nowrap">
                {fmtEuro(r.previous)} → {fmtEuro(r.current)} · {pctText(r)}
              </span>
            </span>
            <span className={cn('w-16 shrink-0 text-right tabular-nums font-bold', up ? 'text-emerald-500' : 'text-red-500')}>
              {up ? '+' : '-'}{fmtEuro(Math.abs(r.diff))}
            </span>
          </button>
        ))}
      </div>
    );
  };

  const stijgers = renderList(result.stijgers, true);
  const dalers = renderList(result.dalers, false);

  return (
    <Card className="overflow-hidden">
      <CardHeader className="py-1.5 px-2 border-b">
        <CardTitle className="text-[10px] font-bold flex items-center gap-1">
          Stijgers & dalers (omzet)
          <span className="text-[10px] font-normal text-muted-foreground ml-1">
            {result.label} · actie-artikelen uitgesloten
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="p-1.5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-1">
          {stijgers}
          {dalers}
        </div>
      </CardContent>
    </Card>
  );
}
