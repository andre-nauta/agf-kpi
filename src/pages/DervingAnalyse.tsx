"use client";

import { useState, useMemo, useEffect } from 'react';
import { Header } from '@/components/Header';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { 
  TrendingUp, TrendingDown, AlertTriangle, Info, ArrowRight, 
  Euro, Package, History, LayoutDashboard, CheckCircle2, 
  X, ShoppingCart, ArrowUpRight, ArrowDownRight, Minus, SlidersHorizontal,
  ArrowUp, ArrowDown, Trash2, SearchX, Rocket, Moon, Filter,
  LineChart as LineChartIcon
} from 'lucide-react';
import { getAvailableDervingWeeks, getDervingWeek, enrichDervingArticles } from '@/lib/derving-storage';
import { getArticleWeekData, getAvailableArticleWeeks } from '@/lib/article-storage';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, AreaChart, Area, ComposedChart, Line, LineChart, ReferenceLine, LabelList } from 'recharts';
import { LoadingScreen } from '@/components/LoadingScreen';
import { ArticleFilterBar } from '@/components/ArticleFilterBar';
import { useArticleMetaFile, matchesArticleFilter } from '@/lib/use-article-meta';
import { cn } from '@/lib/utils';
import { DAYS } from '@/lib/kpi-types';
import { getDateFromWeekAndDay } from '@/lib/weather-service';
import { getWeatherForDate } from '@/lib/weather-storage';
import { getTemperatureColor, getContrastColor } from '@/lib/weather-colors-storage';

type Range = 2 | 4 | 8 | 12 | 16 | 24 | 32;

interface ArticleTrend {
  artikelNr: string;
  omschrijving: string;
  inhoud: string;
  isWeighed: boolean;
  totalEuro: number;
  totalStuks: number;
  avgOmzetEuro: number;
  avgPerc: number;
  history: { 
    week: number, 
    euro: number, 
    salesEuro: number, 
    salesQty: number,
    dervingStuks: number,
    perc: number 
  }[];
  slope: number; 
  trend: 'up' | 'down' | 'stable';
  priorEuro: number;
  priorSalesEuro: number;
  priorPerc: number;
  diffEuro: number;
  diffPct: number;
  diffPercPoints: number;
}

// Leesbare namen voor de A/B/C-categorieën in de Omzet × Derving-matrix.
const catNaam = (c: string) => c === 'A' ? 'Hoog' : c === 'B' ? 'Gemiddeld' : 'Laag';

// Chipstijl per categorie: omzet (hoog = goed) en derving (hoog = slecht).
const chipStijl = {
  omzet: {
    A: { bg: '#3B6D11', fg: '#EAF3DE', icoon: Euro, pijl: ArrowUp },
    B: { bg: '#26928D', fg: '#E6F7F9', icoon: Euro, pijl: Minus },
    C: { bg: '#185FA5', fg: '#E6F1FB', icoon: Euro, pijl: ArrowDown },
  },
  derving: {
    A: { bg: '#A32D2D', fg: '#FCEBEB', icoon: Trash2, pijl: ArrowUp },
    B: { bg: '#FAC775', fg: '#633806', icoon: Trash2, pijl: Minus },
    C: { bg: '#C0DD97', fg: '#27500A', icoon: Trash2, pijl: ArrowDown },
  },
};

// Vlakstijl van de matrix, sleutel = 'omzetCategorie-dervingCategorie'.
const matrixStijl: Record<string, { bg: string; fg: string; icoon?: any }> = {
  'A-A': { bg: '#EF9F27', fg: '#412402', icoon: AlertTriangle },
  'B-A': { bg: '#F0875A', fg: '#4A1B0C' },
  'C-A': { bg: '#E24B4A', fg: '#FCEBEB', icoon: SearchX },
  'A-B': { bg: '#E2D35E', fg: '#3A3205' },
  'B-B': { bg: '#E6E2D0', fg: '#444441' },
  'C-B': { bg: '#B592CF', fg: '#26215C' },
  'A-C': { bg: '#97C459', fg: '#173404', icoon: Rocket },
  'B-C': { bg: '#62BDB0', fg: '#04342C' },
  'C-C': { bg: '#85B7EB', fg: '#042C53', icoon: Moon },
};

const chipStyle = (soort: 'omzet' | 'derving', cat: string) => {
  const st = (chipStijl as any)[soort][cat] || (chipStijl as any)[soort].C;
  return { backgroundColor: st.bg, color: st.fg };
};

// Compacte categorie-badge met icoon (Euro/Trash2) en trendpijl.
function CatChip({ soort, cat }: { soort: 'omzet' | 'derving'; cat: string }) {
  const st = (chipStijl as any)[soort][cat] || (chipStijl as any)[soort].C;
  const Icoon = st.icoon;
  const Pijl = st.pijl;
  return (
    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold shrink-0" style={{ backgroundColor: st.bg, color: st.fg }}>
      <Icoon className="h-2.5 w-2.5" />
      <Pijl className="h-2.5 w-2.5" />
      {(soort === 'omzet' ? 'Omzet ' : 'Derving ') + catNaam(cat)}
    </span>
  );
}

// Mini-badge: alleen de twee iconen (soort + trendpijl), zonder tekst — voor de matrixkoppen.
function CatMini({ soort, cat }: { soort: 'omzet' | 'derving'; cat: string }) {
  const st = (chipStijl as any)[soort][cat] || (chipStijl as any)[soort].C;
  const Icoon = st.icoon;
  const Pijl = st.pijl;
  return (
    <span className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded shrink-0" style={{ backgroundColor: st.bg, color: st.fg }} title={(soort === 'omzet' ? 'Omzet ' : 'Derving ') + catNaam(cat)}>
      <Icoon className="h-2.5 w-2.5" />
      <Pijl className="h-2.5 w-2.5" />
    </span>
  );
}

// Mini-badge met de vlakkleur van de Omzet x Derving-matrix. De 4 hoekvlakken tonen hun
// eigen matrix-icoon; de overige vlakken tonen Euro- + afvalbak-pijl (omzet- en dervingcategorie).
// Artikelen zonder derving krijgen een eigen groene variant met vinkje, zodat het goede nieuws opvalt.
function MatrixCelBadge({ oc, dc, zonder }: { oc: string; dc: string; zonder?: boolean }) {
  const st = (matrixStijl as any)[oc + '-' + dc];
  if (!st) return null;
  const op = (chipStijl as any).omzet[oc] || (chipStijl as any).omzet.C;
  const OIcoon = op.icoon;
  const OPijl = op.pijl;
  if (zonder) {
    return (
      <span className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded shrink-0" style={{ backgroundColor: '#10b981', color: '#ffffff' }} title={'Omzet ' + catNaam(oc) + ' · Geen derving'}>
        <OIcoon className="h-2.5 w-2.5" />
        <OPijl className="h-2.5 w-2.5" />
        <CheckCircle2 className="h-2.5 w-2.5" />
      </span>
    );
  }
  const dp = (chipStijl as any).derving[dc] || (chipStijl as any).derving.C;
  const Icoon = st.icoon;
  const DIcoon = dp.icoon;
  const DPijl = dp.pijl;
  return (
    <span className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded shrink-0" style={{ backgroundColor: st.bg, color: st.fg }} title={'Omzet ' + catNaam(oc) + ' · Derving ' + catNaam(dc) + ' (' + oc + '-' + dc + ')'}>
      {Icoon && <Icoon className="h-2.5 w-2.5" />}
      {!Icoon && (
        <>
          <OIcoon className="h-2.5 w-2.5" />
          <OPijl className="h-2.5 w-2.5" />
          <DIcoon className="h-2.5 w-2.5" />
          <DPijl className="h-2.5 w-2.5" />
        </>
      )}
    </span>
  );
}

// Sankey van boven naar beneden: alle verkochte artikelen -> geen/wél derving -> dervinggroepen.
// Balkbreedte = aantal artikelen; de percentages in de banden zijn het aandeel van elke groep
// in het totaal aantal artikelen (rij 1) respectievelijk in de totale derving (rij 2).
function DervingSankey({ insight, abc }: { insight: any; abc: any }) {
  const rij: any[] = (abc && abc.rijen) || [];
  const A = rij[0] || { aantal: 0, dervingPerc: 0 };
  const B = rij[1] || { aantal: 0, dervingPerc: 0 };
  const C = rij[2] || { aantal: 0, dervingPerc: 0 };
  const totDervingArt = Math.max(1, insight.metDerving);
  const W = 328, X0 = 6, H0 = 14, H1 = 46, H2 = 90, NH = 14;
  const gap1 = 22, gap2 = 8;
  const geenPerc = Math.min(100, Math.max(0, insight.zonderDervingPerc));
  const welPerc = Math.min(100, Math.max(0, insight.metDervingPerc));
  // Doelbreedtes (met tussenruimtes) en bronbreedtes (naadloos dekkend op de bronnode erboven).
  const w1 = Math.max(0, (W - gap1) * geenPerc / 100);
  const w2 = Math.max(0, (W - gap1) * welPerc / 100);
  const s1 = W * geenPerc / 100;
  const s2 = W * welPerc / 100;
  const xGeen = X0, xWel = X0 + w1 + gap1;
  const avail2 = Math.max(0, w2 - 2 * gap2);
  const wA = avail2 * (A.aantal || 0) / totDervingArt;
  const wB = avail2 * (B.aantal || 0) / totDervingArt;
  const wC = avail2 * (C.aantal || 0) / totDervingArt;
  const sA = w2 * (A.aantal || 0) / totDervingArt;
  const sB = w2 * (B.aantal || 0) / totDervingArt;
  const sC = w2 * (C.aantal || 0) / totDervingArt;
  const xA = xWel, xB = xWel + wA + gap2, xC = xWel + wA + wB + 2 * gap2;
  // Ribbon: gevulde band van een bronsegment (y=sy, breedte sw) naar een doelnode (y=ty, breedte tw).
  const ribbon = (sx: number, sw: number, sy: number, tx: number, tw: number, ty: number) => {
    const mid1 = sy + (ty - sy) * 0.4;
    const mid2 = ty - (ty - sy) * 0.4;
    return 'M ' + sx + ' ' + sy +
      ' L ' + (sx + sw) + ' ' + sy +
      ' C ' + (sx + sw) + ' ' + mid1 + ' ' + (tx + tw) + ' ' + mid2 + ' ' + (tx + tw) + ' ' + ty +
      ' L ' + tx + ' ' + ty +
      ' C ' + tx + ' ' + mid2 + ' ' + sx + ' ' + mid1 + ' ' + sx + ' ' + sy + ' Z';
  };
  const inNode = (x: number, w: number, y: number, kleur: string, tekst: string) => (
    <text x={x + w / 2} y={y + NH / 2} textAnchor="middle" dominantBaseline="central" fontSize={9} fontWeight={700} fill={kleur}>{tekst}</text>
  );
  // Percentagelabel in het midden van een band; lange tekst alleen als de band breed genoeg is.
  const inBand = (x: number, w: number, yMid: number, kleur: string, tekstLang: string, tekstKort: string) => {
    if (w >= 84) return <text x={x + w / 2} y={yMid} textAnchor="middle" dominantBaseline="central" fontSize={8} fontWeight={700} fill={kleur}>{tekstLang}</text>;
    if (w >= 22) return <text x={x + w / 2} y={yMid} textAnchor="middle" dominantBaseline="central" fontSize={8} fontWeight={700} fill={kleur}>{tekstKort}</text>;
    return null;
  };
  return (
    <div>
      <svg viewBox="0 0 340 118" width="100%" role="img">
        <path d={ribbon(X0, s1, H0 + NH, xGeen, w1, H1)} fill="#10B981" fillOpacity={0.3} />
        <path d={ribbon(X0 + s1, s2, H0 + NH, xWel, w2, H1)} fill="#A32D2D" fillOpacity={0.3} />
        <path d={ribbon(xWel, sA, H1 + NH, xA, wA, H2)} fill="#E24B4A" fillOpacity={0.3} />
        <path d={ribbon(xWel + sA, sB, H1 + NH, xB, wB, H2)} fill="#FAC775" fillOpacity={0.3} />
        <path d={ribbon(xWel + sA + sB, sC, H1 + NH, xC, wC, H2)} fill="#FDE68A" fillOpacity={0.3} />
        <rect x={X0} y={H0} width={W} height={NH} rx={3} style={{ fill: 'hsl(var(--primary))' }} />
        {inNode(X0, W, H0, '#FFFFFF', 'Alle verkochte artikelen · ' + insight.metVerkoop)}
        {inBand(xGeen, w1, (H0 + NH + H1) / 2, '#047857', geenPerc.toFixed(0) + '% geen derving', geenPerc.toFixed(0) + '%')}
        {inBand(xWel, w2, (H0 + NH + H1) / 2, '#7F1D1D', welPerc.toFixed(0) + '% wél derving', welPerc.toFixed(0) + '%')}
        {inBand(xA, wA, (H1 + NH + H2) / 2, '#B91C1C', A.dervingPerc.toFixed(0) + '% van derving', A.dervingPerc.toFixed(0) + '%')}
        {inBand(xB, wB, (H1 + NH + H2) / 2, '#B45309', B.dervingPerc.toFixed(0) + '% van derving', B.dervingPerc.toFixed(0) + '%')}
        {inBand(xC, wC, (H1 + NH + H2) / 2, '#B45309', C.dervingPerc.toFixed(0) + '% van derving', C.dervingPerc.toFixed(0) + '%')}
        <rect x={xGeen} y={H1} width={w1} height={NH} rx={3} fill="#10B981" />
        {w1 >= 100 && inNode(xGeen, w1, H1, '#FFFFFF', 'Geen derving · ' + insight.zonderDerving)}
        {w1 < 100 && (
          <text x={xGeen + w1 / 2} y={H1 + NH + 9} textAnchor="middle" fontSize={8} fontWeight={700} fill="#047857">{insight.zonderDerving}</text>
        )}
        <rect x={xWel} y={H1} width={w2} height={NH} rx={3} fill="#A32D2D" />
        {w2 >= 100 && inNode(xWel, w2, H1, '#FFFFFF', 'Wél derving · ' + insight.metDerving)}
        {w2 < 100 && w2 >= 18 && inNode(xWel, w2, H1, '#FFFFFF', '' + insight.metDerving)}
        <rect x={xA} y={H2} width={wA} height={NH} rx={2} fill="#E24B4A" />
        <rect x={xB} y={H2} width={wB} height={NH} rx={2} fill="#FAC775" />
        <rect x={xC} y={H2} width={wC} height={NH} rx={2} fill="#FDE68A" />
        {wA >= 14 && <text x={xA + wA / 2} y={H2 + NH + 9} textAnchor="middle" fontSize={8} fontWeight={700} fill="#E24B4A">{A.aantal}</text>}
        {wB >= 14 && <text x={xB + wB / 2} y={H2 + NH + 9} textAnchor="middle" fontSize={8} fontWeight={700} fill="#B45309">{B.aantal}</text>}
        {wC >= 14 && <text x={xC + wC / 2} y={H2 + NH + 9} textAnchor="middle" fontSize={8} fontWeight={700} fill="#B45309">{C.aantal}</text>}
      </svg>
      <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2 text-[9px] text-muted-foreground leading-snug">
        <span className="flex items-start gap-1 min-w-0">
          <span className="w-2 h-2 mt-0.5 rounded-sm inline-block shrink-0" style={{ backgroundColor: '#10B981' }} />
          <span className="min-w-0">Geen derving: {insight.zonderDerving} artikelen ({geenPerc.toFixed(0)}%)</span>
        </span>
        <span className="flex items-start gap-1 min-w-0">
          <span className="w-2 h-2 mt-0.5 rounded-sm inline-block shrink-0" style={{ backgroundColor: '#A32D2D' }} />
          <span className="min-w-0">Wél derving: {insight.metDerving} artikelen ({welPerc.toFixed(0)}%)</span>
        </span>
        <span className="flex items-start gap-1 min-w-0">
          <span className="w-2 h-2 mt-0.5 rounded-sm inline-block shrink-0" style={{ backgroundColor: '#E24B4A' }} />
          <span className="min-w-0">Derving-top: {A.aantal} artikelen — {A.dervingPerc.toFixed(0)}% van de derving</span>
        </span>
        <span className="flex items-start gap-1 min-w-0">
          <span className="w-2 h-2 mt-0.5 rounded-sm inline-block shrink-0" style={{ backgroundColor: '#FAC775' }} />
          <span className="min-w-0">Midden: {B.aantal} artikelen — {B.dervingPerc.toFixed(0)}%</span>
        </span>
        <span className="flex items-start gap-1 min-w-0">
          <span className="w-2 h-2 mt-0.5 rounded-sm inline-block shrink-0" style={{ backgroundColor: '#FDE68A' }} />
          <span className="min-w-0">Rest: {C.aantal} artikelen — {C.dervingPerc.toFixed(0)}%</span>
        </span>
      </div>
      <p className="text-[9px] text-muted-foreground mt-1">Balkbreedte = aantal artikelen · percentages in de banden = aandeel artikelen (rij 1) en aandeel derving (rij 2)</p>
    </div>
  );
}

