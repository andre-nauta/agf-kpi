import { useMemo } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import { getDervingWeek, getAvailableDervingWeeks } from '@/lib/derving-storage';
import { getArticleWeekData } from '@/lib/article-storage';
import { useArticleMetaFile } from '@/lib/use-article-meta';
import { AlertTriangle, TrendingUp, TrendingDown } from 'lucide-react';

const BG_COLORS: Record<string, string> = {
  'AGF DC': 'hsl(220 70% 45%)',
  'Maaltijden DC': 'hsl(160 60% 42%)',
  'Heemskerk': 'hsl(35 90% 55%)',
  'Fruity Pack': 'hsl(350 65% 55%)',
  'Extern': 'hsl(260 60% 50%)',
  'geen bestelgroep': 'hsl(0 0% 50%)',
};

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

    // Omzet per bestelgroep ophalen uit verkoopdata van dezelfde week
    const artWeekData = getArticleWeekData(year, week);
    const omzetPerBg: Record<string, number> = {};
    if (artWeekData) {
      artWeekData.articles.forEach(a => {
        const bg = meta[a.artikelNr]?.bestelgroep;
        if (!bg) return;
        omzetPerBg[bg] = (omzetPerBg[bg] || 0) + (a.totaalOmzet || 0);
      });
    }

    const groepen: { name: string; dervingEuro: number; omzetEuro: number; color: string }[] = [
      { name: 'AGF DC', dervingEuro: 0, omzetEuro: 0, color: BG_COLORS['AGF DC'] },
      { name: 'Maaltijden DC', dervingEuro: 0, omzetEuro: 0, color: BG_COLORS['Maaltijden DC'] },
      { name: 'Heemskerk', dervingEuro: 0, omzetEuro: 0, color: BG_COLORS['Heemskerk'] },
      { name: 'Fruity Pack', dervingEuro: 0, omzetEuro: 0, color: BG_COLORS['Fruity Pack'] },
      { name: 'Extern', dervingEuro: 0, omzetEuro: 0, color: BG_COLORS['Extern'] },
      { name: 'geen bestelgroep', dervingEuro: 0, omzetEuro: 0, color: BG_COLORS['geen bestelgroep'] },
    ];

    wd.articles.forEach(a => {
      const bg = meta[a.artikelNr]?.bestelgroep;
      const target = bg ? groepen.find(g => g.name === bg) : groepen.find(g => g.name === 'geen bestelgroep');
      if (target) target.dervingEuro += a.totaalDervingExclBtw;
    });

    // Omzet toevoegen aan groepen
    Object.entries(omzetPerBg).forEach(([bg, omzet]) => {
      const target = groepen.find(g => g.name === bg);
      if (target) target.omzetEuro = omzet;
    });

    return groepen
      .filter(g => g.dervingEuro > 0)
      .map(g => ({
        name: g.name,
        value: g.dervingEuro,
        color: g.color,
        omzetEuro: g.omzetEuro,
        dervingPercentage: g.omzetEuro > 0 ? (g.dervingEuro / g.omzetEuro) * 100 : 0,
      }));
  }, [year, week, meta]);

  // Bereken het dervingspercentage per bestelgroep over de afgelopen 8 weken (cumulatief)
  const historicalAverages = useMemo(() => {
    const allWeeks = getAvailableDervingWeeks()
      .filter(w => w.year < year || (w.year === year && w.week <= week))
      .sort((a, b) => b.year - a.year || b.week - a.week)
      .slice(0, 8);

    const bgSums: Record<string, { totalDerving: number; totalOmzet: number }> = {};

    allWeeks.forEach(w => {
      const wd = getDervingWeek(w.year, w.week);
      if (!wd) return;

      const artWeekData = getArticleWeekData(w.year, w.week);
      const omzetPerBg: Record<string, number> = {};
      if (artWeekData) {
        artWeekData.articles.forEach(a => {
          const bg = meta[a.artikelNr]?.bestelgroep;
          if (!bg) return;
          omzetPerBg[bg] = (omzetPerBg[bg] || 0) + (a.totaalOmzet || 0);
        });
      }

      wd.articles.forEach(a => {
        const bg = meta[a.artikelNr]?.bestelgroep;
        if (!bg) return;
        const omzet = omzetPerBg[bg] || 0;
        if (omzet > 0) {
          if (!bgSums[bg]) bgSums[bg] = { totalDerving: 0, totalOmzet: 0 };
          bgSums[bg].totalDerving += a.totaalDervingExclBtw;
          bgSums[bg].totalOmzet += omzet;
        }
      });
    });

    const averages: Record<string, number> = {};
    Object.entries(bgSums).forEach(([bg, data]) => {
      if (data.totalOmzet > 0) {
        averages[bg] = (data.totalDerving / data.totalOmzet) * 100;
      }
    });
    return averages;
  }, [year, week, meta]);

  if (pieData.length === 0) {
    return null;
  }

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
                  {pieData.map((entry, i) => (
                    <Cell key={i} fill={entry.color} />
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
            {pieData.map((g, i) => {
              const avg = historicalAverages[g.name] || 0;
              const isHigher = g.dervingPercentage > avg;
              const isLower = g.dervingPercentage < avg;
              return (
                <div key={i} className="flex items-center justify-between text-[9px]">
                  <div className="flex items-center gap-1 min-w-0">
                    <span
                      className="h-2.5 w-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: g.color }}
                    />
                    <span className="truncate">{g.name}</span>
                  </div>
                  <div className="flex items-center gap-1 tabular-nums">
                    <span className="font-semibold text-black">{fmtEuro(g.value)}</span>
                    <div className="flex items-center gap-0.5">
                      <span className="text-muted-foreground">{fmtPct(g.dervingPercentage)}</span>
                      <span className="text-muted-foreground">({fmtPct(avg)})</span>
                      {isHigher && <TrendingUp className="h-3 w-3 text-green-500" />}
                      {isLower && <TrendingDown className="h-3 w-3 text-red-500" />}
                      {!isHigher && !isLower && <span className="h-3 w-3 text-muted-foreground">–</span>}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
