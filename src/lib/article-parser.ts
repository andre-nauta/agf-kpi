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
      .filter((item: any) => item.str !== undefined)
      .map((item: any) => ({
        str: item.str,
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
        const year = parseInt(match[2]);
        const parts = match[1].split('-');
        const startDate = new Date(parseInt(parts[2]), parseInt(parts[1]) - 1, parseInt(parts[0]));
        const week = getISOWeek(startDate);
        return { dateRange, year, week };
      }
    }
  }
  // Also check constructed lines
  for (const pageItems of pages) {
    const lines = groupIntoLines(pageItems);
    for (const lineItems of lines) {
      const text = lineToString(lineItems);
      const match = text.match(/Van datum:\s*(\d{2}-\d{2}-(\d{4}))\s*Tot\s*(\d{2}-\d{2}-\d{4})/);
      if (match) {
        const dateRange = `${match[1]} Tot ${match[3]}`;
        const year = parseInt(match[2]);
        const parts = match[1].split('-');
        const startDate = new Date(parseInt(parts[2]), parseInt(parts[1]) - 1, parseInt(parts[0]));
        const week = getISOWeek(startDate);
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

/**
 * Parse a single article line. The line (after article header) contains:
 * artikelNr merk omschrijving... inhoud eenheid classificatie prijs [7×(# gewicht omzet)] totaal(# gewicht omzet)
 */
function parseArticleLine(line: string): ArticleRow | null {
  // Split on whitespace but keep structure: first split by tab, then by spaces
  // Use a regex approach to extract known patterns

  // Match classificatie pattern XX.XXX.XXXX to anchor the line
  const classMatch = line.match(/(\d{2}\.\d{3}\.\d{4})/);
  if (!classMatch) return null;

  const classIdx = line.indexOf(classMatch[1]);
  const beforeClass = line.substring(0, classIdx).trim();
  const afterClass = line.substring(classIdx + classMatch[1].length).trim();

  // Parse beforeClass: artikelNr merk omschrijving inhoud eenheid
  // artikelNr is first token (5-10 digits)
  const artMatch = beforeClass.match(/^(\d{5,10})\s+/);
  if (!artMatch) return null;

  const artikelNr = artMatch[1];
  let rest = beforeClass.substring(artMatch[0].length).trim();

  // Find inhoud + eenheid at end: pattern like "100 gr", "1 St", "1,000 gr", "500 gr"
  const inhoudMatch = rest.match(/\s+([\d,.]+)\s+(gr|St|kg|ml|lt|cl|ltr)\s*$/i);
  let inhoud = '';
  let descPart = rest;
  if (inhoudMatch) {
    inhoud = inhoudMatch[1] + ' ' + inhoudMatch[2];
    descPart = rest.substring(0, rest.length - inhoudMatch[0].length).trim();
  }

  // descPart = "merk omschrijving..."
  // First word is usually the merk (AGF, Bio+, BIO, etc.)
  const merkMatch = descPart.match(/^(\S+)\s+(.*)/);
  const merk = merkMatch ? merkMatch[1] : descPart;
  const omschrijving = merkMatch ? merkMatch[2].trim() : '';

  // afterClass: prijs followed by 24 numbers (7 days × 3 + totaal × 3)
  // Split all number-like tokens
  const numTokens = afterClass.match(/[\d,.]+/g) || [];
  const nums = numTokens.map(parseNum);

  if (nums.length < 2) return null;

  const prijs = nums[0];

  // Remaining nums[1..] are the day data: 7 × (# gewicht omzet) + totaal (# gewicht omzet)
  const dayNums = nums.slice(1);
  
  // Pad to 24
  while (dayNums.length < 24) dayNums.push(0);

  // Determine if weighed: check weight column (index 1 of each triplet)
  let hasWeight = false;
  for (let d = 0; d < 7; d++) {
    if (dayNums[d * 3 + 1] > 0) { hasWeight = true; break; }
  }
  const isWeighed = hasWeight && /gr|kg/i.test(inhoud);

  const dagen: Record<SaleDay, ArticleDaySales> = {} as any;
  for (let d = 0; d < 7; d++) {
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
    artikelNr,
    merk,
    omschrijving: omschrijving || merk,
    inhoud,
    isWeighed,
    prijs,
    dagen,
    totaalAantal,
    totaalOmzet,
  };
}

/**
 * Main entry point: parse a PDF file into WeekArticleData.
 */
export async function parseArticlePdf(file: File): Promise<WeekArticleData> {
  const pages = await extractPositionedItems(file);
  const { dateRange, year, week } = parseDateRange(pages);

  const articles: ArticleRow[] = [];

  for (const pageItems of pages) {
    const lines = groupIntoLines(pageItems);
    for (const lineItems of lines) {
      const text = lineToString(lineItems);
      // Check if line starts with an article number (5-10 digits)
      if (!/^\d{5,10}\s/.test(text)) continue;
      
      try {
        const article = parseArticleLine(text);
        if (article) articles.push(article);
      } catch {
        // Skip unparseable lines
      }
    }
  }

  return { year, week, dateRange, articles };
}
