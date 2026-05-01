import * as pdfjsLib from 'pdfjs-dist';
import { DERV_DAYS, DervDay, DervingArticleRow, WeekDervingData } from './derving-types';
import { getISOWeek } from './kpi-types';

pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.4.168/pdf.worker.min.mjs`;

interface PItem { s: string; x: number; y: number; w: number; }

const COLS: Record<string, number> = {
  ma: 289, di: 316, wo: 343, do: 370, vr: 398, za: 425, zo: 452,
  dervStuks: 486, afgep: 510, afgepVerk: 535, omzetStuks: 560, dervPct: 585, totDerv: 622,
};
const COL_KEYS = Object.keys(COLS);

function nearestCol(x: number): string {
  let best = COL_KEYS[0], bd = Infinity;
  for (const k of COL_KEYS) {
    const d = Math.abs(x - COLS[k]);
    if (d < bd) { bd = d; best = k; }
  }
  return best;
}

function pNum(s: string): number {
  if (!s) return 0;
  s = s.replace('%', '').trim();
  return parseFloat(s.replace(/\./g, '').replace(',', '.')) || 0;
}

async function extractItems(file: File): Promise<PItem[][]> {
  const buf = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
  const pages: PItem[][] = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const tc = await page.getTextContent();
    const items: PItem[] = (tc.items as any[])
      .filter(i => i.str && i.str.trim())
      .map(i => ({ s: i.str.trim(), x: i.transform[4], y: i.transform[5], w: i.width || 0 }));
    pages.push(items);
  }
  return pages;
}

function parseDateRange(pages: PItem[][]): { dateRange: string; year: number; week: number } {
  for (const items of pages) {
    for (const it of items) {
      const m = it.s.match(/Van datum:\s*(\d{2}-\d{2}-(\d{4}))\s*Tot\s*(\d{2}-\d{2}-\d{4})/);
      if (m) {
        const [d, mo, y] = m[1].split('-').map(Number);
        return { dateRange: `${m[1]} Tot ${m[3]}`, year: parseInt(m[2]), week: getISOWeek(new Date(y, mo - 1, d)) };
      }
    }
    // Try concatenated tokens
    const joined = items.map(i => i.s).join(' ');
    const m = joined.match(/Van datum:\s*(\d{2}-\d{2}-(\d{4}))\s*Tot\s*(\d{2}-\d{2}-\d{4})/);
    if (m) {
      const [d, mo, y] = m[1].split('-').map(Number);
      return { dateRange: `${m[1]} Tot ${m[3]}`, year: parseInt(m[2]), week: getISOWeek(new Date(y, mo - 1, d)) };
    }
  }
  return { dateRange: '', year: new Date().getFullYear(), week: 1 };
}

function groupLines(items: PItem[]): { y: number; row: PItem[] }[] {
  const yMap = new Map<number, PItem[]>();
  for (const it of items) {
    const ry = Math.round(it.y);
    let key: number | null = null;
    for (const k of yMap.keys()) if (Math.abs(k - ry) < 3) { key = k; break; }
    if (key === null) yMap.set(ry, [it]);
    else yMap.get(key)!.push(it);
  }
  return [...yMap.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([y, row]) => ({ y, row: row.sort((a, b) => a.x - b.x) }));
}

export async function parseDervingPdf(file: File): Promise<WeekDervingData> {
  const pages = await extractItems(file);
  const { dateRange, year, week } = parseDateRange(pages);
  const articles: DervingArticleRow[] = [];

  for (const pageItems of pages) {
    const lines = groupLines(pageItems);
    let cur: { mainY: number; items: PItem[] } | null = null;

    const flush = () => {
      if (!cur) return;
      const article = parseBlock(cur.items, cur.mainY);
      if (article) articles.push(article);
      cur = null;
    };

    for (const { y, row } of lines) {
      const hasArt = row.some(i => i.x > 80 && i.x < 110 && /^\d{5,10}$/.test(i.s));
      const hasClass = row.some(i => Math.abs(i.x - 48) < 5 && /^[A-Z]+$/.test(i.s));
      if (hasArt && hasClass) {
        flush();
        cur = { mainY: y, items: [...row] };
      } else if (cur) {
        const text = row.map(i => i.s).join(' ');
        if (/^(Classificatie|Artikel|Afdrukdatum|Boon|Marijke|NL\s|Van datum|Kenmerk|Groepeer|Dervings)/i.test(text)) continue;
        if (/^\d+\/\d+$/.test(text)) continue;
        cur.items.push(...row);
      }
    }
    flush();
  }

  let totaalDervingEuro = 0, totaalOmzetStuks = 0, totaalDervingStuks = 0;
  for (const a of articles) {
    totaalDervingEuro += a.totaalDervingExclBtw;
    totaalOmzetStuks += a.omzetStuks;
    totaalDervingStuks += a.dervingStuks;
  }

  return {
    year, week, dateRange, articles,
    totaalDervingEuro: Math.round(totaalDervingEuro * 100) / 100,
    totaalOmzetStuks,
    totaalDervingStuks,
  };
}

function parseBlock(items: PItem[], mainY: number): DervingArticleRow | null {
  const main = items.filter(i => Math.abs(i.y - mainY) < 4);
  const cont = items.filter(i => Math.abs(i.y - mainY) >= 4);
  const classificatie = main.find(i => Math.abs(i.x - 48) < 5)?.s || '';
  const artikelNr = main.find(i => i.x > 80 && i.x < 110 && /^\d{5,10}$/.test(i.s))?.s || '';
  if (!artikelNr) return null;

  const merkMain = main.filter(i => i.x >= 115 && i.x < 145).sort((a, b) => a.x - b.x).map(i => i.s).join(' ');
  const merkCont = cont.filter(i => i.x >= 115 && i.x < 145).sort((a, b) => b.y - a.y || a.x - b.x).map(i => i.s).join(' ');
  const merk = (merkMain + ' ' + merkCont).trim();

  const descMain = main.filter(i => i.x >= 145 && i.x < 210).sort((a, b) => a.x - b.x).map(i => i.s).join(' ');
  const descCont = cont.filter(i => i.x >= 145 && i.x < 210).sort((a, b) => b.y - a.y || a.x - b.x).map(i => i.s).join(' ');
  const omschrijving = (descMain + ' ' + descCont).trim();

  const inkoopprijs = pNum(main.filter(i => i.x >= 210 && i.x < 240).sort((a, b) => a.x - b.x).map(i => i.s).join(''));
  const verkoopprijs = pNum(main.filter(i => i.x >= 240 && i.x < 270).sort((a, b) => a.x - b.x).map(i => i.s).join(''));

  const nums = main.filter(i => i.x >= 270 && /^[\d,.\-%]+$/.test(i.s));
  const cols: Record<string, string> = {};
  for (const it of nums) {
    const c = nearestCol(it.x);
    cols[c] = (cols[c] || '') + it.s;
  }

  const dagen: Record<DervDay, number> = {
    maandag: pNum(cols.ma || ''), dinsdag: pNum(cols.di || ''), woensdag: pNum(cols.wo || ''),
    donderdag: pNum(cols.do || ''), vrijdag: pNum(cols.vr || ''), zaterdag: pNum(cols.za || ''),
  };
  const totaalDervingExclBtw = pNum(cols.totDerv || '');
  const dervingStuks = pNum(cols.dervStuks || '');
  const omzetStuks = pNum(cols.omzetStuks || '');
  const dervingPercentage = pNum(cols.dervPct || '');

  if (totaalDervingExclBtw === 0 && dervingStuks === 0) return null;

  return {
    classificatie, artikelNr, merk, omschrijving,
    inkoopprijs, verkoopprijs, dagen,
    dervingStuks, omzetStuks, dervingPercentage, totaalDervingExclBtw,
  };
}