// Bewegingsgrafiek: elk artikel als traject door de tijd in het Omzet x Derving-vlak.
// De gekozen range wordt opgedeeld in periodes van 4 weken (oud -> nieuw); elke periode
// levert een punt met de totale omzet (horizontaal) en derving (verticaal) van dat blok.
// De stipkleur is de matrixvlakkleur (omzet x derving, cumulatief 80/95 binnen die
// periode), zodat je in een oogopslag ziet dat een artikel bijvoorbeeld in derving is
// gezakt terwijl de omzet steeg.
// Bewegingsgrafiek: elk artikel als traject door de tijd in het Omzet x Derving-vlak.
// De gekozen range wordt opgedeeld in periodes van 4 weken (oud -> nieuw); elke periode
// levert een punt. De positie is de RANGORDE binnen die periode (zoals in de matrix):
// het gemiddelde artikel staat in het midden en de punten zijn gelijkmatig over het
// veld verdeeld, in plaats van samengepakt linksonder bij rechte euro-assen. De
// stipkleur is de matrixvlakkleur (cumulatief 80/95 binnen die periode), zodat je
// ziet dat een artikel bijvoorbeeld in derving is gezakt terwijl de omzet steeg.
function DervingBewegingGrafiek({ artikelen, range, onSelect, selectedNr }: { artikelen: ArticleTrend[]; range: number; onSelect: (nr: string) => void; selectedNr: string | null }) {
  const [hover, setHover] = useState<{ naam: string; nr: string; periode: string; omzet: number; derving: number; oRichting: number; dRichting: number } | null>(null);

  const data = useMemo(() => {
    const nBlokken = 4;
    const refArt0 = artikelen.reduce((m, a) => (a.history.length > (m ? m.history.length : 0) ? a : m), null as ArticleTrend | null);
    const grenzen: { start: number; end: number }[] = [];
    for (let b = 0; b < nBlokken; b++) {
      const end = Math.max(0, (refArt0 ? refArt0.history.length : 0) - (nBlokken - 1 - b) * range);
      grenzen.push({ start: Math.max(0, end - range), end });
    }
    const punten = artikelen.map(a => {
      const hist = a.history;
      const reeks = grenzen.map(g => {
        let omzet = 0, derving = 0;
        for (let i = g.start; i < g.end && i < hist.length; i++) { omzet += hist[i].salesEuro; derving += hist[i].euro; }
        return { omzet, derving };
      });
      return { a, reeks, totaalDerving: reeks.reduce((s, r) => s + r.derving, 0) };
    }).filter(p => p.reeks.some(r => r.omzet > 0 || r.derving > 0));
    // Performance: bij zeer veel artikelen alleen de top op derving tekenen.
    const LIMIET = 1500;
    punten.sort((x, y) => y.totaalDerving - x.totaalDerving);
    const gebruik = punten.length > LIMIET ? punten.slice(0, LIMIET) : punten;
    // Per periode: matrixcategorie voor de kleur (cumulatief 80/95) en de rangorde-
    // percentages voor de positie (0 = laagste, 100 = hoogste, gemiddelde rond 50).
    const cats = grenzen.map((g, bi) => {
      const metD = gebruik.map(p => ({ nr: p.a.artikelNr, d: p.reeks[bi].derving })).filter(x => x.d > 0).sort((x, y) => y.d - x.d);
      const dSom = metD.reduce((s, x) => s + x.d, 0);
      let cum = 0, n80 = 0, n95 = 0;
      for (let i = 0; i < metD.length; i++) { cum += metD[i].d; if (n80 === 0 && cum >= dSom * 0.8) n80 = i + 1; if (n95 === 0 && cum >= dSom * 0.95) n95 = i + 1; }
      if (n80 === 0) n80 = metD.length;
      if (n95 === 0) n95 = metD.length;
      const dMap = new Map<string, string>();
      const dPct = new Map<string, number>();
      metD.forEach((x, i) => {
        dMap.set(x.nr, i + 1 <= n80 ? 'A' : i + 1 <= n95 ? 'B' : 'C');
        dPct.set(x.nr, metD.length > 1 ? ((metD.length - 1 - i) / (metD.length - 1)) * 100 : 100);
      });
      const metO = gebruik.map(p => ({ nr: p.a.artikelNr, o: p.reeks[bi].omzet })).filter(x => x.o > 0).sort((x, y) => y.o - x.o);
      const oSom = metO.reduce((s, x) => s + x.o, 0);
      let ocum = 0, o80 = 0, o95 = 0;
      for (let i = 0; i < metO.length; i++) { ocum += metO[i].o; if (o80 === 0 && ocum >= oSom * 0.8) o80 = i + 1; if (o95 === 0 && ocum >= oSom * 0.95) o95 = i + 1; }
      if (o80 === 0) o80 = metO.length;
      if (o95 === 0) o95 = metO.length;
      const oMap = new Map<string, string>();
      const oPct = new Map<string, number>();
      metO.forEach((x, i) => {
        oMap.set(x.nr, i + 1 <= o80 ? 'A' : i + 1 <= o95 ? 'B' : 'C');
        oPct.set(x.nr, metO.length > 1 ? ((metO.length - 1 - i) / (metO.length - 1)) * 100 : 100);
      });
      return { dMap, oMap, dPct, oPct };
    });
    const refArt = refArt0;
    const refHist: any[] = refArt ? refArt.history : [];
    
    const periodes = grenzen.map((g, bi) => {
      const wVan = refHist[g.start] ? refHist[g.start].week : null;
      const wTot = refHist[g.end - 1] ? refHist[g.end - 1].week : null;
      return 'Periode ' + (bi + 1) + (wVan && wTot ? ' (W' + wVan + (wVan === wTot ? '' : '-W' + wTot) + ')' : '');
    });
    return { gebruik, cats, periodes, beperkt: punten.length > LIMIET, totaal: punten.length };
  }, [artikelen, range]);

  // Matrixpositie van het geselecteerde artikel voor de afgelopen 4 periodes (elk zo breed
  // als het gekozen bereik), verankerd aan het einde van de beschikbare historie en telkens
  // t.o.v. alle artikelen in die periode (zelfde cumulatieve 80/95-grenzen als de matrix).
  const miniReeks = useMemo(() => {
    if (!selectedNr) return null;
    const len = range, nB = 4;
    const refArt = artikelen.reduce((m, a) => (a.history.length > (m ? m.history.length : 0) ? a : m), null as ArticleTrend | null);
    const refHist: any[] = refArt ? refArt.history : [];
    const histLen = refHist.length;
    if (histLen === 0) return null;
    const nieuwste = refHist[histLen - 1].week;
    const grenzen: { start: number; end: number }[] = [];
    for (let b = 0; b < nB; b++) {
      const end = Math.max(0, histLen - (nB - 1 - b) * len);
      grenzen.push({ start: Math.max(0, end - len), end });
    }
    const punten = artikelen.map(a => {
      const hist = a.history;
      const reeks = grenzen.map(g => {
        let omzet = 0, derving = 0;
        for (let i = g.start; i < g.end && i < hist.length; i++) { omzet += hist[i].salesEuro; derving += hist[i].euro; }
        return { omzet, derving };
      });
      return { nr: a.artikelNr, reeks };
    });
    const cat = (waarde: number, arr: number[]) => {
      if (waarde <= 0 || arr.length === 0) return '';
      const som = arr.reduce((s, v) => s + v, 0);
      let cum = 0, n80 = 0, n95 = 0;
      for (let i = 0; i < arr.length; i++) { cum += arr[i]; if (n80 === 0 && cum >= som * 0.8) n80 = i + 1; if (n95 === 0 && cum >= som * 0.95) n95 = i + 1; }
      if (n80 === 0) n80 = arr.length;
      if (n95 === 0) n95 = arr.length;
      const pos = arr.indexOf(waarde);
      return pos < n80 ? 'A' : pos < n95 ? 'B' : 'C';
    };
    const namen = ['Periode daarvoor', 'Periode ervoor', 'Vorige periode', 'Huidige periode'];
    return grenzen.map((g, bi) => {
      const leeg = g.end <= g.start;
      const metD = leeg ? [] : punten.map(p => p.reeks[bi].derving).filter(d => d > 0).sort((x, y) => y - x);
      const metO = leeg ? [] : punten.map(p => p.reeks[bi].omzet).filter(o => o > 0).sort((x, y) => y - x);
      const p = punten.find(x => x.nr === selectedNr);
      const oc = leeg ? '' : cat(p ? p.reeks[bi].omzet : 0, metO);
      const dc = leeg ? '' : cat(p ? p.reeks[bi].derving : 0, metD);
      const endW = nieuwste - (nB - 1 - bi) * len;
      const vanW = endW - len + 1;
      const naam = namen[bi] || 'Periode ' + (bi + 1);
      return { oc, dc, omzet: p ? p.reeks[bi].omzet : 0, derving: p ? p.reeks[bi].derving : 0, leeg, label: naam + ' (W' + vanW + '-W' + endW + ')' };
    });
  }, [artikelen, selectedNr, range]);

  const fmtEuro = (v: number) => '€' + Math.round(v).toLocaleString('nl-NL');
  const W = 700, H = 700, ML = 60, MR = 16, MT = 16, MB = 48;
  const X = (pct: number) => W - MR - (pct / 100) * (W - ML - MR);
  const Y = (pct: number) => H - MB - (pct / 100) * (H - MT - MB);
  const grid = [25, 50, 75];

  return (
    <div className="relative">
      <p className="text-[10px] text-muted-foreground mb-1 min-h-4">
        {hover ? (
          <>
            <span className="font-bold text-foreground">{hover.naam}</span>
            <span className="ml-1">({hover.nr}) · {hover.periode}: omzet {fmtEuro(hover.omzet)} · derving {fmtEuro(hover.derving)}</span>
            {hover.oRichting !== 0 && <span className={'ml-1 font-bold ' + (hover.oRichting > 0 ? 'text-emerald-600' : 'text-destructive')}>{hover.oRichting > 0 ? 'omzet gestegen' : 'omzet gedaald'}</span>}
            {hover.dRichting !== 0 && <span className={'ml-1 font-bold ' + (hover.dRichting > 0 ? 'text-destructive' : 'text-emerald-600')}>{hover.dRichting > 0 ? 'derving gestegen' : 'derving gedaald'}</span>}
          </>
        ) : (
          <span>Beweeg over een stip voor details · klik om het artikel te openen{data.beperkt ? ' · top ' + data.gebruik.length + ' van ' + data.totaal + ' artikelen (hoogste derving eerst)' : ''}</span>
        )}
      </p>
      <svg viewBox="0 0 700 700" className="w-full h-auto" onMouseLeave={() => setHover(null)}>
        {grid.map((v, i) => (
          <g key={'gy' + i}>
            <line x1={ML} y1={Y(v)} x2={W - MR} y2={Y(v)} stroke="#e2e8f0" strokeWidth={1} />
            <text x={ML - 6} y={Y(v)} textAnchor="end" dominantBaseline="central" fontSize={9} fill="#64748b">{v + "%"}</text>
          </g>
        ))}
        {grid.map((v, i) => (
          <g key={'gx' + i}>
            <line x1={X(v)} y1={MT} x2={X(v)} y2={H - MB} stroke="#e2e8f0" strokeWidth={1} />
            <text x={X(v)} y={H - MB + 14} textAnchor="middle" fontSize={9} fill="#64748b">{v + "%"}</text>
          </g>
        ))}
        <line x1={ML} y1={H - MB} x2={W - MR} y2={H - MB} stroke="#374151" strokeWidth={1.5} />
        <line x1={ML} y1={MT} x2={ML} y2={H - MB} stroke="#374151" strokeWidth={1.5} />
        <text x={ML + (W - ML - MR) / 2} y={H - 8} textAnchor="middle" fontSize={10} fill="#374151" fontWeight={700}>Omzet: rangorde (hoog → laag)</text>
        <text transform="rotate(-90)" x={-(MT + (H - MT - MB) / 2)} y={14} textAnchor="middle" fontSize={10} fill="#374151" fontWeight={700}>Derving: rangorde (laag → hoog)</text>
        {data.gebruik.map(p => {
          const nr = p.a.artikelNr;
          const dim = !!selectedNr && nr !== selectedNr;
          return (
            <g key={nr}>
              {(dim || !selectedNr) ? (
  null
) : selectedNr ? (
  p.reeks.slice(0, -1).map((r, bi) => {
    const c1 = ((matrixStijl as any)[(data.cats[bi].oMap.get(nr) || 'C') + '-' + (data.cats[bi].dMap.get(nr) || 'C')] || (matrixStijl as any)['C-C']).bg;
    const c2 = ((matrixStijl as any)[(data.cats[bi + 1].oMap.get(nr) || 'C') + '-' + (data.cats[bi + 1].dMap.get(nr) || 'C')] || (matrixStijl as any)['C-C']).bg;
    const x1 = X(data.cats[bi].oPct.get(nr) || 0), y1 = Y(data.cats[bi].dPct.get(nr) || 0);
    const x2 = X(data.cats[bi + 1].oPct.get(nr) || 0), y2 = Y(data.cats[bi + 1].dPct.get(nr) || 0);
    const gid = 'grad-' + nr + '-' + bi;
    const hoek = Math.atan2(y2 - y1, x2 - x1);
    return (
      <g key={'seg' + bi}>
        <defs>
          <linearGradient id={gid} gradientUnits="userSpaceOnUse" x1={x1} y1={y1} x2={x2} y2={y2}>
            <stop offset="0%" stopColor={c1} />
            <stop offset="100%" stopColor={c2} />
          </linearGradient>
        </defs>
        <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={'url(#' + gid + ')'} strokeWidth={3} strokeLinecap="round" strokeOpacity={0.85} />
        <polygon points={[(x2 - 11 * Math.cos(hoek)) + ',' + (y2 - 11 * Math.sin(hoek)), ((x2 - 19 * Math.cos(hoek)) - 5 * Math.sin(hoek)) + ',' + ((y2 - 19 * Math.sin(hoek)) + 5 * Math.cos(hoek)), ((x2 - 19 * Math.cos(hoek)) + 5 * Math.sin(hoek)) + ',' + ((y2 - 19 * Math.sin(hoek)) - 5 * Math.cos(hoek))].join(' ')} fill={c2} opacity={0.95} />
      </g>
    );
  })
) : (
  null
)}
              {p.reeks.map((r, bi) => { if (bi !== p.reeks.length - 1 && nr !== selectedNr) return null;
                const st = (matrixStijl as any)[(data.cats[bi].oMap.get(nr) || 'C') + '-' + (data.cats[bi].dMap.get(nr) || 'C')];
                const prev = bi > 0 ? p.reeks[bi - 1] : null;
                return (
                  <circle
                    key={bi}
                    cx={X(data.cats[bi].oPct.get(nr) || 0)}
                    cy={Y(data.cats[bi].dPct.get(nr) || 0)}
                    r={dim ? (bi === p.reeks.length - 1 ? 4 : 3) : selectedNr ? (bi === p.reeks.length - 1 ? 8 : 7) : (bi === p.reeks.length - 1 ? 6 : 5)}
                    opacity={dim ? 0.25 : 1}
                    fill={st ? st.bg : '#94a3b8'}
                    stroke={bi === p.reeks.length - 1 ? '#ffffff' : 'none'}
                    strokeWidth={bi === p.reeks.length - 1 ? 1 : 0}
                    className="cursor-pointer"
                    onMouseEnter={() => setHover({ naam: p.a.omschrijving, nr: nr, periode: data.periodes[bi], omzet: r.omzet, derving: r.derving, oRichting: prev ? Math.sign(r.omzet - prev.omzet) : 0, dRichting: prev ? Math.sign(r.derving - prev.derving) : 0 })}
                    onClick={() => onSelect(nr)}
                  />
                );
              })}
            </g>
          );
        })}
      </svg>
      {miniReeks && (
        <div className="mt-3">
          <p className="text-[11px] font-bold mb-1">Positie in de matrix, afgelopen 4 periodes (per {range} weken)</p>
          <div className="grid grid-cols-4 gap-3">
            {miniReeks.map((cel, i) => (
              <div key={i} className="flex flex-col items-center">
                <p className="text-[9px] text-muted-foreground mb-0.5">{cel.label}</p>
                <div className="grid mx-auto rounded-sm overflow-hidden" style={{ gridTemplateColumns: 'repeat(3, 24px)', gap: 0, lineHeight: 0 }}>
                  {['A-A', 'B-A', 'C-A', 'A-B', 'B-B', 'C-B', 'A-C', 'B-C', 'C-C'].map(key => {
                    const st = (matrixStijl as any)[key];
                    const zonder = !cel.leeg && cel.derving <= 0;
                    const actief = !cel.leeg && (zonder ? key === (cel.oc || 'C') + '-C' : key === cel.oc + '-' + cel.dc);
                    const lamp = actief ? (key === 'B-B' ? '#ffffff' : (zonder ? '#166534' : st.bg)) : st.bg;
                    
                    return (
                      <div
                        key={key}
                        className={'h-[24px] w-[24px] ' + (actief ? 'ring-2 ring-white' : 'opacity-40')}
                        style={{ backgroundColor: lamp, boxShadow: actief ? '0 0 22px 10px ' + lamp + ', 0 0 8px 4px rgba(255,255,255,0.95), 0 0 2px 2px rgba(0,0,0,0.25)' : undefined }}
                        title={actief ? (zonder ? 'Geen derving in deze periode' : 'Omzet ' + catNaam(cel.oc) + ' \u00b7 Derving ' + catNaam(cel.dc)) : ''}
                      />
                    );
                  })}
                </div>
                <p className="text-[8px] text-muted-foreground mt-0.5 flex items-center justify-center gap-0.5 whitespace-nowrap">
                  {cel.leeg ? (
                    <span>geen data</span>
                  ) : (
                    <>
                      <Euro className="h-2.5 w-2.5" />{fmtEuro(cel.omzet)}
                      <Trash2 className="h-2.5 w-2.5 ml-1" />{fmtEuro(cel.derving)}
                    </>
                  )}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function DervingAnalyse() {
  const [range, setRange] = useState<Range>(4);
  const [bgFilter, setBgFilter] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [selectedArticleNr, setSelectedArticleNr] = useState<string | null>(null);
  const [compareSort, setCompareSort] = useState<'diffEuro' | 'diffPct' | 'currentEuro' | 'priorEuro'>('diffEuro');
  const [compareDir, setCompareDir] = useState<'desc' | 'asc'>('desc');
  // Instelbare adviesdrempels voor de Derving Advies & Actie kaartjes.
  const [showInstellingen, setShowInstellingen] = useState(false);
  const [trendDrempel, setTrendDrempel] = useState(0.5);
  const [urgentDrempel, setUrgentDrempel] = useState(5);
  const [verbeterDrempel, setVerbeterDrempel] = useState(2);
  const [maxKaartjes, setMaxKaartjes] = useState(5);
  // Geselecteerd vlak in de Omzet × Derving-matrix ('OC-DC', bv. 'C-A' = Omzet Laag / Derving Hoog).
  const [abcCelKeuze, setAbcCelKeuze] = useState<string | null>(null);
  const metaFile = useArticleMetaFile();

  // Combineer derving- én verkoopweken — een week met alleen omzet (geen derving) telt óók mee.
  const availableWeeks = useMemo(() => {
    const dw = getAvailableDervingWeeks();
    const aw = getAvailableArticleWeeks();
    const map = new Map<string, { year: number; week: number }>();
    [...dw, ...aw].forEach(w => map.set(`${w.year}-${w.week}`, w));
    return Array.from(map.values())
      .sort((a, b) => b.year !== a.year ? b.year - a.year : b.week - a.week); // nieuwste eerst
  }, []);

  const analyzedData = useMemo(() => {
    if (availableWeeks.length === 0) return null;

    const totalWeeksNeeded = range * 4; // huidige + vorige periode + 2 periodes voor de mini-matrixjes
    // availableWeeks is nieuwste eerst → reverse zodat chronologisch (oudste eerst) verloopt
    const weeksToAnalyze = availableWeeks.slice(0, totalWeeksNeeded).reverse();

    // Pre-fetch derving + verkoop per week (en enrich derving 1×).
    const weekCache = weeksToAnalyze.map(w => {
      const derv = getDervingWeek(w.year, w.week);
      const sales = getArticleWeekData(w.year, w.week);
      const enriched = derv ? enrichDervingArticles(w.year, w.week, derv.articles) : [];
      return {
        year: w.year,
        week: w.week,
        sales,
        dervMap: new Map(enriched.map(a => [a.artikelNr, a])),
        salesMap: new Map(sales?.articles.map(a => [a.artikelNr, a]) || []),
        enriched,
      };
    });

    // Verzamel alle artikelen die in de periode minstens 1× derving hadden.
    const articleSet = new Set<string>();
    weekCache.forEach(wc => wc.dervMap.forEach((_, k) => articleSet.add(k)));

    const articleMap = new Map<string, ArticleTrend>();
    articleSet.forEach(artNr => {
      let metaSrc: any;
      for (const wc of weekCache) {
        const m = wc.dervMap.get(artNr);
        if (m) { metaSrc = m; break; }
      }
      articleMap.set(artNr, {
        artikelNr: artNr,
        omschrijving: metaFile.meta[artNr]?.naamOverride || metaSrc?.omschrijving || `Artikel ${artNr}`,
        inhoud: metaSrc?.inhoud || '',
        isWeighed: false,
        totalEuro: 0,
        totalStuks: 0,
        avgOmzetEuro: 0,
        avgPerc: 0,
        history: weekCache.map(w => ({ week: w.week, euro: 0, salesEuro: 0, salesQty: 0, dervingStuks: 0, perc: 0 })),
        slope: 0,
        trend: 'stable',
        priorEuro: 0,
        priorSalesEuro: 0,
        priorPerc: 0,
        diffEuro: 0,
        diffPct: 0,
        diffPercPoints: 0,
      });
    });

    // Vul per week beide datasets — ook als derving ontbreekt maar omzet bestaat.
    weekCache.forEach((wc, index) => {
      const inCurrentRange = index >= weekCache.length - range;
      articleMap.forEach((entry, artNr) => {
        const derv = wc.dervMap.get(artNr);
        const sale = wc.salesMap.get(artNr);
        if (sale?.isWeighed) entry.isWeighed = true;

        const dervEuro = derv?.totaalDervingExclBtw || 0;
        const dervStuks = derv?.dervingStuks || 0;
        const salesEuro = sale?.totaalOmzet || 0;
        const salesQty = sale?.totaalAantal || 0;

        entry.history[index].euro = dervEuro;
        entry.history[index].dervingStuks = dervStuks;
        entry.history[index].salesEuro = salesEuro;
        entry.history[index].salesQty = salesQty;
        entry.history[index].perc = salesEuro > 0 ? (dervEuro / salesEuro) * 100 : 0;

        if (inCurrentRange) {
          entry.totalEuro += dervEuro;
          entry.totalStuks += dervStuks;
          entry.avgOmzetEuro += salesEuro; // sommeer eerst, delen pas hieronder
        }
      });
    });

    const result = Array.from(articleMap.values())
      .filter(a => matchesArticleFilter(a.artikelNr, metaFile.meta, bgFilter, tagFilter))
      .map(a => {
        const totalSales = a.avgOmzetEuro; // som over huidige range
        // Percentage = som derving / som omzet over de hele periode (correct ook bij weken zonder derving).
        a.avgPerc = totalSales > 0 ? (a.totalEuro / totalSales) * 100 : (a.totalEuro > 0 ? 100 : 0);
        a.avgOmzetEuro = totalSales / range;

        const currentRangeData = a.history.slice(weekCache.length - range);
        const priorRangeData = a.history.slice(Math.max(0, weekCache.length - range * 2), weekCache.length - range);

        const currentAvg = currentRangeData.reduce((sum, h) => sum + h.euro, 0) / range;
        const priorAvg = priorRangeData.length > 0 ? priorRangeData.reduce((sum, h) => sum + h.euro, 0) / priorRangeData.length : currentAvg;

        a.slope = currentAvg - priorAvg;
        if (a.slope > trendDrempel) a.trend = 'up';
        else if (a.slope < -trendDrempel) a.trend = 'down';
        else a.trend = 'stable';

        const priorEuroSum = priorRangeData.reduce((s, h) => s + h.euro, 0);
        const priorSalesSum = priorRangeData.reduce((s, h) => s + h.salesEuro, 0);
        a.priorEuro = priorEuroSum;
        a.priorSalesEuro = priorSalesSum;
        a.priorPerc = priorSalesSum > 0 ? (priorEuroSum / priorSalesSum) * 100 : 0;
        a.diffEuro = a.totalEuro - priorEuroSum;
        a.diffPct = priorEuroSum > 0 ? ((a.totalEuro - priorEuroSum) / priorEuroSum) * 100 : (a.totalEuro > 0 ? 100 : 0);
        a.diffPercPoints = a.avgPerc - a.priorPerc;

        return a;
      });

    // Weekoverzicht voor de Derving Overzicht-kaart: derving én gehele omzet per week
    // over de geselecteerde range, meefilterend op bestelgroep/tag (als de rest van de
    // pagina). De omzet bevat óók artikelen zonder derving, zodat het percentage klopt.
    const overviewWeeks = weekCache.slice(weekCache.length - range).map(wc => {
      const derving = wc.enriched
        .filter(a => matchesArticleFilter(a.artikelNr, metaFile.meta, bgFilter, tagFilter))
        .reduce((s, a) => s + (a.totaalDervingExclBtw || 0), 0);
      const omzet = (wc.sales?.articles || [])
        .filter(a => matchesArticleFilter(a.artikelNr, metaFile.meta, bgFilter, tagFilter))
        .reduce((s, a) => s + (a.totaalOmzet || 0), 0);
      // Gemiddelde temperatuur die week (over de dagen met weerdata), met kleurendscheiding zoals op het Dashboard.
      const temps = DAYS.map(day => {
        const date = getDateFromWeekAndDay(wc.year, wc.week, day);
        const weather = date ? getWeatherForDate(date) : null;
        return weather && typeof weather.maxTemp === 'number' ? weather.maxTemp : null;
      }).filter((t): t is number => t !== null);
      const avgTemp = temps.length > 0 ? temps.reduce((s, t) => s + t, 0) / temps.length : null;
      const tempBg = avgTemp !== null ? getTemperatureColor(avgTemp) : null;
      return {
        week: wc.week,
        derving,
        omzet,
        perc: omzet > 0 ? (derving / omzet) * 100 : 0,
        avgTemp,
        tempBg,
        tempFg: tempBg !== null ? getContrastColor(tempBg) : null
      };
    });
    const overviewDerving = overviewWeeks.reduce((s, w) => s + w.derving, 0);
    const overviewOmzet = overviewWeeks.reduce((s, w) => s + w.omzet, 0);

    // Concentratie-inzichten (Pareto): hoeveel artikelen zorgen voor (bijna) alle derving
    // en hoeveel verkochte artikelen blijven juist zonder derving.
    const metDerving = result.filter(a => a.totalEuro > 0);
    const dervingSom = metDerving.reduce((s, a) => s + a.totalEuro, 0);
    const perArtikelSort = metDerving.slice().sort((a, b) => b.totalEuro - a.totalEuro);
    const salesArtSet = new Set<string>();
    weekCache.slice(weekCache.length - range).forEach(wc => wc.salesMap.forEach((_, nr) => salesArtSet.add(nr)));
    let metVerkoop = 0;
    salesArtSet.forEach(nr => { if (matchesArticleFilter(nr, metaFile.meta, bgFilter, tagFilter)) metVerkoop++; });
    let cumulatief = 0, pareto80Aantal = 0;
    if (dervingSom > 0) {
      for (const a of perArtikelSort) {
        cumulatief += a.totalEuro;
        pareto80Aantal++;
        if (cumulatief >= dervingSom * 0.8) break;
      }
    }
    const top10Perc = dervingSom > 0 ? (perArtikelSort.slice(0, 10).reduce((s, a) => s + a.totalEuro, 0) / dervingSom) * 100 : 0;
    // Grafiekdata voor de Pareto-grafiek: top 25 derving-artikelen aflopend op derving,
    // met cumulatief aandeel in de totale derving. Naam zit alleen in de tooltip, niet op de as.
    const paretoChart: { nr: number; naam: string; artikelNr: string; euro: number; cum: number }[] = [];
    let paretoCum = 0;
    perArtikelSort.slice(0, 25).forEach((a, i) => {
      paretoCum += a.totalEuro;
      paretoChart.push({
        nr: i + 1,
        naam: a.omschrijving,
        artikelNr: a.artikelNr,
        euro: a.totalEuro,
        cum: dervingSom > 0 ? (paretoCum / dervingSom) * 100 : 0,
      });
    });

    // ABC-classificatie (cumulatief 80%/95%) op derving én op omzet, plus de
    // Omzet x Derving-matrix. De omzetcategorie is gebaseerd op het volledige
    // verkochte assortiment (via salesMap); de dervingcategorie op alle
    // derving-artikelen — zo kruisen beide dimensies op dezelfde artikelen.
    const omzetPerArtikel = new Map<string, number>();
    weekCache.slice(weekCache.length - range).forEach(wc => wc.salesMap.forEach((s: any, nr: string) => {
      if (!matchesArticleFilter(nr, metaFile.meta, bgFilter, tagFilter)) return;
      omzetPerArtikel.set(nr, (omzetPerArtikel.get(nr) || 0) + ((s?.totaalOmzet as number) || 0));
    }));
    const omzetSort = Array.from(omzetPerArtikel.entries()).filter(e => e[1] > 0).sort((a, b) => b[1] - a[1]);
    const omzetSom = omzetSort.reduce((s, e) => s + e[1], 0);
    let omzetCum = 0, omzet80Aantal = 0, omzet95Aantal = 0;
    for (let i = 0; i < omzetSort.length; i++) {
      omzetCum += omzetSort[i][1];
      if (omzet80Aantal === 0 && omzetCum >= omzetSom * 0.8) omzet80Aantal = i + 1;
      if (omzet95Aantal === 0 && omzetCum >= omzetSom * 0.95) omzet95Aantal = i + 1;
    }
    if (omzet80Aantal === 0) omzet80Aantal = omzetSort.length;
    if (omzet95Aantal === 0) omzet95Aantal = omzetSort.length;
    const omzetCat = new Map<string, string>();
    const omzetInfo = new Map<string, { plek: number; cumPerc: number }>();
    let omzetCatCum = 0;
    omzetSort.forEach((e, i) => {
      omzetCatCum += e[1];
      omzetCat.set(e[0], i + 1 <= omzet80Aantal ? 'A' : i + 1 <= omzet95Aantal ? 'B' : 'C');
      omzetInfo.set(e[0], { plek: i + 1, cumPerc: omzetSom > 0 ? (omzetCatCum / omzetSom) * 100 : 0 });
    });
    let dervingCumAbc = 0, derving95Aantal = 0;
    for (let i = 0; i < perArtikelSort.length; i++) {
      dervingCumAbc += perArtikelSort[i].totalEuro;
      if (derving95Aantal === 0 && dervingCumAbc >= dervingSom * 0.95) derving95Aantal = i + 1;
    }
    if (derving95Aantal === 0) derving95Aantal = perArtikelSort.length;
    const dervingCat = new Map<string, string>();
    const dervingInfo = new Map<string, { plek: number; cumPerc: number }>();
    let dervingCatCum = 0;
    perArtikelSort.forEach((a, i) => {
      dervingCatCum += a.totalEuro;
      dervingCat.set(a.artikelNr, i + 1 <= pareto80Aantal ? 'A' : i + 1 <= derving95Aantal ? 'B' : 'C');
      dervingInfo.set(a.artikelNr, { plek: i + 1, cumPerc: dervingSom > 0 ? (dervingCatCum / dervingSom) * 100 : 0 });
    });
    // Artikelen zonder derving: verkocht in de periode maar €0 derving. Ze vallen onder
    // 'Derving Laag' (de extremeste vorm van laag) en krijgen in de tabellen een eigen
    // positieve badge. De pareto-grenzen van de derving-artikelen verschuiven niet:
    // nullen sorteren onderaan, dus rangcijfers en categorieën blijven gelijk.
    const zonderDervingArt = omzetSort
      .filter(e => !dervingCat.has(e[0]))
      .map(e => {
        const base = articleMap.get(e[0]);
        return {
          artikelNr: e[0],
          omschrijving: metaFile.meta[e[0]]?.naamOverride || base?.omschrijving || ('Artikel ' + e[0]),
          inhoud: base?.inhoud || '',
          totalEuro: 0,
          avgOmzetEuro: e[1] / range,
        };
      });
    const alleMatrixArt = metDerving.concat(zonderDervingArt);
    const matrixCellen: { omzetCat: string; dervingCat: string; aantal: number; derving: number; omzet: number; zonder: number }[] = [];
    ['A', 'B', 'C'].forEach(dc => {
      ['A', 'B', 'C'].forEach(oc => {
        let celAantal = 0, celDerving = 0, celOmzet = 0, celZonder = 0;
        alleMatrixArt.forEach(a => {
          if ((omzetCat.get(a.artikelNr) || 'C') !== oc) return;
          if ((dervingCat.get(a.artikelNr) || 'C') !== dc) return;
          celAantal++;
          celDerving += a.totalEuro;
          celOmzet += a.avgOmzetEuro * range;
          if (a.totalEuro <= 0) celZonder++;
        });
        matrixCellen.push({ omzetCat: oc, dervingCat: dc, aantal: celAantal, derving: celDerving, omzet: celOmzet, zonder: celZonder });
      });
    });
    // Artikellijst per matrixvlak: elk matrix-artikel (met of zonder derving) met zijn omzet-
    // én dervingcategorie, plus de rangcijfers (plek en cumulatief %) die verklaren waarom
    // het in dat vlak zit. Artikelen zonder derving krijgen het vlaggetje zonderDerving.
    const abcArtikelen = alleMatrixArt.map(a => {
      const oi = omzetInfo.get(a.artikelNr);
      const di = dervingInfo.get(a.artikelNr);
      const oc = omzetCat.get(a.artikelNr) || 'C';
      const dc = dervingCat.get(a.artikelNr) || 'C';
      const omzet = a.avgOmzetEuro * range;
      return {
        artikelNr: a.artikelNr,
        omschrijving: a.omschrijving,
        inhoud: a.inhoud,
        omzetCat: oc,
        dervingCat: dc,
        omzet,
        derving: a.totalEuro,
        perc: omzet > 0 ? (a.totalEuro / omzet) * 100 : (a.totalEuro > 0 ? 100 : 0),
        omzetPlek: oi ? oi.plek : 0,
        omzetCumPerc: oi ? oi.cumPerc : 0,
        dervingPlek: di ? di.plek : perArtikelSort.length + 1,
        dervingCumPerc: di ? di.cumPerc : 100,
        zonderDerving: a.totalEuro <= 0,
      };
    }).sort((x, y) => y.derving - x.derving);
    const abcTotaal = metDerving.length;
    const abcA = pareto80Aantal;
    const abcB = Math.max(0, derving95Aantal - pareto80Aantal);
    const abcC = Math.max(0, abcTotaal - derving95Aantal);
    const aDervingPerc = dervingSom > 0 ? (perArtikelSort.slice(0, abcA).reduce((s, a) => s + a.totalEuro, 0) / dervingSom) * 100 : 0;
    const bDervingPerc = dervingSom > 0 ? (perArtikelSort.slice(abcA, abcA + abcB).reduce((s, a) => s + a.totalEuro, 0) / dervingSom) * 100 : 0;
    const cDervingPerc = Math.max(0, 100 - aDervingPerc - bDervingPerc);

    return {
      articles: result.sort((a, b) => b.totalEuro - a.totalEuro),
      totalWaste: result.reduce((sum, a) => sum + a.totalEuro, 0),
      risers: result.filter(a => a.trend === 'up').length,
      fallers: result.filter(a => a.trend === 'down').length,
      weeks: weeksToAnalyze,
      overview: {
        weeks: overviewWeeks,
        totalDerving: overviewDerving,
        totalOmzet: overviewOmzet,
        avgPerWeek: range > 0 ? overviewDerving / range : 0,
        avgOmzetPerWeek: range > 0 ? overviewOmzet / range : 0,
        perc: overviewOmzet > 0 ? (overviewDerving / overviewOmzet) * 100 : 0
      },
      paretoChart,
      abc: {
        totaal: abcTotaal,
        totaalArtikelen: alleMatrixArt.length,
        zonderDerving: zonderDervingArt.length,
        rijen: [
          { cat: 'A', bereik: '0–80%', aantal: abcA, artPerc: abcTotaal > 0 ? (abcA / abcTotaal) * 100 : 0, dervingPerc: aDervingPerc, kenmerk: 'De cruciale few — genereren samen ~80% van de derving.' },
          { cat: 'B', bereik: '80–95%', aantal: abcB, artPerc: abcTotaal > 0 ? (abcB / abcTotaal) * 100 : 0, dervingPerc: bDervingPerc, kenmerk: 'De middenmoot — ca. 15% van de derving.' },
          { cat: 'C', bereik: '95–100%', aantal: abcC, artPerc: abcTotaal > 0 ? (abcC / abcTotaal) * 100 : 0, dervingPerc: cDervingPerc, kenmerk: 'De "long tail" — ca. de helft van de artikelen, maar slechts ~5% van de derving.' }
        ],
        cellen: matrixCellen,
        artikelen: abcArtikelen,
        omzetTotaal: omzetSort.length,
        dervingTotaal: perArtikelSort.length,
        omzet80: omzet80Aantal,
        omzet95: omzet95Aantal,
        derving80: pareto80Aantal,
        derving95: derving95Aantal
      },
      insight: {
        metDerving: metDerving.length,
        metVerkoop,
        zonderDerving: Math.max(0, metVerkoop - metDerving.length),
        zonderDervingPerc: metVerkoop > 0 ? Math.max(0, ((metVerkoop - metDerving.length) / metVerkoop) * 100) : 0,
        metDervingPerc: metVerkoop > 0 ? Math.min(100, (metDerving.length / metVerkoop) * 100) : 0,
        pareto80Aantal,
        pareto80Perc: metDerving.length > 0 ? (pareto80Aantal / metDerving.length) * 100 : 0,
        top10Perc,
        // Aandelen t.o.v. ALLE verkochte artikelen (voor de 100%-verdelingsbalk).
        pareto80Share: metVerkoop > 0 ? Math.min(100, (pareto80Aantal / metVerkoop) * 100) : 0,
        buitenPareto: Math.max(0, metDerving.length - pareto80Aantal),
        buitenParetoPerc: metVerkoop > 0 ? Math.max(0, ((metDerving.length - pareto80Aantal) / metVerkoop) * 100) : 0
      }
    };
  }, [range, availableWeeks, bgFilter, tagFilter, metaFile, trendDrempel]);

  useEffect(() => {
    setIsLoading(true);
    const t = setTimeout(() => setIsLoading(false), 300);
    return () => clearTimeout(t);
  }, [range, bgFilter, tagFilter]);

  const selectedArticle = useMemo(() => {
    if (!selectedArticleNr || !analyzedData) return null;
    return analyzedData.articles.find(a => a.artikelNr === selectedArticleNr) || null;
  }, [selectedArticleNr, analyzedData]);

  const comparisonStats = useMemo(() => {
    if (!selectedArticle) return null;
    
    const hist = selectedArticle.history;
    const curr = hist.slice(hist.length - range);
    const prior = hist.slice(Math.max(0, hist.length - range * 2), hist.length - range);

    const calc = (slice: typeof curr) => ({
      dervEuro: slice.reduce((s, i) => s + i.euro, 0),
      salesEuro: slice.reduce((s, i) => s + i.salesEuro, 0),
      salesQty: slice.reduce((s, i) => s + i.salesQty, 0),
      perc: slice.reduce((s, i) => s + i.salesEuro, 0) > 0 
        ? (slice.reduce((s, i) => s + i.euro, 0) / slice.reduce((s, i) => s + i.salesEuro, 0)) * 100 
        : 0
    });

    return { current: calc(curr), previous: calc(prior) };
  }, [selectedArticle, range]);

  if (!analyzedData && !isLoading) {
    return <div className="p-8 text-center">Geen dervingsgegevens beschikbaar om te analyseren.</div>;
  }

  const topOffenders = analyzedData?.articles.slice(0, 10) || [];
  // Per week gestapelde data voor de Top 10 grafiek (laatste `range` weken per artikel).
  const topOffendersWeekly = topOffenders.map(a => {
    const recent = a.history.slice(a.history.length - range);
    const row: Record<string, any> = {
      omschrijving: a.omschrijving,
      artikelNr: a.artikelNr,
      trend: a.trend,
      totalEuro: a.totalEuro,
      weeks: recent.map(h => h.week),
    };
    recent.forEach((h, i) => { row[`w${i}`] = h.euro; });
    return row;
  });

  // Weekbedrag klein en wit, gecentreerd in elk weeksegment van de Top 10-balken.
  // Wordt ná de balk zelf getekend (binnen dezelfde Bar), dus altijd bovenop de balk.
  // Alleen bij segments die breed genoeg zijn, zodat de tekst nooit onder een
  // naburig segment verdwijnt; smalle segments tonen hun waarde via de tooltip.
  const renderWeekValueLabel = (props: any) => {
    const { x, y, width, height, value } = props;
    const v = Number(value) || 0;
    const rounded = Math.round(v);
    if (rounded <= 0 || !width || width < 24 || !height || height <= 0) return null;
    return (
      <text
        x={x + width / 2}
        y={y + height / 2}
        fill="#fff"
        fontSize={7.5}
        fontWeight={700}
        textAnchor="middle"
        dominantBaseline="central"
        stroke="rgba(0,0,0,0.45)"
        strokeWidth={1}
        paintOrder="stroke"
      >
        €{rounded}
      </text>
    );
  };
  const urgentArticles = analyzedData?.articles.filter(a => a.trend === 'up' && a.totalEuro > range * urgentDrempel).slice(0, maxKaartjes) || [];
  const improvingArticles = analyzedData?.articles.filter(a => a.trend === 'down' && a.totalEuro > range * verbeterDrempel).slice(0, maxKaartjes) || [];
  // Extra cijfers voor de Stijgende/Dalende Trend-blokken: omvang per groep, aandeel in de
  // totale derving, verandering t.o.v. de vorige periode en het opvallendste artikel per groep.
  const trendUpArtikelen = analyzedData?.articles.filter(a => a.trend === 'up') || [];
  const trendDownArtikelen = analyzedData?.articles.filter(a => a.trend === 'down') || [];
  const trendTotaalDerving = analyzedData?.totalWaste || 0;
  const trendUpDerving = trendUpArtikelen.reduce((s, a) => s + a.totalEuro, 0);
  const trendDownDerving = trendDownArtikelen.reduce((s, a) => s + a.totalEuro, 0);
  const trendUpShare = trendTotaalDerving > 0 ? (trendUpDerving / trendTotaalDerving) * 100 : 0;
  const trendDownShare = trendTotaalDerving > 0 ? (trendDownDerving / trendTotaalDerving) * 100 : 0;
  const trendUpToename = trendUpArtikelen.reduce((s, a) => s + (a.totalEuro - a.priorEuro), 0);
  const trendDownBesparing = trendDownArtikelen.reduce((s, a) => s + (a.priorEuro - a.totalEuro), 0);
  const trendTopStijger = trendUpArtikelen.slice().sort((a, b) => b.slope - a.slope)[0];
  const trendTopDaler = trendDownArtikelen.slice().sort((a, b) => a.slope - b.slope)[0];
  // Cel-zoeker voor de Omzet x Derving-matrix in de ABC-kaart.
  const abcCel = (oc: string, dc: string) => (analyzedData?.abc?.cellen || []).find(c => c.omzetCat === oc && c.dervingCat === dc) || { omzetCat: oc, dervingCat: dc, aantal: 0, derving: 0, omzet: 0, zonder: 0 };
  // Artikelen in het geselecteerde matrixvlak, aflopend gesorteerd op derving.
  const abcCelArtikelen = (() => {
    if (!analyzedData?.abc?.artikelen || !abcCelKeuze) return [];
    const [oc, dc] = abcCelKeuze.split('-');
    return analyzedData.abc.artikelen.filter((a: any) => a.omzetCat === oc && a.dervingCat === dc);
  })();

  // Matrixpositie (omzet- x dervingcategorie) per artikel, voor het matrix-badge in de Vergelijking-tabel.
  const abcArtikelMap = useMemo(() => new Map<string, any>((analyzedData?.abc?.artikelen || []).map((x: any) => [x.artikelNr, x] as [string, any])), [analyzedData]);

  const comparisonRows = useMemo(() => {
    if (!analyzedData) return [];
    const arr = analyzedData.articles.filter(a => a.totalEuro > 0 || a.priorEuro > 0);
    arr.sort((a, b) => {
      let va = 0, vb = 0;
      if (compareSort === 'diffEuro') { va = a.diffEuro; vb = b.diffEuro; }
      else if (compareSort === 'diffPct') { va = a.diffPct; vb = b.diffPct; }
      else if (compareSort === 'currentEuro') { va = a.totalEuro; vb = b.totalEuro; }
      else { va = a.priorEuro; vb = b.priorEuro; }
      return compareDir === 'desc' ? vb - va : va - vb;
    });
    return arr;
  }, [analyzedData, compareSort, compareDir]);

  const toggleCompareSort = (f: typeof compareSort) => {
    if (compareSort === f) setCompareDir(d => d === 'desc' ? 'asc' : 'desc');
    else { setCompareSort(f); setCompareDir('desc'); }
  };

  const SortIndicator = ({ f }: { f: typeof compareSort }) => {
    if (compareSort !== f) return <span className="opacity-30 ml-0.5">↕</span>;
    return <span className="ml-0.5">{compareDir === 'desc' ? '↓' : '↑'}</span>;
  };

  const formatEuro = (v: number) => `€${v.toLocaleString('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const formatCompactEuro = (v: number) => `€${Math.round(v).toLocaleString('nl-NL')}`;
  // Derving als percentage van de gehele omzet over de geselecteerde weken (doel: max 2%).
  const dervingPerc = analyzedData?.overview?.perc ?? 0;
  // Naam van de actieve bestelgroep/tag-selectie voor de titel van het Derving Overzicht.
  const overzichtSelectie = [
    bgFilter ? (bgFilter === '__none__' ? 'Zonder bestelgroep' : bgFilter) : null,
    tagFilter ? (tagFilter === '__none__' ? 'Zonder tag' : tagFilter) : null,
  ].filter(Boolean).join(' · ');

  // Compact overzicht voor de advieskaarten: derving (incl. stuks), derving %, verkoop en trendgrafiek.
  const AdviceStats = ({ a }: { a: ArticleTrend }) => {
    const splitIdx = Math.max(0, a.history.length - range);
    const recent = a.history.slice(splitIdx);
    const salesQty = recent.reduce((s, h) => s + h.salesQty, 0);
    // Grafiekdata: eerdere periode + huidige periode als aparte reeksen, zodat de eerdere weken verlicht getoond worden.
    const chartData = a.history.map((h, i) => ({
      idx: i,
      week: h.week,
      euro: h.euro,
      salesRecent: i >= splitIdx ? h.salesEuro : null,
      salesPrior: i <= splitIdx ? h.salesEuro : null,
      percRecent: i >= splitIdx ? h.perc : null,
      percPrior: i <= splitIdx ? h.perc : null,
      isRecent: i >= splitIdx,
    }));
    const qtyUnit = a.isWeighed ? 'kg' : 'st';
    // Verschil in verkoop tussen huidige en eerdere periode (voor de vorige-periode-regel).
    const salesDiff = a.avgOmzetEuro * range - a.priorSalesEuro;
    // Aantallen van de eerdere periode + verschil met de huidige periode (derving in stuks, verkoop in stuks/kg).
    const priorData = a.history.slice(0, splitIdx);
    const priorDervingStuks = priorData.reduce((s, h) => s + h.dervingStuks, 0);
    const priorSalesQty = priorData.reduce((s, h) => s + h.salesQty, 0);
    const dervingStuksDiff = Math.round(a.totalStuks) - Math.round(priorDervingStuks);
    const salesQtyDiff = salesQty - priorSalesQty;
    // Of er een eerdere periode is om mee te vergelijken.
    const heeftEerdere = splitIdx > 0;
    return (
      <div className="mt-2">
        <div className="grid grid-cols-4 gap-1.5">
          <p className="text-[9px] uppercase font-bold text-muted-foreground" />
          <p className="text-[9px] uppercase font-bold text-muted-foreground">Vorige {range} wk</p>
          <p className="text-[9px] uppercase font-bold text-muted-foreground">Huidige {range} wk</p>
          <p className="text-[9px] uppercase font-bold text-muted-foreground">Verschil</p>
          <p className="text-[9px] uppercase text-muted-foreground self-center">Derving</p>
          <p className="font-bold text-[11px] tabular-nums">
            {heeftEerdere ? (
              <>
                €{a.priorEuro.toFixed(0)}
                <span className="font-normal text-muted-foreground"> ({Math.round(priorDervingStuks)} st)</span>
              </>
            ) : '—'}
          </p>
          <p className="font-bold text-[11px] tabular-nums">
            €{a.totalEuro.toFixed(0)}
            <span className="font-normal text-muted-foreground"> ({Math.round(a.totalStuks)} st)</span>
          </p>
          <p className={cn("font-bold text-[11px] tabular-nums", a.diffEuro > 0 ? "text-destructive" : a.diffEuro < 0 ? "text-emerald-600" : "text-muted-foreground")}>
            {heeftEerdere ? (
              <>
                {a.diffEuro === 0 ? '±' : a.diffEuro > 0 ? '+' : '-'}€{Math.abs(a.diffEuro).toFixed(0)}
                <span className={cn("font-normal", dervingStuksDiff > 0 ? "text-destructive" : dervingStuksDiff < 0 ? "text-emerald-600" : "text-muted-foreground")}> ({dervingStuksDiff === 0 ? '±' : dervingStuksDiff > 0 ? '+' : '-'}{Math.abs(dervingStuksDiff).toFixed(0)} st)</span>
              </>
            ) : '—'}
          </p>
          <p className="text-[9px] uppercase text-muted-foreground self-center">Derving %</p>
          <p className={cn("font-bold text-[11px] tabular-nums", a.priorPerc > 5 ? "text-destructive" : a.priorPerc > 2 ? "text-orange-600" : "text-emerald-600")}>
            {heeftEerdere ? a.priorPerc.toFixed(1) + '%' : '—'}
          </p>
          <p className={cn("font-bold text-[11px] tabular-nums", a.avgPerc > 5 ? "text-destructive" : a.avgPerc > 2 ? "text-orange-600" : "text-emerald-600")}>
            {a.avgPerc.toFixed(1)}%
          </p>
          <p className={cn("font-bold text-[11px] tabular-nums", a.diffPercPoints > 0 ? "text-destructive" : a.diffPercPoints < 0 ? "text-emerald-600" : "text-muted-foreground")}>
            {heeftEerdere ? (a.diffPercPoints === 0 ? '±' : a.diffPercPoints > 0 ? '+' : '-') + Math.abs(a.diffPercPoints).toFixed(1) + '%punt' : '—'}
          </p>
          <p className="text-[9px] uppercase text-muted-foreground self-center">Verkoop</p>
          <p className="font-bold text-[11px] tabular-nums">
            {heeftEerdere ? (
              <>
                {formatCompactEuro(a.priorSalesEuro)}
                <span className="font-normal text-muted-foreground"> ({priorSalesQty.toLocaleString('nl-NL', { maximumFractionDigits: 0 })} {qtyUnit})</span>
              </>
            ) : '—'}
          </p>
          <p className="font-bold text-[11px] tabular-nums">
            {formatCompactEuro(a.avgOmzetEuro * range)}
            <span className="font-normal text-muted-foreground"> ({salesQty.toLocaleString('nl-NL', { maximumFractionDigits: 0 })} {qtyUnit})</span>
          </p>
          <p className={cn("font-bold text-[11px] tabular-nums", salesDiff < 0 ? "text-destructive" : salesDiff > 0 ? "text-emerald-600" : "text-muted-foreground")}>
            {heeftEerdere ? (
              <>
                {salesDiff === 0 ? '±' : salesDiff > 0 ? '+' : '-'}{formatCompactEuro(Math.abs(salesDiff))}
                <span className={cn("font-normal", salesQtyDiff < 0 ? "text-destructive" : salesQtyDiff > 0 ? "text-emerald-600" : "text-muted-foreground")}> ({salesQtyDiff === 0 ? '±' : salesQtyDiff > 0 ? '+' : '-'}{Math.abs(salesQtyDiff).toFixed(0)} {qtyUnit})</span>
              </>
            ) : '—'}
          </p>
        </div>
        {!heeftEerdere && (
          <p className="text-[9px] text-muted-foreground mt-1 leading-snug">Geen eerdere periode in beeld</p>
        )}
        <div className="h-24 mt-1">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.2} />
              <XAxis dataKey="idx" type="number" domain={[-0.5, chartData.length - 0.5]} ticks={chartData.length > 10 ? chartData.filter((_, i) => i % 2 === 0).map(d => d.idx) : chartData.map(d => d.idx)} fontSize={8} tickFormatter={v => (chartData[Math.round(v)] ? `W${chartData[Math.round(v)].week}` : '')} axisLine={false} tickLine={false} />
              <YAxis yAxisId="euro" fontSize={8} axisLine={false} tickLine={false} width={28} />
              <YAxis yAxisId="pct" orientation="right" fontSize={8} axisLine={false} tickLine={false} width={24} tickFormatter={v => `${v.toFixed(0)}%`} />
              <Tooltip
                contentStyle={{ fontSize: '9px', borderRadius: '8px', padding: '4px 8px' }}
                labelFormatter={(v: any) => chartData[Math.round(Number(v))] ? `Week ${chartData[Math.round(Number(v))].week}` : ''}
                formatter={(v: number, name: string) => {
                  if (name.startsWith('perc')) return [`${v.toFixed(2)}%`, 'Derving %'];
                  if (name === 'euro') return [formatEuro(v), 'Derving'];
                  return [formatEuro(v), 'Omzet'];
                }}
              />
              {splitIdx > 0 && (
                <ReferenceLine yAxisId="euro" x={splitIdx - 0.5} stroke="#000" strokeWidth={2} />
              )}
              <Bar yAxisId="euro" dataKey="euro" fill="hsl(var(--destructive))" radius={[2, 2, 0, 0]} barSize={10}>
                {chartData.map((d, i) => (
                  <Cell key={`bar-${i}`} fill="hsl(var(--destructive))" fillOpacity={d.isRecent ? 0.3 : 0.12} />
                ))}
              </Bar>
              <Line yAxisId="euro" type="linear" dataKey="salesPrior" stroke="hsl(var(--primary))" strokeOpacity={0.35} strokeWidth={2} dot={false} connectNulls={false} isAnimationActive={false} />
              <Line yAxisId="euro" type="linear" dataKey="salesRecent" stroke="hsl(var(--primary))" strokeWidth={2} dot={false} connectNulls={false} isAnimationActive={false} />
              <Line yAxisId="pct" type="linear" dataKey="percPrior" stroke="#f97316" strokeOpacity={0.35} strokeWidth={1.5} strokeDasharray="4 3" dot={false} connectNulls={false} isAnimationActive={false} />
              <Line yAxisId="pct" type="linear" dataKey="percRecent" stroke="#f97316" strokeWidth={1.5} strokeDasharray="4 3" dot={false} connectNulls={false} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[9px] font-bold text-muted-foreground mt-1">
          <div className="flex items-center gap-1"><div className="w-3 h-0.5 bg-primary" /> Omzet (€)</div>
          <div className="flex items-center gap-1"><div className="w-2.5 h-2.5 bg-destructive/30 rounded-sm" /> Derving (€)</div>
          <div className="flex items-center gap-1"><div className="w-3 h-0.5 bg-orange-500" /> Derving %</div>
          <div className="flex items-center gap-1"><div className="w-0.5 h-3 bg-black" /> eerdere | laatste {range} wk</div>
        </div>
      </div>
    );
  };

  const DiffBadge = ({ curr, prev, isPerc = false, invert = false }: { curr: number, prev: number, isPerc?: boolean, invert?: boolean }) => {
    if (prev === 0) return <Badge variant="outline" className="text-[10px]">Nieuw</Badge>;
    const diff = curr - prev;
    const pct = (diff / prev) * 100;
    const isBetter = invert ? diff > 0 : diff < 0;
    const Icon = diff > 0 ? ArrowUpRight : diff < 0 ? ArrowDownRight : Minus;
    
    return (
      <div className={cn(
        "flex items-center gap-0.5 font-bold text-[10px]",
        diff === 0 ? "text-muted-foreground" : isBetter ? "text-emerald-600" : "text-destructive"
      )}>
        <Icon className="h-3 w-3" />
        {Math.abs(pct).toFixed(0)}%
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-background">
      {isLoading && <LoadingScreen message="Lange-termijn trends worden berekend..." />}
      <Header />

      <main className="max-w-[1400px] mx-auto p-3 md:p-4 space-y-4 md:space-y-6">
        {/* Header & Controls */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl md:text-2xl font-bold flex items-center gap-2">
              <History className="h-5 w-5 md:h-6 md:w-6 text-primary" />
              Derving Trend Analyse
            </h1>
            <p className="text-muted-foreground text-xs">Structurele analyse over de afgelopen {range} weken.</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex bg-muted p-1 rounded-lg">
              {[2, 4, 8, 12, 16, 24, 32].map((r) => (
                <Button 
                  key={r}
                  variant={range === r ? "default" : "ghost"}
                  size="sm"
                  className="h-8 text-xs px-3"
                  onClick={() => { setRange(r as Range); setSelectedArticleNr(null); }}
                >
                  {r}
                </Button>
              ))}
            </div>
            <ArticleFilterBar 
              bestelgroep={bgFilter} 
              tag={tagFilter} 
              onChange={c => {
                if (c.bestelgroep !== undefined) setBgFilter(c.bestelgroep);
                if (c.tag !== undefined) setTagFilter(c.tag);
              }} 
            />
            <Button
              variant={showInstellingen ? "default" : "outline"}
              size="sm"
              className="h-8 text-xs px-3 gap-1.5"
              onClick={() => setShowInstellingen(v => !v)}
            >
              <SlidersHorizontal className="h-4 w-4" />
              Instellingen
            </Button>
          </div>
        </div>

        {/* Advies-instellingen */}
        {showInstellingen && (
          <Card>
            <CardContent className="p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-bold">Advies-instellingen</p>
                  <p className="text-[11px] text-muted-foreground">Bepalen welke artikelen op de advieskaartjes verschijnen. Wijzigingen zijn direct zichtbaar.</p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 text-xs"
                  onClick={() => { setTrendDrempel(0.5); setUrgentDrempel(5); setVerbeterDrempel(2); setMaxKaartjes(5); }}
                >
                  Standaardwaarden
                </Button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="font-medium">Trenddrempel</span>
                    <span className="text-muted-foreground tabular-nums">€{trendDrempel.toFixed(2)}/wk</span>
                  </div>
                  <input
                    type="range" min={0} max={5} step={0.25} value={trendDrempel}
                    onChange={e => setTrendDrempel(Number(e.target.value))}
                    className="w-full accent-primary"
                  />
                  <p className="text-[9px] text-muted-foreground mt-0.5 leading-snug">
                    Derving moet per week meer dan dit bedrag stijgen (of dalen) t.o.v. de vorige periode om als trend te gelden.
                  </p>
                </div>
                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="font-medium">Directe aandacht</span>
                    <span className="text-muted-foreground tabular-nums">€{urgentDrempel.toFixed(0)}/wk</span>
                  </div>
                  <input
                    type="range" min={1} max={25} step={1} value={urgentDrempel}
                    onChange={e => setUrgentDrempel(Number(e.target.value))}
                    className="w-full accent-primary"
                  />
                  <p className="text-[9px] text-muted-foreground mt-0.5 leading-snug">
                    Minimale derving per week voor "Directe Aandacht Nodig" (bij {range} wk: €{(urgentDrempel * range).toFixed(0)} of meer totaal).
                  </p>
                </div>
                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="font-medium">Verbetering</span>
                    <span className="text-muted-foreground tabular-nums">€{verbeterDrempel.toFixed(1)}/wk</span>
                  </div>
                  <input
                    type="range" min={0.5} max={10} step={0.5} value={verbeterDrempel}
                    onChange={e => setVerbeterDrempel(Number(e.target.value))}
                    className="w-full accent-primary"
                  />
                  <p className="text-[9px] text-muted-foreground mt-0.5 leading-snug">
                    Minimale derving per week voor "Goed Bezig" (bij {range} wk: €{(verbeterDrempel * range).toFixed(0)} of meer totaal).
                  </p>
                </div>
                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="font-medium">Aantal artikelen</span>
                    <span className="text-muted-foreground tabular-nums">{maxKaartjes}</span>
                  </div>
                  <input
                    type="range" min={1} max={10} step={1} value={maxKaartjes}
                    onChange={e => setMaxKaartjes(Number(e.target.value))}
                    className="w-full accent-primary"
                  />
                  <p className="text-[9px] text-muted-foreground mt-0.5 leading-snug">
                    Maximaal aantal kaartjes per lijst.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Derving Overzicht */}
        {analyzedData?.overview && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-bold flex items-center gap-2">
                <LayoutDashboard className="h-4 w-4 text-primary" />
                Derving overzicht van: {overzichtSelectie || 'alle artikelen'}
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div className="p-4 rounded-lg bg-muted/50">
                  <p className="text-[10px] font-bold uppercase text-muted-foreground">Derving per week</p>
                  <p className="text-3xl md:text-4xl font-black tabular-nums">{formatCompactEuro(analyzedData.overview.avgPerWeek)}</p>
                  <p className="text-[9px] text-muted-foreground">gemiddelde over {range} weken</p>
                </div>
                <div className={cn("p-4 rounded-lg", dervingPerc <= 2 ? "bg-emerald-50" : dervingPerc > 5 ? "bg-destructive/5" : "bg-orange-50")}>
                  <p className="text-[10px] font-bold uppercase text-muted-foreground">Derving % van omzet</p>
                  <p className={cn("text-3xl md:text-4xl font-black tabular-nums", dervingPerc <= 2 ? "text-emerald-600" : dervingPerc > 5 ? "text-destructive" : "text-orange-600")}>
                    {dervingPerc.toFixed(2)}%
                  </p>
                  <p className="text-[9px] text-muted-foreground">doel: maximaal 2%</p>
                </div>
              </div>
              <div className={cn("grid gap-2", range > 12 ? "grid-cols-4 md:grid-cols-6 lg:grid-cols-8" : "grid-cols-4")}>
                {analyzedData.overview.weeks.map(w => (
                  <div key={'ovw-' + w.week} className="p-2.5 rounded-lg bg-muted/50">
                    <div className="flex items-center justify-between gap-1">
                      <p className="text-[10px] font-bold uppercase text-muted-foreground">W{w.week}</p>
                      {w.avgTemp !== null && w.tempBg && (
                        <span
                          className="px-1.5 py-0.5 rounded-full text-[9px] font-bold tabular-nums"
                          style={{ backgroundColor: w.tempBg, color: w.tempFg ?? undefined }}
                        >
                          {w.avgTemp.toFixed(1).replace('.', ',')}°C
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] md:text-sm font-black tabular-nums whitespace-nowrap mt-0.5">
                      €{w.derving.toFixed(0)}
                      <span className={cn("ml-1 font-bold tabular-nums", w.perc > 2 ? "text-destructive" : "text-emerald-600")}>
                        {w.omzet > 0 ? w.perc.toFixed(2) + '%' : '–'}
                      </span>
                    </p>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <p className="text-[10px] font-bold uppercase text-muted-foreground mb-1">Derving € per week</p>
                  <div className="h-24">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analyzedData.overview.weeks} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.7} />
                        <XAxis dataKey="week" fontSize={8} tickLine={false} axisLine={true} tickFormatter={(w: number) => 'W' + w} />
                        <YAxis fontSize={8} tickLine={false} axisLine={true} width={34} tickFormatter={(v: number) => '€' + Math.round(v)} />
                        <Tooltip contentStyle={{ fontSize: '11px', borderRadius: '8px' }} formatter={(v: any) => '€' + Math.round(Number(v)).toLocaleString('nl-NL')} labelFormatter={(w: any) => 'Week ' + w} />
                        <Bar dataKey="derving" name="Derving" fill="#374151" radius={[2, 2, 0, 0]} isAnimationActive={false} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase text-muted-foreground mb-1">Derving % per week</p>
                  <div className="h-24">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analyzedData.overview.weeks} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.7} />
                        <XAxis dataKey="week" fontSize={8} tickLine={false} axisLine={true} tickFormatter={(w: number) => 'W' + w} />
                        <YAxis fontSize={8} tickLine={false} axisLine={true} width={34} tickFormatter={(v: number) => Number(v).toFixed(1) + '%'} />
                        <Tooltip contentStyle={{ fontSize: '11px', borderRadius: '8px' }} formatter={(v: any) => Number(v).toFixed(2) + '%'} labelFormatter={(w: any) => 'Week ' + w} />
                        <ReferenceLine y={2} stroke="#94a3b8" strokeDasharray="3 3" label={{ position: 'right', value: 'Norm (2%)', fontSize: 8, fill: '#64748b' }} />
                        <Bar dataKey="perc" name="Derving %" fill="#374151" radius={[2, 2, 0, 0]} isAnimationActive={false} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Summary Stats */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 md:gap-4">
          <Card className="bg-destructive/5 border-destructive/20">
            <CardContent className="p-3 flex items-start gap-3">
              <div className="p-2 bg-destructive/10 rounded-full shrink-0"><TrendingUp className="h-5 w-5 text-destructive" /></div>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-bold text-muted-foreground uppercase">Stijgende Trend</p>
                <p className="text-lg md:text-2xl font-black text-destructive">{trendUpArtikelen.length} artikelen</p>
                <p className="text-[10px] text-muted-foreground">
                  samen {formatCompactEuro(trendUpDerving)} derving · {trendUpShare.toFixed(0)}% van het totaal
                </p>
                <div className="h-1.5 rounded-full bg-muted overflow-hidden mt-1.5">
                  <div className="h-full bg-destructive rounded-full" style={{ width: Math.min(100, Math.max(0, trendUpShare)) + '%' }} />
                </div>
                {trendUpToename > 0.5 && (
                  <p className="text-[10px] font-bold text-destructive mt-1.5">
                    +{formatCompactEuro(trendUpToename)} t.o.v. vorige {range} wk
                  </p>
                )}
                {trendTopStijger && (
                  <p className="text-[9px] text-muted-foreground mt-1 truncate">
                    Snelste stijger: <span className="font-bold text-destructive">{trendTopStijger.omschrijving}</span> ({trendTopStijger.slope > 0 ? '+' : ''}{formatCompactEuro(Math.abs(trendTopStijger.slope))}/wk)
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
          <Card className="bg-emerald-50 border-emerald-200">
            <CardContent className="p-3 flex items-start gap-3">
              <div className="p-2 bg-emerald-100 rounded-full shrink-0"><TrendingDown className="h-5 w-5 text-emerald-600" /></div>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-bold text-muted-foreground uppercase">Dalende Trend</p>
                <p className="text-lg md:text-2xl font-black text-emerald-600">{trendDownArtikelen.length} artikelen</p>
                <p className="text-[10px] text-muted-foreground">
                  samen {formatCompactEuro(trendDownDerving)} derving · {trendDownShare.toFixed(0)}% van het totaal
                </p>
                <div className="h-1.5 rounded-full bg-muted overflow-hidden mt-1.5">
                  <div className="h-full bg-emerald-500 rounded-full" style={{ width: Math.min(100, Math.max(0, trendDownShare)) + '%' }} />
                </div>
                {trendDownBesparing > 0.5 && (
                  <p className="text-[10px] font-bold text-emerald-600 mt-1.5">
                    -{formatCompactEuro(trendDownBesparing)} t.o.v. vorige {range} wk
                  </p>
                )}
                {trendTopDaler && (
                  <p className="text-[9px] text-muted-foreground mt-1 truncate">
                    Beste verbeteraar: <span className="font-bold text-emerald-600">{trendTopDaler.omschrijving}</span> (-{formatCompactEuro(Math.abs(trendTopDaler.slope))}/wk)
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
          {analyzedData?.insight && (
            <Card className="bg-primary/5 border-primary/20 md:col-span-2">
              <CardContent className="p-3 flex items-start gap-3">
                <div className="p-2 bg-primary/10 rounded-full shrink-0"><Info className="h-5 w-5 text-primary" /></div>
                <div className="min-w-0 flex-1 grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-3">
                  <div className="space-y-3">
                    <div>
                      <p className="text-[10px] font-bold text-muted-foreground uppercase flex items-center gap-1"><Package className="h-3 w-3" /> 1 · Verkochte artikelen</p>
                      <p className="text-lg md:text-2xl font-black">
                        {analyzedData.insight.metVerkoop}
                        <span className="text-sm font-bold text-muted-foreground"> verschillende artikelen verkocht</span>
                      </p>
                      <p className="text-[10px] font-bold text-emerald-600">
                        {analyzedData.insight.zonderDerving} artikelen ({analyzedData.insight.zonderDervingPerc.toFixed(0)}%) verkopen zonder derving
                      </p>
                      <div className="h-1.5 rounded-full bg-muted overflow-hidden mt-1.5">
                        <div className="h-full bg-emerald-500 rounded-full" style={{ width: Math.min(100, Math.max(0, analyzedData.insight.zonderDervingPerc)) + '%' }} />
                      </div>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold text-muted-foreground uppercase flex items-center gap-1"><Trash2 className="h-3 w-3" /> 2 · Artikelen met derving</p>
                      <p className="text-lg md:text-2xl font-black">
                        {analyzedData.insight.metDerving}
                        <span className="text-sm font-bold text-muted-foreground"> artikelen ({analyzedData.insight.metDervingPerc.toFixed(0)}%) hadden derving</span>
                      </p>
                      <p className="text-[10px] text-muted-foreground">
                        Samen {formatCompactEuro(analyzedData.totalWaste)} derving · gemiddeld {formatCompactEuro(analyzedData.totalWaste / Math.max(1, analyzedData.insight.metDerving))} per derving-artikel
                      </p>
                      <div className="h-1.5 rounded-full bg-muted overflow-hidden mt-1.5">
                        <div className="h-full bg-destructive rounded-full" style={{ width: Math.min(100, Math.max(0, analyzedData.insight.metDervingPerc)) + '%' }} />
                      </div>
                    </div>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold text-muted-foreground uppercase flex items-center gap-1"><AlertTriangle className="h-3 w-3" /> 3 · Concentratie van derving (80/20)</p>
                    <p className="text-lg md:text-2xl font-black">
                      {analyzedData.insight.pareto80Aantal}
                      <span className="text-sm font-bold text-muted-foreground"> artikelen veroorzaken 80% van de derving</span>
                    </p>
                    <p className="text-[10px] text-muted-foreground">
                      De overige {analyzedData.insight.buitenPareto} derving-artikelen ({analyzedData.insight.buitenParetoPerc.toFixed(1)}%) zorgen samen voor de laatste 20%
                    </p>
                    <p className="text-[10px] text-muted-foreground">
                      {analyzedData.insight.pareto80Perc.toFixed(0)}% van de derving-artikelen · Top 10-artikelen: {analyzedData.insight.top10Perc.toFixed(0)}% van de derving
                    </p>
                    <div className="h-1.5 rounded-full bg-muted overflow-hidden mt-1.5 flex">
                      <div className="h-full bg-destructive" style={{ width: Math.min(100, Math.max(0, analyzedData.insight.pareto80Share)) + '%' }} />
                      <div className="h-full bg-amber-500" style={{ width: Math.min(100, Math.max(0, analyzedData.insight.buitenParetoPerc)) + '%' }} />
                    </div>
                    <p className="text-[9px] text-muted-foreground mt-1">Balk: aandeel van deze groepen in het volledige assortiment</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
          {analyzedData?.insight && analyzedData.abc && (
            <Card className="bg-primary/5 border-primary/20 md:col-span-2">
              <CardContent className="p-3">
                <p className="text-[10px] font-bold text-muted-foreground uppercase flex items-center gap-1 mb-2"><Filter className="h-3 w-3" /> Van alle artikelen naar de derving-top</p>
                <DervingSankey insight={analyzedData.insight} abc={analyzedData.abc} />
              </CardContent>
            </Card>
          )}
          {analyzedData?.insight && (
            <Card className="md:col-span-2">
              <CardContent className="p-3 space-y-1.5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <p className="text-[10px] font-bold text-muted-foreground uppercase">Verdeling van alle artikelen</p>
                  <p className="text-[9px] text-muted-foreground">{analyzedData.insight.metVerkoop} artikelen = 100%</p>
                </div>
                <div className="relative pt-4">
                  {analyzedData.insight.pareto80Share > 0 && analyzedData.insight.pareto80Share < 9 && (
                    <span className="absolute top-0 left-0 text-[9px] font-bold text-destructive whitespace-nowrap">
                      {analyzedData.insight.pareto80Share.toFixed(1)}%
                    </span>
                  )}
                  {analyzedData.insight.buitenParetoPerc > 0 && analyzedData.insight.buitenParetoPerc < 9 && (
                    <span className="absolute top-0 text-[9px] font-bold text-amber-600 whitespace-nowrap" style={{ left: analyzedData.insight.pareto80Share + '%' }}>
                      {analyzedData.insight.buitenParetoPerc.toFixed(1)}%
                    </span>
                  )}
                  {analyzedData.insight.zonderDervingPerc > 0 && analyzedData.insight.zonderDervingPerc < 9 && (
                    <span className="absolute top-0 text-[9px] font-bold text-emerald-600 whitespace-nowrap" style={{ left: (analyzedData.insight.pareto80Share + analyzedData.insight.buitenParetoPerc) + '%' }}>
                      {analyzedData.insight.zonderDervingPerc.toFixed(1)}%
                    </span>
                  )}
                  <div className="h-5 w-full flex rounded-full overflow-hidden bg-muted">
                    <div className="h-full bg-destructive flex items-center justify-center" style={{ width: Math.min(100, Math.max(0, analyzedData.insight.pareto80Share)) + '%' }}>
                      {analyzedData.insight.pareto80Share >= 9 && (
                        <span className="text-[9px] font-bold text-white whitespace-nowrap [text-shadow:0_1px_2px_rgba(0,0,0,0.45)]">
                          {analyzedData.insight.pareto80Share.toFixed(1)}%
                        </span>
                      )}
                    </div>
                    <div className="h-full bg-amber-500 flex items-center justify-center" style={{ width: Math.min(100, Math.max(0, analyzedData.insight.buitenParetoPerc)) + '%' }}>
                      {analyzedData.insight.buitenParetoPerc >= 9 && (
                        <span className="text-[9px] font-bold text-white whitespace-nowrap [text-shadow:0_1px_2px_rgba(0,0,0,0.45)]">
                          {analyzedData.insight.buitenParetoPerc.toFixed(1)}%
                        </span>
                      )}
                    </div>
                    <div className="h-full bg-emerald-500 flex items-center justify-center" style={{ width: Math.min(100, Math.max(0, analyzedData.insight.zonderDervingPerc)) + '%' }}>
                      {analyzedData.insight.zonderDervingPerc >= 9 && (
                        <span className="text-[9px] font-bold text-white whitespace-nowrap [text-shadow:0_1px_2px_rgba(0,0,0,0.45)]">
                          {analyzedData.insight.zonderDervingPerc.toFixed(1)}%
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-[9px] text-muted-foreground leading-snug">
                  <span className="flex items-start gap-1 min-w-0">
                    <span className="w-2 h-2 mt-0.5 rounded-sm bg-destructive inline-block shrink-0" />
                    <span className="min-w-0">{analyzedData.insight.pareto80Aantal} artikelen ({analyzedData.insight.pareto80Share.toFixed(1)}%) veroorzaken 80% van de derving</span>
                  </span>
                  <span className="flex items-start gap-1 min-w-0">
                    <span className="w-2 h-2 mt-0.5 rounded-sm bg-amber-500 inline-block shrink-0" />
                    <span className="min-w-0">{analyzedData.insight.buitenPareto} artikelen ({analyzedData.insight.buitenParetoPerc.toFixed(1)}%) derving, buiten de 80%-groep</span>
                  </span>
                  <span className="flex items-start gap-1 min-w-0">
                    <span className="w-2 h-2 mt-0.5 rounded-sm bg-emerald-500 inline-block shrink-0" />
                    <span className="min-w-0">{analyzedData.insight.zonderDerving} artikelen ({analyzedData.insight.zonderDervingPerc.toFixed(1)}%) zonder derving</span>
                  </span>
                </div>
              </CardContent>
            </Card>
          )}
          {analyzedData?.insight && analyzedData.paretoChart && analyzedData.paretoChart.length > 0 && (
            <Card className="md:col-span-2">
              <CardContent className="p-3 space-y-1.5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <p className="text-[10px] font-bold text-muted-foreground uppercase">Derving per artikel (Pareto)</p>
                  <p className="text-[9px] text-muted-foreground">
                    Top {analyzedData.paretoChart.length} derving-artikelen · staaf = derving € · lijn = cumulatief % van de derving
                  </p>
                </div>
                <div className="h-44">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={analyzedData.paretoChart} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.2} />
                      <XAxis dataKey="nr" fontSize={8} tickLine={false} axisLine={false} interval={analyzedData.paretoChart.length > 16 ? 1 : 0} tickFormatter={(v: number) => '#' + v} />
                      <YAxis yAxisId="euro" fontSize={8} axisLine={false} tickLine={false} width={30} tickFormatter={(v: number) => '€' + Math.round(Number(v))} />
                      <YAxis yAxisId="pct" orientation="right" domain={[0, 100]} fontSize={8} axisLine={false} tickLine={false} width={26} tickFormatter={(v: number) => Number(v).toFixed(0) + '%'} />
                      <Tooltip
                        cursor={{ fill: 'rgba(0,0,0,0.04)' }}
                        contentStyle={{ fontSize: '9px', borderRadius: '8px', padding: '4px 8px' }}
                        formatter={(v: number, name: string, item: any) => {
                          const p = item?.payload;
                          if (name === 'cum') return [Number(v).toFixed(1) + '%', 'Cumulatief aandeel'];
                          return ['€' + Number(v).toFixed(2), p ? '#' + p.nr + ' ' + p.naam : 'Derving'];
                        }}
                      />
                      <ReferenceLine yAxisId="pct" y={80} stroke="#94a3b8" strokeDasharray="3 3" />
                      <ReferenceLine yAxisId="pct" x={analyzedData.insight.pareto80Aantal} stroke="#94a3b8" strokeDasharray="3 3" />
                      <Bar yAxisId="euro" dataKey="euro" radius={[2, 2, 0, 0]} className="cursor-pointer" onClick={(data: any) => setSelectedArticleNr(data?.artikelNr ?? data?.payload?.artikelNr)}>
                        {analyzedData.paretoChart.map((p, i) => (
                          <Cell key={'pareto-cell-' + i} fill="hsl(var(--destructive))" fillOpacity={i < analyzedData.insight.pareto80Aantal ? 0.8 : 0.25} />
                        ))}
                      </Bar>
                      <Line yAxisId="pct" type="monotone" dataKey="cum" stroke="hsl(var(--primary))" strokeWidth={2} dot={false} isAnimationActive={false} />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
                <p className="text-[9px] text-muted-foreground leading-snug">
                  Donkerrode staven: de {analyzedData.insight.pareto80Aantal} artikelen die samen 80% van de derving veroorzaken — de streeplijn markeert het 80%-punt. Klik op een staaf voor de artikelanalyse.
                </p>
              </CardContent>
            </Card>
          )}
          {analyzedData?.abc && analyzedData.abc.totaal > 0 && (
            <Card className="md:col-span-2">
              <CardContent className="p-3 space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <p className="text-[10px] font-bold text-muted-foreground uppercase">Omzet–Derving matrix (Hoog / Gemiddeld / Laag)</p>
                  <p className="text-[9px] text-muted-foreground">
                    {analyzedData.abc.totaalArtikelen} artikelen · {analyzedData.abc.zonderDerving} zonder derving · cumulatief op derving én omzet
                  </p>
                </div>

                <div className="space-y-1">
                  <p className="text-[9px] font-bold text-muted-foreground uppercase">Derving hoog / gemiddeld / laag (cumulatief percentage)</p>
                  {analyzedData.abc.rijen.map(r => (
                    <div key={'abc-rij-' + r.cat} className="flex flex-wrap items-baseline gap-x-2 text-[9px]">
                      <span className="px-1.5 py-0.5 rounded font-bold shrink-0" style={chipStyle('derving', r.cat)}>
                        {catNaam(r.cat)} · {r.bereik}
                      </span>
                      <span className="text-muted-foreground leading-snug min-w-0">{r.kenmerk}</span>
                      <span className="ml-auto font-bold tabular-nums whitespace-nowrap shrink-0">{r.aantal} art ({r.artPerc.toFixed(0)}%)</span>
                      <span className="font-bold tabular-nums whitespace-nowrap shrink-0">{r.dervingPerc.toFixed(0)}% van derving</span>
                    </div>
                  ))}
                  {analyzedData.abc.zonderDerving > 0 && (
                    <div className="flex flex-wrap items-baseline gap-x-2 text-[9px]">
                      <span className="px-1.5 py-0.5 rounded font-bold shrink-0" style={{ backgroundColor: '#10b981', color: '#ffffff' }}>
                        Geen derving · €0
                      </span>
                      <span className="text-muted-foreground leading-snug min-w-0">Verkochte artikelen zonder één euro derving: de gunstigste groep van de matrix.</span>
                      <span className="ml-auto font-bold tabular-nums whitespace-nowrap shrink-0">{analyzedData.abc.zonderDerving} art ({((analyzedData.abc.zonderDerving / Math.max(1, analyzedData.abc.totaalArtikelen)) * 100).toFixed(0)}%)</span>
                      <span className="font-bold tabular-nums whitespace-nowrap shrink-0">0% van derving</span>
                    </div>
                  )}
                </div>

                <div>
                  <p className="text-[9px] font-bold text-muted-foreground uppercase mb-1">Matrix: Omzet × Derving (aantal artikelen per cel — klik op een vlak)</p>
                  <div className="grid grid-cols-[2.5rem_repeat(3,1fr)] gap-1 text-center">
                    <div className="col-span-4 grid grid-cols-[2.5rem_repeat(3,1fr)] gap-1">
                      <div />
                      {['A', 'B', 'C'].map(oc => (
                        <div key={'abc-oc-' + oc} className="flex justify-center">
                          <CatMini soort="omzet" cat={oc} />
                        </div>
                      ))}
                    </div>
                    {['A', 'B', 'C'].map(dc => (
                      <div key={'abc-dc-' + dc} className="col-span-4 grid grid-cols-[2.5rem_repeat(3,1fr)] gap-1">
                        <div className="flex justify-end items-center pr-1"><CatMini soort="derving" cat={dc} /></div>
                        {['A', 'B', 'C'].map(oc => {
                          const cel = abcCel(oc, dc);
                          const hoekAA = oc === 'A' && dc === 'A';
                          const hoekAC = oc === 'A' && dc === 'C';
                          const hoekCA = oc === 'C' && dc === 'A';
                          const hoekCC = oc === 'C' && dc === 'C';
                          const geselecteerd = abcCelKeuze === oc + '-' + dc;
                          const celStijl = matrixStijl[oc + '-' + dc];
                          const CelIcoon = celStijl?.icoon;
                          return (
                            <button
                              key={'abc-cel-' + oc}
                              type="button"
                              onClick={() => setAbcCelKeuze(v => (v === oc + '-' + dc ? null : oc + '-' + dc))}
                              className={cn(
                                'rounded p-1.5 leading-tight text-left w-full cursor-pointer transition-all',
                                geselecteerd ? 'ring-2 ring-primary' : 'hover:ring-1 hover:ring-muted-foreground/50'
                              )}
                              style={celStijl ? { backgroundColor: celStijl.bg, color: celStijl.fg } : undefined}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <p className="font-bold tabular-nums text-[11px]">{cel.aantal}</p>
                                {CelIcoon && <CelIcoon className="h-3 w-3 shrink-0" />}
                              </div>
                              {cel.aantal > 0 && <p className="text-[8px] opacity-80">{formatCompactEuro(cel.derving)} derving</p>}
                              {cel.zonder > 0 && <p className="text-[8px] opacity-80">{cel.zonder} zonder derving</p>}
                              {hoekAA && <p className="text-[8px] font-bold">Risicotoppers</p>}
                              {hoekCA && <p className="text-[8px] font-bold">Schrapkandidaten</p>}
                              {hoekAC && <p className="text-[8px] font-bold">Hardlopers</p>}
                              {hoekCC && <p className="text-[8px] font-bold">Slapers</p>}
                            </button>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>

                {abcCelKeuze && (() => {
                  const selKeuze: string = abcCelKeuze;
                  const [selOc, selDc] = selKeuze.split('-');
                  const selCel = abcCel(selOc, selDc);
                  const abc = analyzedData?.abc;
                  const hoekNamen: Record<string, string> = { 'A-A': 'Risicotoppers', 'C-A': 'Schrapkandidaten', 'A-C': 'Hardlopers', 'C-C': 'Slapers' };
                  const hoekNaam = hoekNamen[selKeuze];
                  const celShare = analyzedData && analyzedData.totalWaste > 0 ? (selCel.derving / analyzedData.totalWaste) * 100 : 0;
                  return (
                    <div className="p-2 rounded-lg border border-primary/40 bg-primary/5 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {hoekNaam && <span className="text-[10px] font-bold text-primary">{hoekNaam}</span>}
                        <CatChip soort="omzet" cat={selOc} />
                        <CatChip soort="derving" cat={selDc} />
                        <span className="text-[10px] font-bold text-primary">{selCel.aantal} {selCel.aantal === 1 ? 'artikel' : 'artikelen'}</span>
                        <button type="button" className="ml-auto text-[9px] font-bold text-muted-foreground hover:text-foreground cursor-pointer" onClick={() => setAbcCelKeuze(null)}>Sluiten</button>
                      </div>
                      <p className="text-[9px] text-muted-foreground">
                        {formatCompactEuro(selCel.derving)} derving ({celShare.toFixed(0)}% van de totale derving) · {formatCompactEuro(selCel.omzet)} omzet in dit vlak
                      </p>
                      {abc && (
                        <p className="text-[8px] text-muted-foreground leading-snug">
                          Categoriegrenzen — Omzet: Hoog = top {abc.omzet80} van {abc.omzetTotaal} verkochte artikelen (cumulatief t/m 80%), Gemiddeld = t/m plek {abc.omzet95} (95%), Laag = de rest. Derving: Hoog = top {abc.derving80} van {abc.dervingTotaal} derving-artikelen (80%), Gemiddeld = t/m plek {abc.derving95} (95%), Laag = de rest, inclusief artikelen zonder derving.
                        </p>
                      )}
                      {abcCelArtikelen.length === 0 ? (
                        <p className="text-[9px] font-bold text-muted-foreground">Geen artikelen in dit vlak.</p>
                      ) : (
                        <div className="space-y-1">
                          {abcCelArtikelen.slice(0, 10).map((a: any) => (
                            <div
                              key={'abc-art-' + a.artikelNr}
                              className="bg-background rounded border border-muted/60 p-1.5 cursor-pointer hover:border-primary/50 transition-colors"
                              onClick={() => setSelectedArticleNr(a.artikelNr)}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-x-2">
                                <p className="text-[10px] font-bold min-w-0">
                                  {a.omschrijving}
                                  <span className="ml-1 font-normal text-[8px] text-muted-foreground">{a.artikelNr} · {a.inhoud}</span>
                                </p>
                                <span className={'inline-flex items-center gap-1 text-[10px] font-bold tabular-nums whitespace-nowrap ' + (a.zonderDerving ? 'text-emerald-600' : 'text-destructive')}>
                                  {a.zonderDerving
                                    ? <><CheckCircle2 className="h-3 w-3 shrink-0" /> Geen derving</>
                                    : <><AlertTriangle className="h-3 w-3 shrink-0" /> {formatCompactEuro(a.derving)} derving</>}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1">
                                <CatChip soort="omzet" cat={a.omzetCat} />
                                <span className="text-[8px] text-muted-foreground tabular-nums">
                                  {a.omzetPlek > 0
                                    ? '#' + a.omzetPlek + ' van ' + (abc ? abc.omzetTotaal : '-') + ' · cum. ' + a.omzetCumPerc.toFixed(0) + '% · ' + formatCompactEuro(a.omzet) + ' omzet'
                                    : 'geen omzet geregistreerd in deze periode'}
                                </span>
                                <CatChip soort="derving" cat={a.dervingCat} />
                                <span className="text-[8px] text-muted-foreground tabular-nums">
                                  {a.zonderDerving ? 'geen derving geregistreerd in deze periode' : '#' + a.dervingPlek + ' van ' + (abc ? abc.dervingTotaal : '-') + ' · cum. ' + a.dervingCumPerc.toFixed(0) + '% · derving ' + a.perc.toFixed(1) + '% van de omzet'}
                                </span>
                              </div>
                            </div>
                          ))}
                          {abcCelArtikelen.length > 10 && (
                            <p className="text-[8px] text-muted-foreground">Nog {abcCelArtikelen.length - 10} artikelen in dit vlak (aflopend op derving).</p>
                          )}
                          <p className="text-[8px] text-muted-foreground">Klik op een artikel voor de volledige trendanalyse.</p>
                        </div>
                      )}
                    </div>
                  );
                })()}

                <div className="grid grid-cols-2 gap-2">
                  <div className="p-3 rounded-lg space-y-1.5" style={{ backgroundColor: matrixStijl['A-A'].bg, color: matrixStijl['A-A'].fg }}>
                    <p className="text-sm font-bold flex items-center gap-1.5"><AlertTriangle className="h-4 w-4 shrink-0" /> Risicotoppers</p>
                    <p className="text-xs font-bold tabular-nums">{abcCel('A', 'A').aantal} artikelen</p>
                    <div className="flex flex-wrap items-center gap-1">
                      <CatChip soort="omzet" cat="A" />
                      <CatChip soort="derving" cat="A" />
                    </div>
                    <p className="text-sm font-bold tabular-nums">{formatCompactEuro(abcCel('A', 'A').omzet)} omzet · {formatCompactEuro(abcCel('A', 'A').derving)} derving</p>
                    <p className="text-xs leading-snug"><span className="font-bold">Analyse:</span> je belangrijkste hardlopers, maar ze lekken veel marge.</p>
                    <p className="text-xs leading-snug"><span className="font-bold">Actie:</span> niet saneren! Focus op procesoptimalisatie: voorraadfrequenties aanpassen, datumbeheer (FIFO) controleren, verpakking/presentatie aanpassen of diefstalbeveiliging aanscherpen.</p>
                  </div>
                  <div className="p-3 rounded-lg space-y-1.5" style={{ backgroundColor: matrixStijl['C-A'].bg, color: matrixStijl['C-A'].fg }}>
                    <p className="text-sm font-bold flex items-center gap-1.5"><SearchX className="h-4 w-4 shrink-0" /> Schrapkandidaten</p>
                    <p className="text-xs font-bold tabular-nums">{abcCel('C', 'A').aantal} artikelen</p>
                    <div className="flex flex-wrap items-center gap-1">
                      <CatChip soort="omzet" cat="C" />
                      <CatChip soort="derving" cat="A" />
                    </div>
                    <p className="text-sm font-bold tabular-nums">{formatCompactEuro(abcCel('C', 'A').omzet)} omzet · {formatCompactEuro(abcCel('C', 'A').derving)} derving</p>
                    <p className="text-xs leading-snug"><span className="font-bold">Analyse:</span> deze artikelen kosten je direct geld: nauwelijks omzet, maar veel uitval en derving.</p>
                    <p className="text-xs leading-snug"><span className="font-bold">Actie:</span> direct saneren uit je assortiment, tenzij het een verplicht service-artikel betreft.</p>
                  </div>
                  <div className="p-3 rounded-lg space-y-1.5" style={{ backgroundColor: matrixStijl['A-C'].bg, color: matrixStijl['A-C'].fg }}>
                    <p className="text-sm font-bold flex items-center gap-1.5"><Rocket className="h-4 w-4 shrink-0" /> Hardlopers</p>
                    <p className="text-xs font-bold tabular-nums">{abcCel('A', 'C').aantal} artikelen</p>
                    <div className="flex flex-wrap items-center gap-1">
                      <CatChip soort="omzet" cat="A" />
                      <CatChip soort="derving" cat="C" />
                    </div>
                    <p className="text-sm font-bold tabular-nums">{formatCompactEuro(abcCel('A', 'C').omzet)} omzet · {formatCompactEuro(abcCel('A', 'C').derving)} derving</p>
                    <p className="text-xs leading-snug"><span className="font-bold">Analyse:</span> je winstmachines — hoge omzet zonder rompslomp of uitval.</p>
                    <p className="text-xs leading-snug"><span className="font-bold">Actie:</span> zorg voor 100% beschikbaarheid en voorkom dat ze ooit uitverkocht raken.</p>
                  </div>
                  <div className="p-3 rounded-lg space-y-1.5" style={{ backgroundColor: matrixStijl['C-C'].bg, color: matrixStijl['C-C'].fg }}>
                    <p className="text-sm font-bold flex items-center gap-1.5"><Moon className="h-4 w-4 shrink-0" /> Slapers</p>
                    <p className="text-xs font-bold tabular-nums">{abcCel('C', 'C').aantal} artikelen</p>
                    <div className="flex flex-wrap items-center gap-1">
                      <CatChip soort="omzet" cat="C" />
                      <CatChip soort="derving" cat="C" />
                    </div>
                    <p className="text-sm font-bold tabular-nums">{formatCompactEuro(abcCel('C', 'C').omzet)} omzet · {formatCompactEuro(abcCel('C', 'C').derving)} derving</p>
                    <p className="text-xs leading-snug"><span className="font-bold">Analyse:</span> binden kapitaal en schapruimte zonder veel op te leveren, maar veroorzaken geen directe schade.</p>
                    <p className="text-xs leading-snug"><span className="font-bold">Actie:</span> evalueren bij assortimentswissels; schapruimte verkleinen ten gunste van je hardlopers.</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        
        {/* Advice & Top Chart: blijft altijd zichtbaar, ook met een geselecteerd artikel */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card className="lg:col-span-1 border-l-4 border-l-primary">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <Info className="h-4 w-4 text-primary" />
                  Derving Advies & Actie
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {urgentArticles.length > 0 ? (
                  <div className="space-y-3">
                    <p className="text-[11px] font-bold uppercase text-destructive flex items-center gap-1">
                      <AlertTriangle className="h-3 w-3" /> Directe Aandacht Nodig
                    </p>
                    <p className="text-[9px] text-muted-foreground">
                      Stijgend (meer dan €{trendDrempel.toFixed(2)}/wk) én derving €{(urgentDrempel * range).toFixed(0)} of meer over {range} wk
                    </p>
                    {urgentArticles.map(a => (
                      <div 
                        key={a.artikelNr} 
                        className="bg-destructive/5 p-2 rounded border border-destructive/10 text-xs cursor-pointer hover:bg-destructive/10 transition-colors"
                        onClick={() => setSelectedArticleNr(a.artikelNr)}
                      >
                        <div className="flex flex-wrap items-baseline justify-between gap-x-2 font-bold mb-1">
                          <span className="min-w-0">
                            {a.omschrijving}
                            <span className="ml-1.5 font-normal text-[9px] text-muted-foreground" style={{ fontFamily: "'DM Sans', sans-serif" }}>
                              {a.artikelNr} · {a.inhoud}
                            </span>
                          </span>
                          <span className="text-destructive whitespace-nowrap">+€{a.slope.toFixed(0)}/wk</span>
                        </div>
                        <AdviceStats a={a} />
                        <p className="text-[9px] text-muted-foreground mt-1.5 leading-snug">
                          {a.priorEuro > 0 ? `Vs vorige ${range} wk: ${a.diffPct > 0 ? '+' : ''}${a.diffPct.toFixed(0)}% · klik voor volledige analyse` : 'Nieuw in beeld · klik voor volledige analyse'}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center py-8 text-center">
                    <CheckCircle2 className="h-8 w-8 text-emerald-500 mb-2" />
                    <p className="text-xs font-medium">Geen kritieke stijgende trends gevonden.</p>
                  </div>
                )}
                
                {improvingArticles.length > 0 && (
                  <div className="pt-2 space-y-3 border-t">
                    <p className="text-[11px] font-bold uppercase text-emerald-600">Goed Bezig (Verbetering)</p>
                    <p className="text-[9px] text-muted-foreground">
                      Dalend (meer dan €{trendDrempel.toFixed(2)}/wk) én derving €{(verbeterDrempel * range).toFixed(0)} of meer over {range} wk
                    </p>
                    {improvingArticles.map(a => (
                      <div key={a.artikelNr} className="bg-emerald-50 p-2 rounded border border-emerald-100 text-xs cursor-pointer hover:bg-emerald-100/60 transition-colors" onClick={() => setSelectedArticleNr(a.artikelNr)}>
                        <div className="flex flex-wrap items-baseline justify-between gap-x-2 font-bold mb-1">
                          <span className="min-w-0">
                            {a.omschrijving}
                            <span className="ml-1.5 font-normal text-[9px] text-muted-foreground" style={{ fontFamily: "'DM Sans', sans-serif" }}>
                              {a.artikelNr} · {a.inhoud}
                            </span>
                          </span>
                          <span className="text-emerald-600 whitespace-nowrap">-€{Math.abs(a.slope).toFixed(0)}/wk</span>
                        </div>
                        <AdviceStats a={a} />
                        <p className="text-[9px] text-muted-foreground mt-1.5 leading-snug">
                          Derving daalt structureel · klik voor meer detail
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-bold">Top 10 Derving Posten (Totaal € over {range} wk)</CardTitle>
                <CardDescription className="text-[11px]">
                  Elke balk is per week opgebouwd — zo zie je of de derving uit één piekweek komt of verdeeld is over meerdere weken.
                </CardDescription>
              </CardHeader>
              <CardContent className="h-80 pt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={topOffendersWeekly} layout="vertical" margin={{ left: 8, right: 16 }}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} vertical={true} />
                    <XAxis type="number" fontSize={10} axisLine={{ stroke: 'hsl(var(--muted-foreground))', strokeOpacity: 0.4, strokeWidth: 1 }} tickLine={false} tickFormatter={(v) => `€${v}`} />
                    <YAxis 
                      dataKey="omschrijving" 
                      type="category" 
                      fontSize={9} 
                      width={80} 
                      axisLine={false} 
                      tickLine={false} 
                    />
                    <Tooltip 
                      cursor={{fill: 'rgba(0,0,0,0.05)'}}
                      contentStyle={{ fontSize: '11px', borderRadius: '8px' }}
                      formatter={(v: number, name: string, item: any) => {
                        const idx = Number(String(name).replace('w', ''));
                        const week = item?.payload?.weeks?.[idx];
                        return [`€${v.toFixed(2)}`, week ? `Derving week ${week}` : `Derving ${name}`];
                      }}
                    />
                    {Array.from({ length: range }, (_, i) => (
                      <Bar
                        key={`week-seg-${i}`}
                        dataKey={`w${i}`}
                        stackId="derving-per-week"
                        barSize={20}
                        radius={i === range - 1 ? [0, 4, 4, 0] : undefined}
                        className="cursor-pointer"
                        onClick={(data: any) => setSelectedArticleNr(data?.artikelNr ?? data?.payload?.artikelNr)}
                      >
                        {topOffendersWeekly.map((entry, index) => (
                          <Cell
                            key={`cell-${i}-${index}`}
                            fill={entry.trend === 'up' ? 'hsl(var(--destructive))' : 'hsl(var(--primary))'}
                            fillOpacity={0.3 + 0.7 * ((i + 1) / range)}
                            stroke="hsl(var(--background))"
                            strokeWidth={0.5}
                          />
                        ))}
                        <LabelList dataKey={`w${i}`} content={renderWeekValueLabel} />
                      </Bar>
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
        </div>

        {/* Selected Article Detail: zelfde opbouw als de advieskaartjes hierboven */}
        {selectedArticle && comparisonStats && (
          <div
            className={selectedArticle.trend === 'down'
              ? 'bg-emerald-50 p-2 rounded border border-emerald-100 text-xs'
              : 'bg-destructive/5 p-2 rounded border border-destructive/10 text-xs'}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-x-2 font-bold mb-1">
              <span className="min-w-0">
                {selectedArticle.omschrijving}
                <span className="ml-1.5 font-normal text-[9px] text-muted-foreground" style={{ fontFamily: "'DM Sans', sans-serif" }}>
                  {selectedArticle.artikelNr} · {selectedArticle.inhoud}
                </span>
              </span>
              <span className={cn(selectedArticle.trend === 'down' ? 'text-emerald-600' : 'text-destructive', 'whitespace-nowrap')}>
                {selectedArticle.trend === 'down'
                  ? '-€' + Math.abs(selectedArticle.slope).toFixed(0) + '/wk'
                  : (selectedArticle.slope > 0 ? '+' : '') + '€' + selectedArticle.slope.toFixed(0) + '/wk'}
              </span>
            </div>
            <AdviceStats a={selectedArticle} />
          </div>
        )}

        {/* Detailed Table */}
        <Card>
          <CardHeader className="py-3 px-4 border-b">
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              <ArrowUpRight className="h-4 w-4" />
              Vergelijking: laatste {range} wk vs vorige {range} wk
            </CardTitle>
            <CardDescription className="text-[11px]">
              Stijgers en dalers op basis van derving in euro's en percentage. Klik op een kolom om te sorteren. Het gekleurde vlakje per artikel toont de plek in de Omzet × Derving-matrix. Groen met vinkje = geen derving in deze periode.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0 border-b">
            <div className="overflow-x-auto max-h-[500px]">
              <table className="w-full text-[10px] md:text-[11px] border-collapse">
                <thead className="sticky top-0 bg-muted/80 backdrop-blur z-10">
                  <tr className="border-b">
                    <th className="px-2 py-1.5 md:px-3 md:py-2 text-center font-bold w-16">Art.nr</th>
                    <th className="px-2 py-1.5 md:px-3 md:py-2 text-left font-bold">Artikel</th>
                    <th className="px-2 py-1.5 md:px-3 md:py-2 text-right font-bold cursor-pointer select-none" onClick={() => toggleCompareSort('priorEuro')}>
                      Vorige €<SortIndicator f="priorEuro" />
                    </th>
                    <th className="px-2 py-1.5 md:px-3 md:py-2 text-right font-bold cursor-pointer select-none" onClick={() => toggleCompareSort('currentEuro')}>
                      Huidig €<SortIndicator f="currentEuro" />
                    </th>
                    <th className="px-2 py-1.5 md:px-3 md:py-2 text-right font-bold cursor-pointer select-none" onClick={() => toggleCompareSort('diffEuro')}>
                      Verschil €<SortIndicator f="diffEuro" />
                    </th>
                    <th className="hidden sm:table-cell px-2 py-1.5 md:px-3 md:py-2 text-right font-bold cursor-pointer select-none" onClick={() => toggleCompareSort('diffPct')}>
                      Verschil %<SortIndicator f="diffPct" />
                    </th>
                    <th className="hidden md:table-cell px-2 py-1.5 md:px-3 md:py-2 text-right font-bold">Derv % vorig → nu</th>
                  </tr>
                </thead>
                <tbody>
                  {comparisonRows.map(a => {
                    const up = a.diffEuro > 0.01;
                    const down = a.diffEuro < -0.01;
                    const abcPos = abcArtikelMap.get(a.artikelNr);
                    return (
                      <tr
                        key={`cmp-${a.artikelNr}`}
                        className={cn(
                          "border-b hover:bg-muted/20 cursor-pointer",
                          selectedArticleNr === a.artikelNr && "bg-primary/5 ring-1 ring-primary/20"
                        )}
                        onClick={() => setSelectedArticleNr(a.artikelNr === selectedArticleNr ? null : a.artikelNr)}
                      >
                        <td className="px-2 py-1.5 md:px-3 text-center text-muted-foreground">
                          <div>{a.artikelNr}</div>
                          <div className="flex justify-center mt-0.5">
                            {abcPos && <MatrixCelBadge oc={abcPos.omzetCat} dc={abcPos.dervingCat} zonder={!!abcPos.zonderDerving} />}
                          </div>
                        </td>
                        <td className="px-3 py-1.5">
                          <div className="font-bold truncate">{a.omschrijving}</div>
                          <div className="text-[9px] text-muted-foreground">{a.inhoud}</div>
                        </td>
                        <td className="px-2 py-1.5 md:px-3 text-right tabular-nums">€{a.priorEuro.toFixed(2)}</td>
                        <td className="px-2 py-1.5 md:px-3 text-right tabular-nums font-medium">€{a.totalEuro.toFixed(2)}</td>
                        <td className={cn(
                          "px-2 py-1.5 md:px-3 text-right tabular-nums font-bold",
                          up && "text-destructive",
                          down && "text-emerald-600"
                        )}>
                          {up ? '+' : ''}€{a.diffEuro.toFixed(2)}
                        </td>
                        <td className={cn(
                          "hidden sm:table-cell px-2 py-1.5 md:px-3 text-right tabular-nums font-bold",
                          up && "text-destructive",
                          down && "text-emerald-600"
                        )}>
                          {a.priorEuro === 0 && a.totalEuro > 0 ? 'Nieuw' : `${a.diffPct > 0 ? '+' : ''}${a.diffPct.toFixed(0)}%`}
                        </td>
                        <td className="hidden md:table-cell px-2 py-1.5 md:px-3 text-right tabular-nums text-[10px] text-muted-foreground">
                          {a.priorPerc.toFixed(1)}% → <span className={cn(
                            "font-bold",
                            a.diffPercPoints > 0 ? "text-destructive" : a.diffPercPoints < 0 ? "text-emerald-600" : ""
                          )}>{a.avgPerc.toFixed(1)}%</span>
                        </td>
                      </tr>
                    );
                  })}
                  {comparisonRows.length === 0 && (
                    <tr><td colSpan={7} className="text-center py-6 text-muted-foreground text-xs">Geen artikelen om te vergelijken.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
          <CardHeader className="py-3 px-4 border-b">
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              <LayoutDashboard className="h-4 w-4" />
              Gedetailleerde Trend Lijst
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-[10px] md:text-[11px] border-collapse">
                <thead>
                  <tr className="bg-muted/50 border-b">
                    <th className="px-2 py-1.5 md:px-4 md:py-2 text-center font-bold w-16">Art.nr</th>
                    <th className="px-2 py-1.5 md:px-4 md:py-2 text-left font-bold">Artikelomschrijving</th>
                    <th className="px-2 py-1.5 md:px-4 md:py-2 text-center font-bold">Trend</th>
                    <th className="px-2 py-1.5 md:px-4 md:py-2 text-right font-bold w-28">Derving ({range} wk)</th>
                    <th className="px-2 py-1.5 md:px-4 md:py-2 text-right font-bold">Derving %</th>
                    <th className="hidden md:table-cell px-2 py-1.5 md:px-4 md:py-2 text-center font-bold w-40">Verloop (€)</th>
                  </tr>
                </thead>
                <tbody>
                  {analyzedData?.articles.map((a: any) => {
                    const abcPos = abcArtikelMap.get(a.artikelNr);
                    return (
                    <tr 
                      key={a.artikelNr} 
                      className={cn(
                        "border-b hover:bg-muted/20 transition-colors cursor-pointer",
                        selectedArticleNr === a.artikelNr && "bg-primary/5 ring-1 ring-primary/20"
                      )}
                      onClick={() => setSelectedArticleNr(a.artikelNr === selectedArticleNr ? null : a.artikelNr)}
                    >
                      <td className="px-2 py-1.5 md:px-4 md:py-2 text-center text-muted-foreground">
                        <div>{a.artikelNr}</div>
                        <div className="flex justify-center mt-0.5">
                          {abcPos && <MatrixCelBadge oc={abcPos.omzetCat} dc={abcPos.dervingCat} zonder={!!abcPos.zonderDerving} />}
                        </div>
                      </td>
                      <td className="px-2 py-1.5 md:px-4 md:py-2">
                        <div className="font-bold">{a.omschrijving}</div>
                        <div className="text-[9px] text-muted-foreground">{a.inhoud}</div>
                      </td>
                      <td className="px-2 py-1.5 md:px-4 md:py-2 text-center">
                        {a.trend === 'up' && <Badge variant="destructive" className="h-5 text-[9px] gap-1 px-1.5"><TrendingUp className="h-3 w-3" /> Stijgend</Badge>}
                        {a.trend === 'down' && <Badge variant="secondary" className="h-5 text-[9px] gap-1 px-1.5 bg-emerald-100 text-emerald-700 hover:bg-emerald-100"><TrendingDown className="h-3 w-3" /> Dalend</Badge>}
                        {a.trend === 'stable' && <Badge variant="outline" className="h-5 text-[9px] gap-1 px-1.5 text-muted-foreground"><ArrowRight className="h-3 w-3" /> Stabiel</Badge>}
                      </td>
                      <td className="px-2 py-1.5 md:px-4 md:py-2 text-right tabular-nums">
                        <div className="font-bold text-sm">€{a.totalEuro.toFixed(2)}</div>
                        <div className="text-[9px] text-muted-foreground">{Math.round(a.totalStuks)} stuks</div>
                      </td>
                      <td className="px-2 py-1.5 md:px-4 md:py-2 text-right tabular-nums font-medium">
                        <span className={cn(a.avgPerc > 5 ? "text-destructive" : (a.avgPerc > 2 ? "text-orange-600" : "text-emerald-600"))}>
                          {a.avgPerc.toFixed(1)}%
                        </span>
                      </td>
                      <td className="hidden md:table-cell px-2 py-1.5 md:px-4 md:py-2">
                        <div className="h-10 w-full">
                          <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={a.history.slice(a.history.length - range)}>
                              <Area 
                                type="monotone" 
                                dataKey="euro" 
                                stroke={a.trend === 'up' ? 'hsl(var(--destructive))' : (a.trend === 'down' ? '#10b981' : '#94a3b8')} 
                                fill={a.trend === 'up' ? 'hsl(var(--destructive)/0.1)' : (a.trend === 'down' ? '#10b98120' : '#94a3b810')} 
                                strokeWidth={1.5}
                                isAnimationActive={false}
                              />
                            </AreaChart>
                          </ResponsiveContainer>
                        </div>
                      </td>
                    </tr>
                  );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        {/* Bewegingsgrafiek: omzet x derving, traject per periode van 4 weken */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              <LineChartIcon className="h-4 w-4" />
              Omzet × Derving beweging (per 4 weken)
            </CardTitle>
            <CardDescription className="text-[11px]">
              Elke stip is de huidige periode van ongeveer {range} weken; de positie is de rangorde binnen die periode (zoals in de matrix). Klik op een artikel om ook de 3 voorgaande periodes als traject te zien; de pijltjes wijzen van oud naar nieuw. De stipkleur is het matrixvlak van die periode. Beweeg over een stip voor details, klik om het artikel te openen.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <DervingBewegingGrafiek artikelen={analyzedData?.articles || []} range={range} onSelect={setSelectedArticleNr} selectedNr={selectedArticleNr} />
          </CardContent>
        </Card>
      </main>
    </div>
  );
}