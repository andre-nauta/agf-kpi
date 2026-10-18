"use client";

import { useState, useEffect } from 'react';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { Slider } from '@/components/ui/slider';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Settings2 } from 'lucide-react';

interface YAxisSliderPopoverProps {
  domain: [number, number];
  onDomainChange: (domain: [number, number]) => void;
  min: number;
  max: number;
  step: number;
  formatValue: (v: number) => string;
  label?: string;
  autoDomain?: [number, number];
  onNiceTicksChange?: (ticks: number[] | undefined, niceDomain?: [number, number]) => void;
}

interface NiceTicksResult {
  ticks: number[];
  domain: [number, number];
  step: number;
}

function niceTicks(min: number, max: number): NiceTicksResult {
  const range = max - min;
  if (range <= 0) return { ticks: [min], domain: [min, max], step: 1 };
  const rawStep = range / 5;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
  // Include decimal steps for small ranges (0.05, 0.1, 0.25, 0.5) and integer steps for larger ranges
  const niceSteps = [0.05, 0.1, 0.25, 0.5, 1, 2, 2.5, 5, 10];
  // Pick the step that gives a reasonable number of ticks (4-10)
  let bestStep = niceSteps[niceSteps.length - 1] * magnitude;
  let bestCount = Infinity;
  for (const s of niceSteps) {
    const step = s * magnitude;
    const count = Math.round((max - min) / step);
    if (count >= 4 && count <= 10 && count < bestCount) {
      bestStep = step;
      bestCount = count;
    }
  }
  const niceMin = Math.floor(min / bestStep) * bestStep;
  const niceMax = Math.ceil(max / bestStep) * bestStep;
  const ticks: number[] = [];
  for (let v = niceMin; v <= niceMax + bestStep * 0.5; v += bestStep) {
    ticks.push(parseFloat(v.toFixed(10)));
  }
  return {
    ticks: ticks.length > 1 ? ticks : [min, max],
    domain: [niceMin, niceMax],
    step: bestStep
  };
}

export { niceTicks };

export function YAxisSliderPopover({
  domain,
  onDomainChange,
  min,
  max,
  step,
  formatValue,
  label = "Y-as schaal",
  autoDomain,
  onNiceTicksChange,
}: YAxisSliderPopoverProps) {
  const [open, setOpen] = useState(false);
  const [niceTicksState, setNiceTicksState] = useState(true);

  const hasReset = autoDomain && (autoDomain[0] !== domain[0] || autoDomain[1] !== domain[1]);
    const computedResult = niceTicksState ? niceTicks(domain[0], domain[1]) : undefined;
  
    useEffect(() => {
      if (computedResult) {
        onNiceTicksChange?.(computedResult.ticks, computedResult.domain);
      } else {
        onNiceTicksChange?.(undefined, undefined);
      }
    }, [domain, niceTicksState, onNiceTicksChange]);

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
                <Settings2 className="h-2 w-2" />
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
            <div className="flex items-center gap-2">
                          <label className="flex items-center gap-1 text-xs text-muted-foreground">
                            <input
                              type="checkbox"
                              checked={niceTicksState}
                              onChange={(e) => {
                                setNiceTicksState(e.target.checked);
                              }}
                              className="rounded border border-border bg-background px-2 py-0.5"
                            />
                            Mooie schaal verdeling
                          </label>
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
        </div>
      </PopoverContent>
    </Popover>
  );
}