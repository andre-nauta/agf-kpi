import * as pdfjsLib from 'pdfjs-dist';
import { SALE_DAYS, SaleDay, ArticleRow, ArticleDaySales, WeekArticleData } from './article-types';
import { getISOWeek } from './kpi-types';

// Set worker
pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.4.168/pdf.worker.min.mjs`;

interface PosTextItem {
  str: string;
  x: number;
  y: number;
  width: number;
}

/**
 * Extract positioned text items from all pages of the PDF.
 */
async function extractPositionedItems(file: File): Promise<PosTextItem[][]> {
  const buffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
  const allPages: PosTextItem[][] = [];

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const items: PosTextItem[] = content.items
      .filter((item: any) => item.str !== undefined && item.str.trim() !== '')
      .map((item: any) => ({
        str: item.str.trim(),
        x: item.transform[4],
        y: item.transform[5],
        width: item.width || 0,
      }));
    allPages.push(items);
  }
  return allPages;
}

/**
 * Group text items into lines by Y-coordinate proximity, sorted top-to-bottom.
 */
function groupIntoLines(items: PosTextItem[], yTolerance = 3): PosTextItem[][] {
  const yGroups = new Map<number, PosTextItem[]>();
  for (const item of items) {
    const y = Math.round(item.y);
    let foundY: number | null = null;
    for (const ey of yGroups.keys()) {
      if (Math.abs(y - ey) < yTolerance) { foundY = ey; break; }
    }
    if (foundY !== null) yGroups.get(foundY)!.push(item);
    else yGroups.set(y, [item]);
  }
  // Sort Y descending (PDF y=0 is bottom)
  const sortedYs = [...yGroups.keys()].sort((a, b) => b - a);
  return sortedYs.map(y => yGroups.get(y)!.sort((a, b) => a.x - b.x));
}

/**
 * Build a text line from positioned items, inserting tab when gap > threshold.
 */
function lineToString(items: PosTextItem[], tabGap = 8): string {
  let line = '';
  let lastEnd = 0;
  for (const item of items) {
    const gap = item.x - lastEnd;
    if (gap > tabGap && line.length > 0) line += '\t';
    else if (gap > 2 && line.length > 0) line += ' ';
    line += item.str;
    lastEnd = item.x + item.width;
  }
  return line;
}

function parseDateRange(pages: PosTextItem[][]): { dateRange: string; year: number; week: number } {
  for (const items of pages) {
    for (const item of items) {
      const match = item.str.match(/Van datum:\s*(\d{2}-\d{2}-(\d{4}))\s*Tot\s*(\d{2}-\d{2}-\d{4})/);
      if (match) {
        const dateRange = `${match[1]} Tot ${match[3]}`;
        const parts = match[1].split('-');
        const startDate = new Date(parseInt(parts[2]), parseInt(parts[1]) - 1, parseInt(parts[0]));
        const week = getISOWeek(startDate);
        
        // Calculate correct ISO year based on the Thursday of this week
        const d = new Date(startDate);
        const dayNum = d.getDay() || 7;
        d.setDate(d.getDate() + 4 - dayNum);
        const year = d.getFullYear();
        
        return { dateRange, year, week };
      }
    }
  }
  return { dateRange: '', year: new Date().getFullYear(), week: 1 };
}

function parseNum(s: string): number {
  if (!s || s === '-' || s === 'x') return 0;
  return parseFloat(s.replace(/\./g, '').replace(',', '.')) || 0;
}

const NUM_COL_CENTERS = [
  290, 311, 328, 349,
  375, 392, 413,
  439, 457, 478,
  504, 521, 541,
  568, 585, 607,
  632, 650, 670,
  699, 714, 738,
  761, 778, 799,
];

function nearestNumColumn(x: number): number {
  let minDist = Infinity;
  let minIdx = 0;
  for (let i = 0; i < NUM_COL_CENTERS.length; i++) {
    const dist = Math.abs(x - NUM_COL_CENTERS[i]);
    if (dist < minDist) { minDist = dist; minIdx = i; }
  }
  return minIdx;
}

function parseArticleBlock(items: PosTextItem[]): ArticleRow | null {
  const classItem = items.find(i => /^\d{2}\.\d{3}\.\d{4}$/.test(i.str));
  if (!classItem) return null;

  const artItem = items.find(i => /^\d{5,10}$/.test(i.str) && i.x < 75);
  if (!artItem) return null;
  const mainY = artItem.y;

  const merkTokens = items
    .filter(i => i.x >= 75 && i.x < 125 && Math.abs(i.y - mainY) < 4)
    .sort((a, b) => a.x - b.x)
    .map(i => i.str);
  const merk = merkTokens.join(' ') || '';

  const descTokens = items
    .filter(i => i.x >= 125 && i.x < 200 && Math.abs(i.y - mainY) < 4)
    .sort((a, b) => a.x - b.x)
    .map(i => i.str);

  const contTextTokens = items
    .filter(i => {
      if (Math.abs(i.y - mainY) < 4) return false;
      if (i.x >= classItem.x) return false;
      if (/^[\d,.]+$/.test(i.str)) return false;
      return true;
    })
    .sort((a, b) => {
      if (Math.abs(a.y - b.y) > 3) return b.y - a.y;
      return a.x - b.x;
    })
    .map(i => i.str);

  const omschrijving = [...descTokens, ...contTextTokens].join(' ') || merk;

  const inhoudTokens = items
    .filter(i => i.x >= 200 && i.x < 218 && Math.abs(i.y - mainY) < 4)
    .sort((a, b) => a.x - b.x)
    .map(i => i.str);
  const eenheidTokens = items
    .filter(i => i.x >= 218 && i.x < 237 && Math.abs(i.y - mainY) < 4)
    .map(i => i.str);
  const inhoud = inhoudTokens.length && eenheidTokens.length
    ? `${inhoudTokens.join('')} ${eenheidTokens.join('')}`
    : '';

  const numItems = items.filter(i =>
    i.x > classItem.x + (classItem.width || 30) &&
    /^[\d,.\-]+$/.test(i.str.trim()) &&
    i.str.trim().length > 0
  );

  const columns: string[][] = Array.from({ length: 25 }, () => []);
  for (const item of numItems) {
    const col = nearestNumColumn(item.x);
    columns[col].push(item.str);
  }

  const nums = columns.map(col => parseNum(col.join('')));
  if (nums.every(n => n === 0)) return null;

  const prijs = nums[0];
  const dayNums = nums.slice(1);

  while (dayNums.length < 24) dayNums.push(0);

  let hasWeight = false;
  for (let d = 0; d < 7; d++) {
    if (dayNums[d * 3 + 1] > 0) { hasWeight = true; break; }
  }
  const isWeighed = hasWeight && /gr|kg/i.test(inhoud);

  const dagen: Record<SaleDay, ArticleDaySales> = {} as any;
  for (let d = 0; d < SALE_DAYS.length; d++) {
    const idx = d * 3;
    const aantal = isWeighed ? dayNums[idx + 1] : dayNums[idx];
    const omzet = dayNums[idx + 2];
    dagen[SALE_DAYS[d]] = {
      aantal: Math.round(aantal * 10) / 10,
      omzet: Math.round(omzet * 100) / 100,
    };
  }

  const totIdx = 21;
  const totaalAantal = isWeighed
    ? Math.round(dayNums[totIdx + 1] * 10) / 10
    : dayNums[totIdx];
  const totaalOmzet = Math.round(dayNums[totIdx + 2] * 100) / 100;

  return {
    artikelNr: artItem.str,
    merk,
    omschrijving,
    inhoud,
    isWeighed,
    prijs,
    dagen,
    totaalAantal,
    totaalOmzet,
  };
}

export async function parseArticlePdf(file: File): Promise<WeekArticleData> {
  const pages = await extractPositionedItems(file);
  const { dateRange, year, week } = parseDateRange(pages);

  const articles: ArticleRow[] = [];
  for (const pageItems of pages) {
    const lines = groupIntoLines(pageItems);
    let currentItems: PosTextItem[] | null = null;
    for (const lineItems of lines) {
      const text = lineToString(lineItems);
      const isArticleStart = /^\d{5,10}\s/.test(text);
      if (isArticleStart) {
        if (currentItems) {
          const article = parseArticleBlock(currentItems);
          if (article) articles.push(article);
        }
        currentItems = [...lineItems];
      } else if (currentItems) {
        if (/^(Maandag|Artikel nr|Afgedrukt|Classificatie|Van datum|Rapport|Boon|Marijke|NL\s)/i.test(text)) continue;
        currentItems.push(...lineItems);
      }
    }
    if (currentItems) {
      const article = parseArticleBlock(currentItems);
      if (article) articles.push(article);
    }
  }
  return { year, week, dateRange, articles };
}