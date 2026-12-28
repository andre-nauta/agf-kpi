export const WEEK_GRID_WEEKS = [1, 5, 9, 13, 17, 21, 25, 29, 33, 37, 41, 45, 49, 53];
export const WEEK_BOUNDARY_WEEKS = [4, 8, 12, 16, 20, 24, 28, 32, 36, 40, 44, 48, 52];

export type WeekLabelFormat = 'number' | 'W' | 'W00';
export type WeekAxisType = 'category' | 'number';

export function formatWeekGridLabel(week: number, format: WeekLabelFormat): string | number {
  if (format === 'W') return `W${week}`;
  if (format === 'W00') return `W${String(week).padStart(2, '0')}`;
  return week;
}

export function formatWeekBoundaryValue(week: number, format: WeekLabelFormat, axisType: WeekAxisType): string | number {
  return axisType === 'number' ? week + 0.5 : formatWeekGridLabel(week, format);
}

export function getWeekBoundaryPosition(axisType: WeekAxisType): 'middle' | 'end' {
  return axisType === 'number' ? 'middle' : 'end';
}
