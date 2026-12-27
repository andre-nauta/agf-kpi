import { renderToStaticMarkup } from 'react-dom/server';
import { CartesianGrid, Customized, Line, LineChart, XAxis, YAxis } from 'recharts';
import { describe, expect, it } from 'vitest';
import { WeekReferenceLines } from '@/components/WeekReferenceLines';
import { formatWeekGridLabel, WEEK_GRID_WEEKS, type WeekLabelFormat } from '@/lib/chart-week-grid';

function renderChart(labelFormat: WeekLabelFormat) {
  const data = WEEK_GRID_WEEKS.map(week => ({
    week: formatWeekGridLabel(week, labelFormat),
    value: week,
  }));

  return renderToStaticMarkup(
    <LineChart width={800} height={300} data={data}>
      <CartesianGrid strokeDasharray="3 3" vertical={false} />
      <Customized component={WeekReferenceLines} labelFormat={labelFormat} />
      <XAxis dataKey="week" />
      <YAxis />
      <Line dataKey="value" isAnimationActive={false} />
    </LineChart>,
  );
}

describe('WeekReferenceLines', () => {
  it.each(['number', 'W', 'W00'] as const)('rendert alle vierwekenlijnen voor labelformaat %s', labelFormat => {
    const html = renderChart(labelFormat);
    const referenceLines = html.match(/class="recharts-layer recharts-reference-line"/g) ?? [];
    expect(referenceLines).toHaveLength(WEEK_GRID_WEEKS.length);
  });
});
