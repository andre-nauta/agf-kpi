import { useMemo } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { BarChart, Bar, ResponsiveContainer, YAxis, Tooltip } from 'recharts';
import { getDervingWeek, enrichDervingArticles } from '@/lib/derving-storage';
import { getArticleWeekData } from '@/lib/article-storage';
import { useArticleMetaFile } from '@/lib/use-article-meta';
import { Bestelgroep } from '@/lib/article-meta-types';
import { AlertTriangle } from 'lucide-react';

interface Props {
  bestelgroep: Bestelgroep | null;
  year: number;
  week: number;
  color: string;
  totalDervingAllGroups: number;
}

const fmtEuro = (v: number) =>
  `€ ${v.toLocaleString('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtPct = (v: number) => `${v.toFixed(2)}%`;

export default function DervingTop5Card({ bestelgroep, year, week, color, totalDervingAllGroups }: Props) {
  const metaFile = useArticleMetaFile();
  const meta = metaFile.meta;

  const label = bestelgroep === null ? 'Geen bestelgroep' : bestelgroep;

  const data = useMemo(() => {
    const wd = getDervingWeek(year, week);
    if (!wd) return [];
    const filtered = wd.articles.filter(a => {
      if (bestelgroep === null) return !meta[a.artikelNr]?.bestelgroep;
      return meta[a.artikelNr]?.bestelgroep === bestelgroep;
    });
    if (filtered.length === 0) return [];
    const enriched = enrichDervingArticles(year, week, filtered);
    const top = [...enriched]
      .sort((a, b) => b.totaalDervingExclBtw - a.totaalDervingExclBtw)
      .slice(0, 5);

    return top.map(a => {
      const spark: { week: number; euro: number | null }[] = [];
      let sumPct = 0, cntPct = 0;
      let sumEuro = 0, cntEuro = 0;
      for (let i = 7; i >= 0; i--) {
              let w = week - i;
              let y = year;
              while (w < 1) { y -= 1; w += 52; }
              const ww = getDervingWeek(y, w);
              const row = ww?.articles.find(r => r.artikelNr === a.artikelNr);
              const euro = row ? row.totaalDervingExclBtw : 0;
              spark.push({ week: w, euro: euro > 0 ? euro : null });
              sumEuro += euro;
              cntEuro++;
              const pct = row ? row.dervingPercentage : 0;
              sumPct += pct;
              cntPct++;
            }
            const avg8Pct = cntPct ? sumPct / cntPct : 0;
            const avg8Euro = cntEuro ? sumEuro / cntEuro : 0;
      const name = meta[a.artikelNr]?.naamOverride || a.omschrijving;
      return {
        artikelNr: a.artikelNr,
        name,
        derEuro: a.totaalDervingExclBtw,
        derPct: a.dervingPercentage,
        avg8Pct,
        avg8Euro,
        spark,
      };
    });
  }, [year, week, bestelgroep, meta]);

  const groupStats = useMemo(() => {
    const wd = getDervingWeek(year, week);
    if (!wd) return { dervingEuro: 0, omzetEuro: 0, dervingPct: 0, dervingShare: 0 };

    const filtered = wd.articles.filter(a => {
      if (bestelgroep === null) return !meta[a.artikelNr]?.bestelgroep;
      return meta[a.artikelNr]?.bestelgroep === bestelgroep;
    });

    const enriched = enrichDervingArticles(year, week, filtered);
    const dervingEuro = enriched.reduce((s, a) => s + a.totaalDervingExclBtw, 0);

    const artWeekData = getArticleWeekData(year, week);
    const omzetEuro = artWeekData
      ? artWeekData.articles.reduce((s, a) => {
          const bg = meta[a.artikelNr]?.bestelgroep;
          if (bestelgroep === null) return bg ? s : s + (a.totaalOmzet || 0);
          return bg === bestelgroep ? s + (a.totaalOmzet || 0) : s;
        }, 0)
      : 0;

    const dervingPct = omzetEuro > 0 ? (dervingEuro / omzetEuro) * 100 : 0;
    const dervingShare = totalDervingAllGroups > 0 ? (dervingEuro / totalDervingAllGroups) * 100 : 0;

    return { dervingEuro, omzetEuro, dervingPct, dervingShare };
  }, [year, week, bestelgroep, meta, totalDervingAllGroups]);

  if (data.length === 0) return null;

  return (
    <Card className="overflow-hidden">
      <CardHeader
        className="py-1.5 px-2 border-b"
        style={{ borderLeft: `4px solid ${color}` }}
      >
        <CardTitle className="text-[10px] font-bold flex items-center gap-1">
          <AlertTriangle className="h-3 w-3" style={{ color }} />
          {label} — Top 5 derving
          <span className="text-[10px] font-normal text-muted-foreground ml-1">
            {fmtEuro(groupStats.dervingEuro)} · {fmtPct(groupStats.dervingPct)} van omzet · {fmtPct(groupStats.dervingShare)} dervingsaandeel
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="p-1.5">
        <div className="space-y-0">
                  <div className="flex items-center text-[8px] uppercase font-bold text-muted-foreground px-1 pb-0.5 border-b">
                              <div className="flex-1 min-w-0">Artikel</div>
                              <div className="w-16 text-right shrink-0">Derv</div>
                              <div className="w-10 text-right shrink-0">%</div>
                              <div className="w-16 text-center shrink-0">8w</div>
                              <div className="w-24 text-right shrink-0">8w gem</div>
                            </div>
                            {data.map((a, i) => (
                              <div
                                key={a.artikelNr}
                                className="flex items-center text-[9px] py-0.5 border-b border-border/30 last:border-0"
                              >
                                <div className="flex-1 min-w-0 leading-tight">
                                  <div className="font-medium truncate" title={a.name}>
                                    {i + 1}. {a.name}
                                  </div>
                                </div>
                                <div className="w-16 text-right tabular-nums font-semibold text-black leading-tight shrink-0">
                                                                  {fmtEuro(a.derEuro)}
                                                                </div>
                                                                <div className="w-10 text-right tabular-nums font-semibold text-black leading-tight shrink-0">
                                  {fmtPct(a.derPct)}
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
                                          fill={color}
                                          radius={[1, 1, 0, 0]}
                                          isAnimationActive={false}
                                        />
                                      </BarChart>
                                    </ResponsiveContainer>
                                  </div>
                                </div>
                                <div className="w-24 text-right tabular-nums text-muted-foreground text-[9px] leading-tight shrink-0 whitespace-nowrap">
                                  {fmtEuro(a.avg8Euro)} · {fmtPct(a.avg8Pct)}
                                </div>
                              </div>
                            ))}
                </div>
      </CardContent>
    </Card>
  );
}