import { useMemo } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Minus, TrendingDown, TrendingUp } from 'lucide-react';
import { BarChart, Bar, ResponsiveContainer, YAxis, Tooltip } from 'recharts';
import { MiniSparkline } from '@/components/MiniSparkline';
import { getArticleWeekData } from '@/lib/article-storage';
import { getDervingWeek, enrichDervingArticles } from '@/lib/derving-storage';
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

    // Eén keer de artikelrijen van de afgelopen 8 weken inladen voor de
    // per-artikel minibalkjes en 8-weekse gemiddelden van de top 5.
    const window8: { week: number; rows: Map<string, { euro: number; pct: number }> }[] = [];
    for (let i = 7; i >= 0; i--) {
      let w = week - i;
      let y = year;
      while (w < 1) { y -= 1; w += 52; }
      const ww = getDervingWeek(y, w);
      const rows = new Map<string, { euro: number; pct: number }>();
      ww?.articles.forEach(r => rows.set(r.artikelNr, { euro: r.totaalDervingExclBtw, pct: r.dervingPercentage }));
      window8.push({ week: w, rows });
    }

    // Top 5 derving-artikelen van deze week per bestelgroep
    const top5ByGroup: Record<string, {
      artikelNr: string; name: string; euro: number; pct: number;
      avg8Euro: number; avg8Pct: number;
      spark: { week: number; euro: number | null }[];
    }[]> = {};
    for (const group of GROUPS) {
      const filtered = currentWeek.articles.filter(a => meta[a.artikelNr]?.bestelgroep === group.name);
      const enriched = enrichDervingArticles(year, week, filtered);
      top5ByGroup[group.name] = [...enriched]
        .sort((a, b) => b.totaalDervingExclBtw - a.totaalDervingExclBtw)
        .slice(0, 5)
        .map(a => {
          let sumEuro = 0, cntEuro = 0, sumPct = 0, cntPct = 0;
          const spark = window8.map(({ week: w, rows }) => {
            const row = rows.get(a.artikelNr);
            const euro = row ? row.euro : 0;
            const pct = row ? row.pct : 0;
            sumEuro += euro; cntEuro++;
            sumPct += pct; cntPct++;
            return { week: w, euro: euro > 0 ? euro : null };
          });
          return {
            artikelNr: a.artikelNr,
            name: meta[a.artikelNr]?.naamOverride || a.omschrijving,
            euro: a.totaalDervingExclBtw,
            pct: a.dervingPercentage,
            avg8Euro: cntEuro ? sumEuro / cntEuro : 0,
            avg8Pct: cntPct ? sumPct / cntPct : 0,
            spark,
          };
        });
    }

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
        top5: top5ByGroup[group.name] ?? [],
      };
    });
  }, [year, week, meta]);

  if (!cards) return null;
  const hasData = cards.some(card => card.value > 0 || card.spark.some(value => value > 0));
  if (!hasData) return null;

  return (
    <div className="flex flex-col gap-2">
      {cards.map(card => {
        const isUp = card.value > card.previousValue;
        const isDown = card.value < card.previousValue;
        const TrendIcon = isUp ? TrendingUp : isDown ? TrendingDown : Minus;
        const trendColor = isUp ? 'text-red-500' : isDown ? 'text-emerald-500' : 'text-slate-400';
        const wowText = card.previousValue === 0
          ? (card.value > 0 ? 'nieuw' : '0.0%')
          : (card.wow >= 0 ? '+' : '') + card.wow.toFixed(1) + '%';

        return (
          <Card key={card.name} className="overflow-hidden shadow-sm border bg-white">
            <CardContent className="px-2 py-2 flex flex-col md:flex-row gap-3">
              <div className="md:w-[260px] shrink-0 flex flex-col">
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

              </div>

              {card.top5.length > 0 && (
                <div className="flex-1 min-w-0">
                  <p className="text-[8px] uppercase font-bold text-muted-foreground mb-0.5">Top 5 derving</p>
                  <div className="flex items-center text-[8px] uppercase font-bold text-muted-foreground px-1 pb-0.5 border-b">
                    <div className="flex-1 min-w-0">Artikel</div>
                    <div className="w-16 text-right shrink-0">Derv</div>
                    <div className="w-10 text-right shrink-0">%</div>
                    <div className="w-16 text-center shrink-0">8w</div>
                    <div className="w-24 text-right shrink-0">8w gem</div>
                  </div>
                  {card.top5.map((a, i) => (
                    <div
                      key={a.artikelNr}
                      className="flex items-center text-[9px] py-0.5 border-b border-border/30 last:border-0"
                    >
                      <div className="flex-1 min-w-0 leading-tight">
                        <div className="font-medium truncate" title={`${a.name} · ${fmtEuro(a.avg8Euro)} gem. derving over 8 weken`}>
                          {i + 1}. {a.name}
                        </div>
                      </div>
                      <div className="w-16 text-right tabular-nums font-semibold shrink-0">
                        {fmtEuro(a.euro)}
                      </div>
                      <div className="w-10 text-right tabular-nums font-semibold shrink-0">
                        {a.pct.toFixed(2)}%
                      </div>
                      <div className="w-16 flex justify-center shrink-0">
                        <div className="h-5 w-14 leading-none">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={a.spark} margin={{ top: 1, bottom: 1, left: 0, right: 0 }}>
                              <YAxis hide domain={[0, 'dataMax']} />
                              <Tooltip
                                contentStyle={{ fontSize: '9px', padding: '1px 4px', borderRadius: 4, lineHeight: 1 }}
                                formatter={(v: any) => v != null ? fmtEuro(v) : '-'}
                                labelFormatter={(l: any) => `W${l}`}
                              />
                              <Bar
                                dataKey="euro"
                                fill={card.color}
                                radius={[1, 1, 0, 0]}
                                isAnimationActive={false}
                              />
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      </div>
                      <div className="w-24 text-right tabular-nums text-muted-foreground text-[9px] leading-tight shrink-0 whitespace-nowrap">
                        {fmtEuro(a.avg8Euro)} · {a.avg8Pct.toFixed(2)}%
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
