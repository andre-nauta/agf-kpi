import { ReferenceLine } from 'recharts';
import { WEEK_GRID_WEEKS } from '@/lib/chart-week-grid';

export function WeekReferenceLines() {
  return (
    <>
      {WEEK_GRID_WEEKS.map(week => (
        <ReferenceLine
          key={week}
          x={week}
          stroke="#ccc"
          strokeDasharray="3 3"
          strokeOpacity={0.7}
          isFront={false}
        />
      ))}
    </>
  );
}
