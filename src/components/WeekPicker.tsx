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
import { getWeeksInYear, getISOWeek, getMonthForWeek } from '@/lib/kpi-types';

const MONTHS = [
  'Jan', 'Feb', 'Mrt', 'Apr', 'Mei', 'Jun',
  'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dec'
];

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
      // Sluit week 1 uit als het in December valt (het wordt aan het einde getoond)
      if (w === 1 && getMonthForWeek(year, w) === 11) continue;
      if (getMonthForWeek(year, w) === m) {
        weeks.push(w);
      }
    }
    return { month: m, weeks };
  });
  
  // Voeg week 1 toe aan het einde van de grid als het in December valt
  if (getMonthForWeek(year, 1) === 11) {
    weekGrid[11].weeks.push(1);
  }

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
                  className="h-8 px-3 text-xs font-bold bg-background hover:bg-muted"
                >
                  <Calendar className="h-4 w-4 mr-1" />
                  Week {week}, {year}
                </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-xs p-3">
        <DialogHeader>
                  <div className="flex items-center justify-center gap-0.5">
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-7 w-7"
                                        onClick={() => handleYearChange(year - 1)}
                                      >
                                        <ChevronLeft className="h-4 w-4" />
                                      </Button>
                                      <Select
                                        value={String(year)}
                                        onValueChange={(v) => handleYearChange(Number(v))}
                                      >
                                        <SelectTrigger className="h-7 w-20 text-sm">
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
                                        className="h-7 w-7"
                                        onClick={() => handleYearChange(year + 1)}
                                      >
                                        <ChevronRight className="h-4 w-4" />
                                      </Button>
                                    </div>
                </DialogHeader>

        <div className="mt-2">
                  <table className="w-full border-collapse text-xs" cellSpacing={0}>
                    <tbody>
                      {weekGrid.map(({ month, weeks: monthWeeks }) => (
                        <tr key={month}>
                          <td className="p-0.5 text-right text-muted-foreground pr-1.5 text-[10px] font-medium w-8">
                                                      {MONTHS[month]}
                                                    </td>
                          {Array.from({ length: 6 }, (_, col) => {
                            const w = monthWeeks[col];
                            if (!w) {
                                                          return <td key={col} className="p-0"></td>;
                                                        }
                            const isSelected = w === week;
                            return (
                              <td key={col} className="p-0 m-0">
                                                                                            <Button
                                                                                              variant={isSelected ? "ghost" : "ghost"}
                                                                                              size="sm"
                                                                                              className={`h-10 w-10 text-sm p-0 m-0 border border-gray-200 bg-gray-100 ${isSelected ? 'bg-blue-600 text-white font-bold border-blue-600' : 'font-normal'}`}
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