import { useState } from 'react';
import { ChevronLeft, ChevronRight, Calendar } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { getWeeksInYear, getISOWeek } from '@/lib/kpi-types';

const MONTHS = [
  'Jan', 'Feb', 'Mrt', 'Apr', 'Mei', 'Jun',
  'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dec'
];

// Bepaal welke maand een week in valt (week begint op maandag)
function getMonthForWeek(year: number, week: number): number {
  // Eerste dag van de week (maandag)
  const jan4 = new Date(year, 0, 4);
  const dayOfWeek = jan4.getDay() || 7; // maandag = 1
  const weekStart = new Date(jan4);
  weekStart.setDate(jan4.getDate() + (week - 1) * 7 - (dayOfWeek - 1));
  return weekStart.getMonth();
}

interface WeekPickerProps {
  year: number;
  week: number;
  onYearChange: (year: number) => void;
  onWeekChange: (week: number) => void;
}

export default function WeekPicker({ year, week, onYearChange, onWeekChange }: WeekPickerProps) {
  const [open, setOpen] = useState(false);
  const weeksInYear = getWeeksInYear(year);

  // Bereken maximaal 6 kolommen (weken per maand)
  const weekGrid = Array.from({ length: 12 }, (_, m) => {
    const weeks: number[] = [];
    for (let w = 1; w <= weeksInYear; w++) {
      if (getMonthForWeek(year, w) === m) {
        weeks.push(w);
      }
    }
    return { month: m, weeks };
  });

  const handleWeekClick = (w: number) => {
    onWeekChange(w);
    setOpen(false);
  };

  const handleYearChange = (y: number) => {
    onYearChange(y);
    // Zorg dat de geselecteerde week nog bestaat in het nieuwe jaar
    const newMax = getWeeksInYear(y);
    if (week > newMax) {
      onWeekChange(newMax);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="h-7 px-2 text-xs font-bold bg-background hover:bg-muted"
        >
          <Calendar className="h-3.5 w-3.5 mr-1" />
          Week {week}, {year}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-xs p-3">
        <DialogHeader>
                  <div className="flex items-center justify-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6"
                      onClick={() => handleYearChange(year - 1)}
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </Button>
                    <Select
                      value={String(year)}
                      onValueChange={(v) => handleYearChange(Number(v))}
                    >
                      <SelectTrigger className="h-6 w-20 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {Array.from({ length: 11 }, (_, i) => 2020 + i).map(y => (
                          <SelectItem key={y} value={String(y)}>{y}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6"
                      onClick={() => handleYearChange(year + 1)}
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </DialogHeader>

        <div className="mt-2">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr>
                <th className="p-1 text-left text-muted-foreground font-semibold w-8"></th>
                {Array.from({ length: 6 }, (_, i) => (
                  <th key={i} className="p-1 text-center text-muted-foreground font-semibold">
                    {i + 1}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {weekGrid.map(({ month, weeks: monthWeeks }) => (
                <tr key={month}>
                  <td className="p-1 text-right text-muted-foreground pr-2 text-[10px] font-medium">
                    {MONTHS[month]}
                  </td>
                  {Array.from({ length: 6 }, (_, col) => {
                    const w = monthWeeks[col];
                    if (!w) {
                      return <td key={col} className="p-0.5"></td>;
                    }
                    const isSelected = w === week;
                    return (
                      <td key={col} className="p-0.5 text-center">
                        <Button
                          variant={isSelected ? "default" : "ghost"}
                          size="sm"
                          className={`h-6 w-6 text-xs p-0 ${isSelected ? 'font-bold' : 'font-normal'}`}
                          onClick={() => handleWeekClick(w)}
                        >
                          {w}
                        </Button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </DialogContent>
    </Dialog>
  );
}