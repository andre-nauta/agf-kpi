import { ReferenceLine } from 'recharts';
import {
  formatWeekBoundaryValue,
  formatWeekGridLabel,
  getWeekBoundaryPosition,
  WEEK_BOUNDARY_WEEKS,
  WEEK_GRID_WEEKS,
  type WeekAxisType,
  type WeekLabelFormat,
} from '@/lib/chart-week-grid';

const REFERENCE_LINE_STYLE = {
  stroke: 'hsl(var(--border))',
  strokeDasharray: '3 3',
  strokeOpacity: 0.7,
  isFront: false,
} as const;

type AxisMap = Record<string, unknown>;

interface AxisAwareProps {
  xAxisMap?: AxisMap;
  yAxisMap?: AxisMap;
}

interface WeekReferenceLinesProps extends AxisAwareProps {
  labelFormat?: WeekLabelFormat;
}

interface WeekBoundaryLinesProps extends WeekReferenceLinesProps {
  axisType?: WeekAxisType;
}

function getFirstAxisId(axisMap: AxisMap | undefined): string | number {
  return axisMap && Object.keys(axisMap).length > 0 ? Object.keys(axisMap)[0] : 0;
}

export function WeekReferenceLines({ labelFormat = 'number', xAxisMap, yAxisMap }: WeekReferenceLinesProps) {
  const xAxisId = getFirstAxisId(xAxisMap);
  const yAxisId = getFirstAxisId(yAxisMap);

  return (
    <>
      {WEEK_GRID_WEEKS.map(week => (
        <ReferenceLine
          key={week}
          xAxisId={xAxisId}
          yAxisId={yAxisId}
          x={formatWeekGridLabel(week, labelFormat)}
          {...REFERENCE_LINE_STYLE}
        />
      ))}
    </>
  );
}

export function WeekBoundaryLines({ labelFormat = 'number', axisType = 'category', xAxisMap, yAxisMap }: WeekBoundaryLinesProps) {
  const xAxisId = getFirstAxisId(xAxisMap);
  const yAxisId = getFirstAxisId(yAxisMap);

  return (
    <>
      {WEEK_BOUNDARY_WEEKS.map(week => (
        <ReferenceLine
          key={week}
          xAxisId={xAxisId}
          yAxisId={yAxisId}
          x={formatWeekBoundaryValue(week, labelFormat, axisType)}
          position={getWeekBoundaryPosition(axisType)}
          {...REFERENCE_LINE_STYLE}
        />
      ))}
    </>
  );
}
