"use client";

import { useState } from 'react';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { Slider } from '@/components/ui/slider';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { SlidersHorizontal } from 'lucide-react';

interface YAxisSliderPopoverProps {
  domain: [number, number];
  onDomainChange: (domain: [number, number]) => void;
  min: number;
  max: number;
  step: number;
  formatValue: (v: number) => string;
  label?: string;
  autoDomain?: [number, number];
}

export function YAxisSliderPopover({
  domain,
  onDomainChange,
  min,
  max,
  step,
  formatValue,
  label = "Y-as schaal",
  autoDomain,
}: YAxisSliderPopoverProps) {
  const [open, setOpen] = useState(false);

  const hasReset = autoDomain && (autoDomain[0] !== domain[0] || autoDomain[1] !== domain[1]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <PopoverTrigger asChild className="ml-auto">
              <Button
                variant="ghost"
                size="icon"
                className="h-5 w-5 text-muted-foreground hover:text-foreground"
              >
                <SlidersHorizontal className="h-2.5 w-2.5" />
                <span className="sr-only">Y-as schaal aanpassen</span>
              </Button>
            </PopoverTrigger>
          </TooltipTrigger>
          <TooltipContent side="bottom">
            Y-as schaal aanpassen
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
      <PopoverContent
        side="right"
        align="end"
        sideOffset={5}
        collisionPadding={8}
        className="w-64 p-3"
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">{label}</span>
            {hasReset && (
              <Button
                variant="ghost"
                size="sm"
                className="h-6 px-2 text-xs"
                onClick={() => onDomainChange(autoDomain!)}
              >
                Reset naar auto
              </Button>
            )}
          </div>
          <div className="space-y-2">
            <div className="flex justify-between text-xs">
              <span>{formatValue(domain[0])}</span>
              <span>{formatValue(domain[1])}</span>
            </div>
            <Slider
              min={min}
              max={max}
              step={step}
              value={[domain[0], domain[1]]}
              onValueChange={(val: number[]) => onDomainChange([val[0], val[1]])}
              className="w-full"
            />
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}