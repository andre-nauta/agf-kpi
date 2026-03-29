import { Link, useLocation } from 'react-router-dom';
import { Home, TrendingUp, Users, ShoppingCart, CalendarDays, FileText } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getLoadedFilename } from '@/lib/kpi-file';

const mainNavItems = [
  { label: 'Home', path: '/', icon: Home },
  { label: 'Omzet', path: '/omzet', icon: TrendingUp },
  { label: 'Klanten', path: '/klanten', icon: Users },
  { label: 'Besteding', path: '/besteding', icon: ShoppingCart },
];

const linkClasses = (active: boolean) =>
  cn(
    'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors',
    active
      ? 'bg-primary text-primary-foreground'
      : 'text-muted-foreground hover:bg-muted hover:text-foreground'
  );

export function NavBar() {
  const { pathname } = useLocation();
  const filename = getLoadedFilename();

  return (
    <div className="flex items-center gap-2">
      <nav className="flex items-center gap-1">
        {mainNavItems.map(({ label, path, icon: Icon }) => (
          <Link key={path} to={path} className={linkClasses(pathname === path)}>
            <Icon className="h-3.5 w-3.5" />
            <span>{label}</span>
          </Link>
        ))}
      </nav>
      {filename && (
        <span className="hidden sm:inline-flex items-center gap-1 text-[10px] text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
          <FileText className="h-2.5 w-2.5" />
          {filename}
        </span>
      )}
    </div>
  );
}

export function PeriodesLink() {
  const { pathname } = useLocation();
  return (
    <Link to="/periodes" className={linkClasses(pathname === '/periodes')}>
      <CalendarDays className="h-3.5 w-3.5" />
      <span>Periodes</span>
    </Link>
  );
}
