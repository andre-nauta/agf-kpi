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
  stroke: '#ccc',
  strokeDasharray: '3 3',
  strokeOpacity: 0.7,
  isFront: false,
} as const;

interface WeekReferenceLinesProps {
  labelFormat?: WeekLabelFormat;
}

interface WeekBoundaryLinesProps extends WeekReferenceLinesProps {
  axisType?: WeekAxisType;
}

export function WeekReferenceLines({ labelFormat = 'number' }: WeekReferenceLinesProps) {
  return (
    <>
      {WEEK_GRID_WEEKS.map(week => (
        <ReferenceLine
          key={week}
          x={formatWeekGridLabel(week, labelFormat)}
          {...REFERENCE_LINE_STYLE}
        />
      ))}
    </>
  );
}

export function WeekBoundaryLines({ labelFormat = 'number', axisType = 'category' }: WeekBoundaryLinesProps) {
  return (
    <>
      {WEEK_BOUNDARY_WEEKS.map(week => (
        <ReferenceLine
          key={week}
          x={formatWeekBoundaryValue(week, labelFormat, axisType)}
          position={getWeekBoundaryPosition(axisType)}
          {...REFERENCE_LINE_STYLE}
        />
      ))}
    </>
  );
}
