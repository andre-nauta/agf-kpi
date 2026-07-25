import { EVENT_ICONS, EventItem } from '@/lib/events-types';
import { cn } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

interface Props {
  events: EventItem[];
  size?: 'xs' | 'sm';
  showLabel?: boolean;
  className?: string;
}

export function EventBadges({ events, size = 'xs', showLabel = false, className }: Props) {
  if (!events || events.length === 0) return null;

  const iconCls = size === 'sm' ? 'h-3 w-3' : 'h-2.5 w-2.5';
  const padCls = size === 'sm' ? 'px-1 py-0.5 text-[9px]' : 'px-1 py-0.5 text-[8px]';

  return (
    <TooltipProvider delayDuration={100}>
      <span className={cn('inline-flex items-center gap-0.5 flex-wrap', className)}>
        {events.map(ev => {
          const Icon = (EVENT_ICONS as any)[ev.icon] || EVENT_ICONS.Star;
          return (
            <Tooltip key={ev.id}>
              <TooltipTrigger asChild>
                <span
                  className={cn('inline-flex items-center gap-0.5 rounded font-bold shadow-sm select-none', padCls)}
                  style={{ backgroundColor: ev.bgColor, color: ev.textColor }}
                >
                  <Icon className={cn(iconCls, 'shrink-0')} />
                  {showLabel && <span>{ev.label}</span>}
                </span>
              </TooltipTrigger>
              <TooltipContent className="text-xs">
                <div className="font-semibold">{ev.label}</div>
                {ev.note && <div className="text-muted-foreground">{ev.note}</div>}
              </TooltipContent>
            </Tooltip>
          );
        })}
      </span>
    </TooltipProvider>
  );
}