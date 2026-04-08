import * as pdfjsLib from 'pdfjs-dist';
import { SALE_DAYS, SaleDay, ArticleRow, ArticleDaySales, WeekArticleData } from './article-types';
import { getISOWeek } from './kpi-types';

// Set worker
pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.4.168/pdf.worker.min.mjs`;

interface TextItem {
  str: string;
  x: number;
  y: number;
  width: number;
}

async function extractTextItems(file: File): Promise<{ items: TextItem[][]; }> {
  const buffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
  const allPages: TextItem[][] = [];

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const items: TextItem[] = content.items
      .filter((item: any) => item.str && item.str.trim())
      .map((item: any) => ({
        str: item.str.trim(),
        x: Math.round(item.transform[4]),
        y: Math.round(item.transform[5]),
        width: item.width,
      }));
    allPages.push(items);
  }
  return { items: allPages };
}

function parseDateRange(pages: TextItem[][]): { dateRange: string; year: number; week: number } {
  for (const items of pages) {
    for (const item of items) {
      const match = item.str.match(/Van datum:\s*(\d{2}-\d{2}-(\d{4}))\s*Tot\s*(\d{2}-\d{2}-\d{4})/);
      if (match) {
        const dateRange = `${match[1]} Tot ${match[3]}`;
        const year = parseInt(match[2]);
        // Parse the start date to get the week
        const parts = match[1].split('-');
        const startDate = new Date(parseInt(parts[2]), parseInt(parts[1]) - 1, parseInt(parts[0]));
        const week = getISOWeek(startDate);
        return { dateRange, year, week };
      }
    }
  }
  return { dateRange: '', year: new Date().getFullYear(), week: 1 };
}

/**
 * Parse the PDF using a line-based text approach.
 * We extract all text from the PDF, then parse using pdftotext-like logic.
 */
export async function parseArticlePdf(file: File): Promise<WeekArticleData> {
  const { items: pages } = await extractTextItems(file);
  const { dateRange, year, week } = parseDateRange(pages);

  // Build lines from text items by grouping by Y position
  const allLines: { y: number; items: TextItem[] }[] = [];

  for (const pageItems of pages) {
    // Group by Y (within 3px tolerance)
    const yGroups = new Map<number, TextItem[]>();
    for (const item of pageItems) {
      let foundY = false;
      for (const [existingY] of yGroups) {
        if (Math.abs(item.y - existingY) < 3) {
          yGroups.get(existingY)!.push(item);
          foundY = true;
          break;
        }
      }
      if (!foundY) {
        yGroups.set(item.y, [item]);
      }
    }

    for (const [y, items] of yGroups) {
      // Sort items by X position
      items.sort((a, b) => a.x - b.x);
      allLines.push({ y, items });
    }
  }

  // Sort lines by page, then Y descending (PDF Y is bottom-up)
  // Actually we already have them per page, let's just combine the text
  // and parse line by line using the full text approach

  // Use text extraction for simpler parsing
  const text = await extractFullText(file);
  return parseTextContent(text, year, week, dateRange);
}

async function extractFullText(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
  let fullText = '';

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();

    // Group items by Y, then sort by X within each group
    const items = content.items.filter((i: any) => i.str !== undefined) as any[];
    const yGroups = new Map<number, any[]>();

    for (const item of items) {
      const y = Math.round(item.transform[5]);
      let foundY: number | null = null;
      for (const existingY of yGroups.keys()) {
        if (Math.abs(y - existingY) < 3) {
          foundY = existingY;
          break;
        }
      }
      if (foundY !== null) {
        yGroups.get(foundY)!.push(item);
      } else {
        yGroups.set(y, [item]);
      }
    }

    // Sort Y descending (PDF coordinates), then build lines
    const sortedYs = [...yGroups.keys()].sort((a, b) => b - a);
    for (const y of sortedYs) {
      const lineItems = yGroups.get(y)!.sort((a: any, b: any) => a.transform[4] - b.transform[4]);
      // Build line with approximate spacing
      let line = '';
      let lastX = 0;
      for (const item of lineItems) {
        const x = item.transform[4];
        const gap = x - lastX;
        if (gap > 10 && line.length > 0) {
          line += '\t';
        } else if (gap > 3 && line.length > 0) {
          line += ' ';
        }
        line += item.str;
        lastX = x + (item.width || 0);
      }
      fullText += line + '\n';
    }
  }

  return fullText;
}

function parseTextContent(text: string, year: number, week: number, dateRange: string): WeekArticleData {
  const lines = text.split('\n');
  const articles: ArticleRow[] = [];

  // Regex to match an article line: starts with a number (article nr)
  // Pattern: artikelNr \t merk \t omschrijving \t inhoud eenheid \t classificatie \t prijs \t [7 days × (# gewicht omzet)] \t totaal(# gewicht omzet)
  const articleRegex = /^(\d{5,10})\t/;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!articleRegex.test(line)) continue;

    const parts = line.split('\t').map(s => s.trim()).filter(s => s.length > 0);
    if (parts.length < 10) continue;

    try {
      const article = parseArticleLine(parts);
      if (article) {
        // Check for continuation line (wrapped description)
        if (i + 1 < lines.length) {
          const nextLine = lines[i + 1];
          if (nextLine && !articleRegex.test(nextLine) && !nextLine.match(/^\s*\d/) && nextLine.trim().length > 0 && !nextLine.includes('Artikel nr') && !nextLine.includes('Afgedrukt')) {
            const trimmed = nextLine.trim().split('\t')[0]?.trim();
            if (trimmed && !trimmed.match(/^\d/) && trimmed.length < 40) {
              article.omschrijving += ' ' + trimmed;
            }
          }
        }
        articles.push(article);
      }
    } catch {
      // Skip unparseable lines
    }
  }

  return { year, week, dateRange, articles };
}

function parseNum(s: string): number {
  if (!s || s === '-' || s === 'x') return 0;
  return parseFloat(s.replace(/\./g, '').replace(',', '.')) || 0;
}

function parseArticleLine(parts: string[]): ArticleRow | null {
  // Parts layout varies, but generally:
  // [0] artikelNr, [1] merk, [2+] omschrijving..., then inhoud+eenheid, classificatie, prijs, then day data

  const artikelNr = parts[0];

  // Find the price by looking for classificatie pattern (XX.XXX.XXXX)
  let classIdx = -1;
  for (let i = 2; i < Math.min(parts.length, 10); i++) {
    if (/^\d{2}\.\d{3}\.\d{4}$/.test(parts[i])) {
      classIdx = i;
      break;
    }
  }

  if (classIdx === -1 || classIdx + 1 >= parts.length) return null;

  const merk = parts[1] || '';

  // Everything between merk and the part before classificatie is description + inhoud
  // The part just before classificatie should be inhoud (e.g., "1 St", "500 gr", "1,000 gr")
  // But it might be split across multiple tab-separated parts
  let descParts: string[] = [];
  let inhoud = '';

  // Look for inhoud pattern just before classificatie
  // Inhoud is typically like "100 gr", "1 St", "1,000 gr", "2 St", "500 gr"
  const inhoudIdx = classIdx - 1;
  if (inhoudIdx >= 2) {
    // Check if it's a unit like "gr" or "St" or "kg" or "ml" or "lt"
    const candidate = parts[inhoudIdx];
    if (/^(gr|St|kg|ml|lt|cl|ltr)$/i.test(candidate) && inhoudIdx - 1 >= 2) {
      // The number is in the previous part
      inhoud = parts[inhoudIdx - 1] + ' ' + candidate;
      descParts = parts.slice(2, inhoudIdx - 1);
    } else if (/\d.*\s*(gr|St|kg|ml|lt)/.test(candidate)) {
      inhoud = candidate;
      descParts = parts.slice(2, inhoudIdx);
    } else {
      // Maybe combined with description
      inhoud = candidate;
      descParts = parts.slice(2, inhoudIdx);
    }
  }

  const omschrijving = descParts.join(' ').trim();
  const prijs = parseNum(parts[classIdx + 1]);

  // After price, we have 7 days × 3 values (# gewicht omzet) + totaal (3 values) = 24 values
  const dataStart = classIdx + 2;
  const dataValues = parts.slice(dataStart).map(s => s.trim());

  // We need at least 24 numeric values (7 days × 3 + totaal × 3)
  // But some values might be merged or split differently
  // Let's collect all numeric-looking values
  const nums: number[] = [];
  for (const v of dataValues) {
    // Split values that might be space-separated within a tab group
    const subParts = v.split(/\s+/);
    for (const sp of subParts) {
      if (sp.match(/^[\d,.\-]+$/) || sp === '0') {
        nums.push(parseNum(sp));
      }
    }
  }

  // We expect 24 numbers (7 days × 3 + 1 totaal × 3)
  // If we have fewer, pad with zeros
  while (nums.length < 24) nums.push(0);

  // Determine if weighed: check if any weight values > 0 for the days
  // Weight is at index 1, 4, 7, 10, 13, 16, 19 (every 3, offset 1)
  let hasWeight = false;
  for (let d = 0; d < 7; d++) {
    if (nums[d * 3 + 1] > 0) {
      hasWeight = true;
      break;
    }
  }

  const isWeighed = hasWeight && /gr|kg/i.test(inhoud) && /[\d,]+\s*(gr|kg)/i.test(inhoud);

  const dagen: Record<SaleDay, ArticleDaySales> = {} as any;
  for (let d = 0; d < 7; d++) {
    const idx = d * 3;
    const aantal = isWeighed ? nums[idx + 1] : nums[idx]; // weight or count
    const omzet = nums[idx + 2];
    dagen[SALE_DAYS[d]] = {
      aantal: Math.round(aantal * 10) / 10,
      omzet: Math.round(omzet * 100) / 100,
    };
  }

  const totIdx = 21;
  const totaalAantal = isWeighed
    ? Math.round(nums[totIdx + 1] * 10) / 10
    : nums[totIdx];
  const totaalOmzet = Math.round(nums[totIdx + 2] * 100) / 100;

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
