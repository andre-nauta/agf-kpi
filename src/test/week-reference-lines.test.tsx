import { renderToStaticMarkup } from 'react-dom/server';
import { Bar, BarChart, CartesianGrid, Customized, Line, LineChart, XAxis, YAxis } from 'recharts';
import { describe, expect, it } from 'vitest';
import { WeekBoundaryLines, WeekReferenceLines } from '@/components/WeekReferenceLines';
import {
  formatWeekGridLabel,
  WEEK_BOUNDARY_WEEKS,
  WEEK_GRID_WEEKS,
  type WeekAxisType,
  type WeekLabelFormat,
} from '@/lib/chart-week-grid';

function renderLineChart(labelFormat: WeekLabelFormat) {
  const data = WEEK_GRID_WEEKS.map(week => ({
    week: formatWeekGridLabel(week, labelFormat),
    value: week,
  }));

  return renderToStaticMarkup(
    <LineChart width={800} height={300} data={data}>
      <CartesianGrid stroke="hsl(var(--border))" strokeOpacity={0.7} strokeDasharray="3 3" vertical={false} />
      <Customized component={WeekReferenceLines} labelFormat={labelFormat} />
      <XAxis dataKey="week" />
      <YAxis />
      <Line dataKey="value" isAnimationActive={false} />
    </LineChart>,
  );
}

function renderBarChart(labelFormat: WeekLabelFormat, axisType: WeekAxisType) {
  const data = Array.from({ length: 53 }, (_, index) => {
    const week = index + 1;
    return {
      week: axisType === 'number' ? week : formatWeekGridLabel(week, labelFormat),
      value: week,
    };
  });

  return renderToStaticMarkup(
    <BarChart width={800} height={300} data={data}>
      <CartesianGrid stroke="hsl(var(--border))" strokeOpacity={0.7} strokeDasharray="3 3" vertical={false} />
      <Customized component={WeekBoundaryLines} labelFormat={labelFormat} axisType={axisType} />
      <XAxis dataKey="week" type={axisType} domain={axisType === 'number' ? [1, 53] : undefined} />
      <YAxis />
      <Bar dataKey="value" isAnimationActive={false} />
    </BarChart>,
  );
}

function countReferenceLines(html: string) {
  return (html.match(/class="recharts-layer recharts-reference-line"/g) ?? []).length;
}

describe('WeekReferenceLines', () => {
  it.each(['number', 'W', 'W00'] as const)('rendert alle vierwekenlijnen voor labelformaat %s', labelFormat => {
    expect(countReferenceLines(renderLineChart(labelFormat))).toBe(WEEK_GRID_WEEKS.length);
  });
});

describe('WeekBoundaryLines', () => {
  it.each([
    ['number', 'category'],
    ['W', 'category'],
    ['W00', 'category'],
    ['number', 'number'],
  ] as const)('rendert alle weekgrenzen voor label %s en as %s', (labelFormat, axisType) => {
    expect(countReferenceLines(renderBarChart(labelFormat, axisType))).toBe(WEEK_BOUNDARY_WEEKS.length);
  });

  it('rendert grenzen met aangepaste y-as IDs', () => {
    const data = Array.from({ length: 53 }, (_, index) => ({
      week: `W${index + 1}`,
      value: index + 1,
    }));
    const html = renderToStaticMarkup(
      <BarChart width={800} height={300} data={data}>
        <Customized component={WeekBoundaryLines} labelFormat="W" />
        <XAxis dataKey="week" />
        <YAxis yAxisId="left" />
        <YAxis yAxisId="right" orientation="right" />
        <Bar yAxisId="left" dataKey="value" isAnimationActive={false} />
      </BarChart>,
    );
    expect(countReferenceLines(html)).toBe(WEEK_BOUNDARY_WEEKS.length);
  });
});

describe('uniforme rasterkleur', () => {
  it('gebruikt dezelfde lichte grijs en opacity voor lijn- en staafgrafieken', () => {
    for (const html of [renderLineChart('W'), renderBarChart('W', 'category')]) {
      expect(html).toContain('stroke="hsl(var(--border))"');
      expect(html).toContain('stroke-opacity="0.7"');
    }
  });
});
