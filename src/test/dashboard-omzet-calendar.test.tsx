import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import DashboardOmzetCalendar from '@/components/DashboardOmzetCalendar';
import { replaceAllEvents } from '@/lib/events-storage';
import { replaceAllWeather } from '@/lib/weather-storage';

function mockViewport(matches: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => {},
    }),
  });
}

describe('DashboardOmzetCalendar', () => {
  beforeEach(() => {
    localStorage.clear();
    replaceAllEvents([]);
    replaceAllWeather({});
    mockViewport(false);
    vi.stubGlobal('ResizeObserver', vi.fn(() => ({
      observe: vi.fn(),
      disconnect: vi.fn(),
    })));
  });

  it('toont de geselecteerde dashboardweek zonder kalenderkop', () => {
    render(<DashboardOmzetCalendar year={2026} selectedWeek={5} onWeekChange={vi.fn()} />);

    expect(screen.queryByText('Kalender')).not.toBeInTheDocument();
    expect(screen.queryByText('JAN – MRT')).not.toBeInTheDocument();
    expect(screen.getByText('JAN')).toBeInTheDocument();
    expect(screen.getByText('FEB')).toBeInTheDocument();
    expect(screen.getByText('DEC')).toBeInTheDocument();
    const year = screen.getByText('2026');
    expect(year.parentElement).toHaveStyle({ gridColumn: '1', gridRow: '1' });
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

  it('behoudt dagdetails als de datalaag en events worden uitgeschakeld', () => {
    mockViewport(true);
    replaceAllEvents([{
      id: 'test-event',
      label: 'Test event',
      icon: 'Star',
      bgColor: '#ffffff',
      textColor: '#000000',
      scope: { kind: 'day', from: '2026-01-26' },
      recurrence: 'once',
    }]);
    replaceAllWeather({
      '2026-01-26': { date: '2026-01-26', maxTemp: 12.3, precipitation: 0, wmoCode: 0 },
    });
    render(<DashboardOmzetCalendar year={2026} selectedWeek={5} onWeekChange={vi.fn()} />);

    const eventList = screen.getByRole('region', { name: 'Events in 2026' });
    expect(within(eventList).queryByText('Events 2026')).not.toBeInTheDocument();
    expect(within(eventList).queryByText(/Hover over een event/)).not.toBeInTheDocument();
    expect(within(eventList).queryByText('1')).not.toBeInTheDocument();

    const day = screen.getByRole('button', { name: /ma 26 jan/ });
    expect(day).toBeEnabled();
    fireEvent.click(day);
    const details = screen.getByText('Dagdetails').parentElement as HTMLElement;
    expect(within(details).getByText('Test event')).toBeInTheDocument();
    expect(within(details).getByText('Besteding p.p.')).toBeInTheDocument();

    const eventsSwitch = screen.getByRole('switch', { name: 'Events tonen' });
    fireEvent.click(eventsSwitch);
    expect(eventsSwitch).toHaveAttribute('aria-checked', 'false');
    expect(within(details).getByText('Test event')).toBeInTheDocument();
    expect(within(details).getByText('Besteding p.p.')).toBeInTheDocument();

    fireEvent.click(screen.getByTitle('Temperatuur uitzetten'));
    expect(within(details).getByText(/maandag 26 jan/)).toBeInTheDocument();
    expect(within(details).getByText('Week 5')).toBeInTheDocument();
    expect(within(details).getByText('Test event')).toBeInTheDocument();
    expect(within(details).getByText('Besteding p.p.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /ma 26 jan/ }));
    expect(within(details).getByText(/maandag 26 jan/)).toBeInTheDocument();
    expect(within(details).getByText('Test event')).toBeInTheDocument();
    expect(within(details).getByText('Besteding p.p.')).toBeInTheDocument();
    expect(within(details).getByText('12,3°C')).toBeInTheDocument();
  });
});
