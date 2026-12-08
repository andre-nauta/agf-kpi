import { Ban, Sunrise, Sun, Moon } from 'lucide-react';
import type { OosStatus } from '@/lib/oos-storage';

/** Icoon per OOS-status: hele dag (verbodsbord), vroeg (zonsopgang),
 *  middag (zon), avond (maan). */
export const OOS_STATUS_ICONS: Record<OosStatus, typeof Sun> = {
  'hele-dag': Ban,
  vroeg: Sunrise,
  middag: Sun,
  avond: Moon,
};

/** Kleur per OOS-status, rood (ergst) naar blauw (minst erg). */
export const OOS_STATUS_STYLES: Record<OosStatus, { color: string; bg: string }> = {
  'hele-dag': { color: 'text-red-600', bg: 'bg-red-50 dark:bg-red-950/30' },
  vroeg: { color: 'text-orange-600', bg: 'bg-orange-50 dark:bg-orange-950/30' },
  middag: { color: 'text-yellow-600', bg: 'bg-yellow-50 dark:bg-yellow-950/30' },
  avond: { color: 'text-blue-600', bg: 'bg-blue-50 dark:bg-blue-950/30' },
};

/** Klein OOS-icoontje met statuskleur. Optionele label komt als tooltip. */
export function OosIcon({ status, className = 'size-3', label }: { status: OosStatus; className?: string; label?: string }) {
  const Icon = OOS_STATUS_ICONS[status] ?? Ban;
  const style = OOS_STATUS_STYLES[status] ?? OOS_STATUS_STYLES['hele-dag'];
  return <Icon aria-hidden="true" className={`${className} ${style.color}`} title={label} />;
}
