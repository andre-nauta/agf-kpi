import { ReferenceLine } from 'recharts';
import { formatWeekGridLabel, WEEK_GRID_WEEKS, type WeekLabelFormat } from '@/lib/chart-week-grid';

interface WeekReferenceLinesProps {
  labelFormat?: WeekLabelFormat;
}

export function WeekReferenceLines({ labelFormat = 'number' }: WeekReferenceLinesProps) {
  return (
    <>
      {WEEK_GRID_WEEKS.map(week => (
        <ReferenceLine
          key={week}
          x={formatWeekGridLabel(week, labelFormat)}
          stroke="#ccc"
          strokeDasharray="3 3"
          strokeOpacity={0.7}
          isFront={false}
        />
      ))}
    </>
  );
}
