import { useMemo } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { LineChart, Line, ResponsiveContainer, YAxis, Tooltip } from 'recharts';
import { getDervingWeek, enrichDervingArticles } from '@/lib/derving-storage';
import { getArticleMetaFile } from '@/lib/article-meta-storage';
import { useArticleMetaFile } from '@/lib/use-article-meta';
import { Bestelgroep } from '@/lib/article-meta-types';
import { AlertTriangle } from 'lucide-react';

interface Props {
  bestelgroep: Bestelgroep;
  year: number;
  week: number;
  color: string;
}

const fmtEuro = (v: number) =>
  `€ ${v.toLocaleString('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtPct = (v: number) => `${v.toFixed(2)}%`;

export default function DervingTop5Card({ bestelgroep, year, week, color }: Props) {
  // Subscribe to meta changes so card refreshes when bestelgroep wijzigt
  const metaFile = useArticleMetaFile();
  const meta = metaFile.meta;

  const data = useMemo(() => {
    const wd = getDervingWeek(year, week);
    if (!wd) return [];
    const filtered = wd.articles.filter(a => meta[a.artikelNr]?.bestelgroep === bestelgroep);
    if (filtered.length === 0) return [];
    const enriched = enrichDervingArticles(year, week, filtered);
    const top = [...enriched]
      .sort((a, b) => b.totaalDervingExclBtw - a.totaalDervingExclBtw)
      .slice(0, 5);

    return top.map(a => {
      const spark: { week: number; pct: number | null }[] = [];
      let sum = 0, cnt = 0;
      for (let i = 7; i >= 0; i--) {
        let w = week - i;
        let y = year;
        while (w < 1) { y -= 1; w += 52; }
        const ww = getDervingWeek(y, w);
        const row = ww?.articles.find(r => r.artikelNr === a.artikelNr);
        const pct = row && row.dervingPercentage > 0 ? row.dervingPercentage : null;
        spark.push({ week: w, pct });
        if (pct != null) { sum += pct; cnt++; }
      }
      const avg8 = cnt ? sum / cnt : 0;
      const name = meta[a.artikelNr]?.naamOverride || a.omschrijving;
      return {
        artikelNr: a.artikelNr,
        name,
        derEuro: a.totaalDervingExclBtw,
        derPct: a.dervingPercentage,
        avg8,
        spark,
      };
    });
  }, [year, week, bestelgroep, meta]);

  return (
    <Card className="overflow-hidden">
      <CardHeader
        className="py-2 px-3 border-b"
        style={{ borderLeft: `4px solid ${color}` }}
      >
        <CardTitle className="text-xs font-bold flex items-center gap-1.5">
          <AlertTriangle className="h-3 w-3" style={{ color }} />
          {bestelgroep} — Top 5 derving
        </CardTitle>
      </CardHeader>
      <CardContent className="p-2">
        {data.length === 0 ? (
          <div className="text-[10px] text-muted-foreground text-center py-6">
            Geen derving voor deze groep in week {week}
          </div>
        ) : (
          <div className="space-y-0.5">
            <div className="grid grid-cols-[1fr_60px_50px_56px] gap-1.5 items-center text-[9px] uppercase font-semibold text-muted-foreground px-1 pb-1 border-b">
              <div>Artikel</div>
              <div className="text-right">Derving</div>
              <div className="text-right">%</div>
              <div className="text-center">8w trend</div>
            </div>
            {data.map((a, i) => (
              <div
                key={a.artikelNr}
                className="grid grid-cols-[1fr_60px_50px_56px] gap-1.5 items-center text-[10px] py-1 border-b border-border/30 last:border-0"
              >
                <div className="min-w-0">
                  <div className="font-medium truncate" title={a.name}>
                    {i + 1}. {a.name}
                  </div>
                  <div className="text-muted-foreground text-[9px]">
                    8w gem: {fmtPct(a.avg8)}
                  </div>
                </div>
                <div className="text-right tabular-nums font-semibold text-red-600">
                  {fmtEuro(a.derEuro)}
                </div>
                <div className="text-right tabular-nums font-semibold text-orange-600">
                  {fmtPct(a.derPct)}
                </div>
                <div className="h-8 w-14 mx-auto">
                  <ResponsiveContainer>
                    <LineChart data={a.spark} margin={{ top: 2, bottom: 2, left: 0, right: 0 }}>
                      <YAxis hide domain={[0, 'dataMax']} />
                      <Tooltip
                        contentStyle={{ fontSize: '10px', padding: '2px 6px', borderRadius: 6 }}
                        formatter={(v: any) => v != null ? fmtPct(v) : '-'}
                        labelFormatter={(l: any) => `W${l}`}
                      />
                      <Line
                        type="monotone"
                        dataKey="pct"
                        stroke={color}
                        strokeWidth={1.5}
                        dot={{ r: 1.5, fill: color }}
                        isAnimationActive={false}
                        connectNulls
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
