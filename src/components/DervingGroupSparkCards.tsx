import { useMemo } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Minus, TrendingDown, TrendingUp } from 'lucide-react';
import { MiniSparkline } from '@/components/MiniSparkline';
import { getArticleWeekData } from '@/lib/article-storage';
import { getDervingWeek } from '@/lib/derving-storage';
import { getWeeksInYear } from '@/lib/kpi-types';
import { useArticleMetaFile } from '@/lib/use-article-meta';
import { cn } from '@/lib/utils';

// De vijf benoemde groepen uit DervingSharePieChart. "geen bestelgroep" is een restcategorie.
const GROUPS = [
  { name: 'AGF DC', color: 'hsl(220 70% 45%)' },
  { name: 'Maaltijden DC', color: 'hsl(160 60% 42%)' },
  { name: 'Heemskerk', color: 'hsl(35 90% 55%)' },
  { name: 'Fruity Pack', color: 'hsl(350 65% 55%)' },
  { name: 'Extern', color: 'hsl(260 60% 50%)' },
];

const fmtEuro = (value: number) => '€ ' + value.toLocaleString('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtPct = (value: number) => value.toFixed(1) + '%';

interface Props {
  year: number;
  week: number;
}

export default function DervingGroupSparkCards({ year, week }: Props) {
  const metaFile = useArticleMetaFile();
  const meta = metaFile.meta;

  const cards = useMemo(() => {
    const currentWeek = getDervingWeek(year, week);
    if (!currentWeek) return null;

    const totalsForWeek = (y: number, w: number): Record<string, number> => {
      const totals: Record<string, number> = {};
      GROUPS.forEach(g => { totals[g.name] = 0; });
      const weekData = getDervingWeek(y, w);
      if (!weekData) return totals;

      weekData.articles.forEach(article => {
        const group = meta[article.artikelNr]?.bestelgroep;
        if (group && totals[group] !== undefined) {
          totals[group] += article.totaalDervingExclBtw || 0;
        }
      });
      return totals;
    };

    const current = totalsForWeek(year, week);
    const previousYear = week === 1 ? year - 1 : year;
    const previousWeek = week === 1 ? getWeeksInYear(year - 1) : week - 1;
    const previous = totalsForWeek(previousYear, previousWeek);

    // Zelfde historische periode als de bestaande dashboard-sparklines: 8 weken.
    const history: Record<string, number>[] = [];
    let cursorYear = year;
    let cursorWeek = week;
    for (let i = 0; i < 8; i++) {
      history.unshift(totalsForWeek(cursorYear, cursorWeek));
      cursorWeek--;
      if (cursorWeek < 1) {
        cursorYear--;
        cursorWeek = getWeeksInYear(cursorYear);
      }
    }

    const omzetPerGroup: Record<string, number> = {};
    GROUPS.forEach(g => { omzetPerGroup[g.name] = 0; });
    const articleWeek = getArticleWeekData(year, week);
    articleWeek?.articles.forEach(article => {
      const group = meta[article.artikelNr]?.bestelgroep;
      if (group && omzetPerGroup[group] !== undefined) {
        omzetPerGroup[group] += article.totaalOmzet || 0;
      }
    });

    const totalDerving = currentWeek.totaalDervingEuro || 0;

    return GROUPS.map(group => {
      const value = current[group.name] || 0;
      const previousValue = previous[group.name] || 0;
      const spark = history.map(totals => totals[group.name] || 0);
      const average = spark.reduce((sum, value) => sum + value, 0) / spark.length;
      const wow = previousValue > 0 ? ((value - previousValue) / previousValue) * 100 : 0;
      const omzet = omzetPerGroup[group.name] || 0;

      return {
        ...group,
        value,
        previousValue,
        spark,
        average,
        wow,
        share: totalDerving > 0 ? (value / totalDerving) * 100 : 0,
        omzetPct: omzet > 0 ? (value / omzet) * 100 : 0,
      };
    });
  }, [year, week, meta]);

  if (!cards) return null;
  const hasData = cards.some(card => card.value > 0 || card.spark.some(value => value > 0));
  if (!hasData) return null;

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-2">
      {cards.map(card => {
        const isUp = card.value > card.previousValue;
        const isDown = card.value < card.previousValue;
        const TrendIcon = isUp ? TrendingUp : isDown ? TrendingDown : Minus;
        const trendColor = isUp ? 'text-red-500' : isDown ? 'text-emerald-500' : 'text-slate-400';
        const wowText = card.previousValue === 0
          ? (card.value > 0 ? 'nieuw' : '0.0%')
          : (card.wow >= 0 ? '+' : '') + card.wow.toFixed(1) + '%';

        return (
          <Card key={card.name} className="overflow-hidden shadow-sm border bg-white h-full">
            <CardContent className="px-2 py-2 flex flex-col h-full">
              <div className="flex items-start justify-between gap-1 mb-1">
                <div className="flex items-center gap-1.5 min-w-0 text-muted-foreground">
                  <span className="h-2.5 w-2.5 rounded-sm shrink-0" style={{ backgroundColor: card.color }} />
                  <p className="text-[10px] font-bold uppercase tracking-wider truncate">{card.name}</p>
                </div>
                <div className={cn('flex items-center gap-0.5 shrink-0', trendColor)}>
                  <TrendIcon className="h-3 w-3" />
                  <span className="text-[10px] font-bold">{wowText}</span>
                </div>
              </div>

              <h3 className="text-[1.05rem] font-extrabold tracking-tight whitespace-nowrap overflow-hidden text-ellipsis">
                {fmtEuro(card.value)}
              </h3>

              <div className="h-10 -mx-1 my-1.5" title={'Derving laatste 8 weken t/m week ' + week}>
                <MiniSparkline data={card.spark} color={card.color} />
              </div>

              <div className="mt-auto space-y-0.5 text-[9px]">
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Vorige week</span>
                  <span className="font-semibold tabular-nums">{fmtEuro(card.previousValue)}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Gem. 8 weken</span>
                  <span className="font-semibold tabular-nums">{fmtEuro(card.average)}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">% omzetgroep</span>
                  <span className="font-semibold tabular-nums">{fmtPct(card.omzetPct)}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">% van totaal</span>
                  <span className="font-semibold tabular-nums">{fmtPct(card.share)}</span>
                </div>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
