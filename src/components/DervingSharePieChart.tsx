import { useMemo } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import { getDervingWeek, enrichDervingArticles } from '@/lib/derving-storage';
import { useArticleMetaFile } from '@/lib/use-article-meta';
import { AlertTriangle } from 'lucide-react';

const fmtEuro = (v: number) =>
  `€ ${v.toLocaleString('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtPct = (v: number) => `${v.toFixed(1)}%`;

interface Props {
  year: number;
  week: number;
}

export default function DervingSharePieChart({ year, week }: Props) {
  const metaFile = useArticleMetaFile();
  const meta = metaFile.meta;

  const pieData = useMemo(() => {
    const wd = getDervingWeek(year, week);
    if (!wd) return [];

    // Enrich articles with omzetEuro
    const enrichedArticles = enrichDervingArticles(year, week, wd.articles);

    const groepen: {
      name: string;
      dervingEuro: number;
      omzetEuro: number;
    }[] = [
      { name: 'AGF DC', dervingEuro: 0, omzetEuro: 0 },
      { name: 'Maaltijden DC', dervingEuro: 0, omzetEuro: 0 },
      { name: 'Heemskerk', dervingEuro: 0, omzetEuro: 0 },
      { name: 'Fruity Pack', dervingEuro: 0, omzetEuro: 0 },
      { name: 'Extern', dervingEuro: 0, omzetEuro: 0 },
      { name: 'geen bestelgroep', dervingEuro: 0, omzetEuro: 0 },
    ];

    enrichedArticles.forEach(a => {
      const bg = meta[a.artikelNr]?.bestelgroep;
      const target = bg
        ? groepen.find(g => g.name === bg)
        : groepen.find(g => g.name === 'geen bestelgroep');
      if (target) {
        target.dervingEuro += a.totaalDervingExclBtw;
        target.omzetEuro += a.omzetEuro || 0;
      }
    });

    return groepen
      .filter(g => g.dervingEuro > 0)
      .map(g => ({
        name: g.name,
        value: g.dervingEuro,
        omzetEuro: g.omzetEuro,
        dervingPctOfOmzet: g.omzetEuro > 0 ? (g.dervingEuro / g.omzetEuro) * 100 : 0,
      }));
  }, [year, week, meta]);

  const totalDerving = pieData.reduce((s, d) => s + d.value, 0);

  if (pieData.length === 0) {
    return null;
  }

  // Use black for all pie slices
  const SLICE_COLOR = 'hsl(0 0% 10%)';

  return (
    <Card className="overflow-hidden">
      <CardHeader className="py-1.5 px-2 border-b">
        <CardTitle className="text-[10px] font-bold flex items-center gap-1">
          <AlertTriangle className="h-3 w-3 text-red-500" />
          Dervingsaandeel per bestelgroep — Week {week}
        </CardTitle>
      </CardHeader>
      <CardContent className="p-2">
        <div className="flex items-center gap-2">
          <div className="w-32 h-32 shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieData}
                  cx="50%"
                  cy="50%"
                  innerRadius={20}
                  outerRadius={50}
                  dataKey="value"
                  stroke="hsl(var(--background))"
                  strokeWidth={1}
                  isAnimationActive={false}
                >
                  {pieData.map((_, i) => (
                    <Cell key={i} fill={SLICE_COLOR} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{ fontSize: '9px', padding: '2px 6px', borderRadius: 4 }}
                  formatter={(v: any, name: any) => [fmtEuro(v), name]}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex-1 space-y-0.5">
            {pieData.map((g, i) => (
              <div key={i} className="flex items-center justify-between text-[9px]">
                <div className="flex items-center gap-1 min-w-0">
                  <span
                    className="h-2.5 w-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: SLICE_COLOR }}
                  />
                  <span className="truncate">{g.name}</span>
                </div>
                <div className="flex items-center gap-1 tabular-nums">
                  <span className="font-semibold text-foreground">{fmtEuro(g.value)}</span>
                  <span className="text-muted-foreground">
                    {fmtPct((g.value / totalDerving) * 100)}
                  </span>
                  {g.omzetEuro > 0 && (
                    <span className="text-muted-foreground ml-1">
                      ({fmtPct(g.dervingPctOfOmzet)} van omzet)
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}