export function formatDailyPercentageChange(current: number, previous: number): string {
  if (previous <= 0 || !Number.isFinite(current) || !Number.isFinite(previous)) return '—';
  const percentage = Math.round(((current - previous) / previous) * 100);
  return `${percentage > 0 ? '+' : percentage < 0 ? '−' : ''}${Math.abs(percentage)}%`;
}