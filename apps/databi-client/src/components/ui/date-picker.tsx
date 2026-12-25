'use client';

import * as React from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';

const MONTH_NAMES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];
const WEEK_DAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

function parseIsoDate(iso?: string): Date | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) return null;
  return date;
}

function toIsoDate(year: number, monthZeroBased: number, day: number): string {
  return `${year}-${String(monthZeroBased + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function formatDisplayDate(iso?: string): string {
  const parsed = parseIsoDate(iso);
  if (!parsed) return '';
  return `${String(parsed.getDate()).padStart(2, '0')}/${String(parsed.getMonth() + 1).padStart(2, '0')}/${parsed.getFullYear()}`;
}

export interface DatePickerProps {
  id?: string;
  value: string;
  onChange: (isoDate: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  ariaInvalid?: boolean;
  min?: string;
  max?: string;
  disabled?: boolean;
  clearable?: boolean;
  clearAriaLabel?: string;
  className?: string;
}

export function DatePicker({
  id,
  value,
  onChange,
  placeholder = 'dd/mm/aaaa',
  ariaLabel,
  ariaLabelledBy,
  ariaInvalid,
  min,
  max,
  disabled = false,
  clearable = false,
  clearAriaLabel = 'Limpiar fecha',
  className,
}: DatePickerProps) {
  const [open, setOpen] = React.useState(false);
  const selected = parseIsoDate(value);
  const initialRef = selected ?? parseIsoDate(max) ?? new Date();
  const [viewYear, setViewYear] = React.useState(initialRef.getFullYear());
  const [viewMonth, setViewMonth] = React.useState(initialRef.getMonth());

  React.useEffect(() => {
    if (!open) return;
    const base = parseIsoDate(value) ?? parseIsoDate(max) ?? new Date();
    setViewYear(base.getFullYear());
    setViewMonth(base.getMonth());
  }, [open, value, max]);

  const firstDayOfMonth = new Date(viewYear, viewMonth, 1);
  const startOffset = (firstDayOfMonth.getDay() + 6) % 7; // Monday = 0
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const displayValue = formatDisplayDate(value);

  const shiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const minYear = parseIsoDate(min)?.getFullYear() ?? 1990;
  const maxYear = parseIsoDate(max)?.getFullYear() ?? new Date().getFullYear() + 10;
  const years = React.useMemo(() => {
    const start = Math.min(minYear, viewYear);
    const end = Math.max(maxYear, viewYear);
    return Array.from({ length: end - start + 1 }, (_, i) => start + i);
  }, [minYear, maxYear, viewYear]);

  return (
    <div className={cn('flex min-w-0 items-center gap-1.5', className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            disabled={disabled}
            aria-label={ariaLabel}
            aria-labelledby={ariaLabelledBy}
            aria-invalid={ariaInvalid}
            className="h-9 w-full min-w-0 justify-start gap-2 px-3 text-left font-normal"
          >
            <CalendarDays className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className={cn('truncate', !displayValue && 'text-muted-foreground')}>
              {displayValue || placeholder}
            </span>
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-76 p-3">
          <div className="mb-2 flex items-center justify-between gap-1.5">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-7 shrink-0"
              onClick={() => shiftMonth(-1)}
              aria-label="Mes anterior"
            >
              <ChevronLeft className="size-4" />
            </Button>
            <div className="flex min-w-0 flex-1 items-center gap-1.5">
              <Select
                value={String(viewMonth)}
                onValueChange={(nextMonth) => setViewMonth(Number(nextMonth))}
              >
                <SelectTrigger aria-label="Mes" className="h-7 min-w-0 flex-1 px-2 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MONTH_NAMES.map((monthName, idx) => (
                    <SelectItem key={monthName} value={String(idx)}>
                      {monthName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select
                value={String(viewYear)}
                onValueChange={(nextYear) => setViewYear(Number(nextYear))}
              >
                <SelectTrigger aria-label="Año" className="h-7 w-[4.5rem] shrink-0 px-2 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {years.map((yearOption) => (
                    <SelectItem key={yearOption} value={String(yearOption)}>
                      {yearOption}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-7 shrink-0"
              onClick={() => shiftMonth(1)}
              aria-label="Mes siguiente"
            >
              <ChevronRight className="size-4" />
            </Button>
          </div>
          <div className="mb-1 grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground">
            {WEEK_DAYS.map((day) => (
              <span key={day} className="py-1">
                {day}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: startOffset }, (_, index) => (
              <span key={`empty-${index}`} />
            ))}
            {Array.from({ length: daysInMonth }, (_, index) => {
              const day = index + 1;
              const iso = toIsoDate(viewYear, viewMonth, day);
              const isSelected = value === iso;
              const isDisabled = Boolean((min && iso < min) || (max && iso > max));
              return (
                <button
                  key={iso}
                  type="button"
                  disabled={isDisabled}
                  onClick={() => {
                    onChange(iso);
                    setOpen(false);
                  }}
                  className={cn(
                    'inline-flex h-8 w-full items-center justify-center rounded-md text-xs transition-colors motion-reduce:transition-none',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    isSelected
                      ? 'bg-primary font-medium text-primary-foreground'
                      : 'hover:bg-accent hover:text-accent-foreground',
                    isDisabled && 'pointer-events-none opacity-40'
                  )}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </PopoverContent>
      </Popover>
      {clearable && value ? (
        <Button
          type="button"
          variant="outline"
          size="icon"
          disabled={disabled}
          onClick={() => onChange('')}
          aria-label={clearAriaLabel}
          title={clearAriaLabel}
          className="size-9 shrink-0 text-muted-foreground hover:text-foreground"
        >
          <X className="size-4" aria-hidden="true" />
        </Button>
      ) : null}
    </div>
  );
}
