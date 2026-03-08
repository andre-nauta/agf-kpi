import { Link, useLocation } from 'react-router-dom';
import { Home, TrendingUp, Users, ShoppingCart, CalendarDays } from 'lucide-react';
import { cn } from '@/lib/utils';

const navItems = [
  { label: 'Dashboard', path: '/', icon: Home },
  { label: 'Omzet', path: '/omzet', icon: TrendingUp },
  { label: 'Klanten', path: '/klanten', icon: Users },
  { label: 'Besteding', path: '/besteding', icon: ShoppingCart },
  { label: 'Periodes', path: '/periodes', icon: CalendarDays },
];

export function NavBar() {
  const { pathname } = useLocation();

  return (
    <nav className="flex items-center gap-1">
      {navItems.map(({ label, path, icon: Icon }) => {
        const active = pathname === path;
        return (
          <Link
            key={path}
            to={path}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors',
              active
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground'
            )}
          >
            <Icon className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
