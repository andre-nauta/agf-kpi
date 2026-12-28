import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import DashboardOmzetCalendar from '@/components/DashboardOmzetCalendar';

describe('DashboardOmzetCalendar', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('ResizeObserver', vi.fn(() => ({
      observe: vi.fn(),
      disconnect: vi.fn(),
    })));
  });

  it('toont de geselecteerde dashboardweek zonder kalenderkop', () => {
    render(<DashboardOmzetCalendar year={2026} selectedWeek={5} onWeekChange={vi.fn()} />);

    expect(screen.queryByText('Kalender')).not.toBeInTheDocument();
    const selectedWeek = screen.getByRole('button', { name: 'Week 5 selecteren' });
    expect(selectedWeek).toHaveAttribute('aria-pressed', 'true');
    expect(selectedWeek).toHaveClass('font-bold', 'text-primary', 'lg:bg-primary');
    expect(screen.getByRole('button', { name: 'Week 9 selecteren' })).toHaveClass('font-bold');
    expect(screen.getByRole('button', { name: /ma 26 jan/ })).toHaveClass('outline', 'outline-primary/40');
  });

  it('wijzigt de dashboardweek via een weeknummer', () => {
    const onWeekChange = vi.fn();
    render(<DashboardOmzetCalendar year={2026} selectedWeek={5} onWeekChange={onWeekChange} />);

    fireEvent.click(screen.getByRole('button', { name: 'Week 9 selecteren' }));

    expect(onWeekChange).toHaveBeenCalledExactlyOnceWith(9);
  });
});
