'use client';

import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import {
  WEEKDAYS,
  WEEKDAY_SHORT,
  fromIso,
  isoDayOfWeek,
  toIso,
  todayIso,
  weekDates,
} from '@/lib/weekdays';
import { buttonClass } from './ui';

/* Dates are handled as YYYY-MM-DD strings throughout, never as Date objects in
   UTC -- see lib/weekdays.ts for why. */

/** The Monday-based grid for a month, padded with the surrounding days so every
 *  row is a real week. That padding is what lets a whole week highlight as a
 *  row instead of breaking at the month boundary. */
function monthGrid(year: number, month: number) {
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const lead = isoDayOfWeek(toIso(new Date(year, month, 1))) - 1;

  // Start on the Monday of the week containing the 1st, then walk forward until
  // the month is covered and the last row is full.
  const total = Math.ceil((lead + daysInMonth) / 7) * 7;

  return Array.from({ length: total }, (_, i) => {
    const d = new Date(year, month, 1 - lead + i);
    return {
      date: toIso(d),
      day: d.getDate(),
      inMonth: d.getMonth() === month && d.getFullYear() === year,
    };
  });
}

function weekOf(value: string) {
  const days = weekDates(value);
  return { start: days[0], end: days[6] };
}

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function pretty(value: string) {
  const d = fromIso(value);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

/** The month a YYYY-MM-DD string sits in, for the calendar cursor. */
function monthOf(value: string) {
  const d = fromIso(value);
  return { y: d.getFullYear(), m: d.getMonth() };
}

/**
 * Schedules a programme. The coach picks a day from a year-spanning calendar;
 * a toggle turns that day into a weekly repeat instead of a one-off.
 *
 * Emits the two mutually exclusive columns the schema expects:
 *   scheduled_date  the exact day      (repeat off)
 *   day_of_week     every such weekday (repeat on)
 */
export function CalendarPicker({
  defaultDate,
  defaultDayOfWeek,
}: {
  defaultDate?: string | null;
  defaultDayOfWeek?: number | null;
}) {
  const [selected, setSelected] = useState<string | null>(defaultDate ?? null);
  const [repeat, setRepeat] = useState(defaultDayOfWeek != null);
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(() => monthOf(defaultDate ?? todayIso()));
  const popover = useRef<HTMLDivElement>(null);

  // A calendar that cannot be dismissed by clicking away or pressing Escape
  // traps the coach mid-form.
  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (popover.current && !popover.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const today = todayIso();
  const cells = monthGrid(cursor.y, cursor.m);
  const week = selected ? weekOf(selected) : null;
  const selectedDow = selected ? isoDayOfWeek(selected) : (defaultDayOfWeek ?? null);

  function shiftMonth(delta: number) {
    setCursor(({ y, m }) => {
      const next = new Date(y, m + delta, 1);
      return { y: next.getFullYear(), m: next.getMonth() };
    });
  }

  let summary = 'No date set — available any time';
  if (selected && repeat && selectedDow) summary = `Every ${WEEKDAYS[selectedDow]}`;
  else if (selected) summary = pretty(selected);
  else if (repeat && defaultDayOfWeek) summary = `Every ${WEEKDAYS[defaultDayOfWeek]}`;

  return (
    <div>
      {/* What the server action reads. Exactly one is ever non-empty. */}
      <input type="hidden" name="scheduled_date" value={!repeat && selected ? selected : ''} />
      <input
        type="hidden"
        name="day_of_week"
        value={repeat && selectedDow ? String(selectedDow) : ''}
      />

      <span className="mb-1.5 block text-xs font-medium text-muted-foreground">Schedule</span>

      <div className="relative">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="flex w-full items-center gap-2.5 rounded-xl border border-input bg-background px-3.5 py-2.5 text-left text-sm transition hover:border-ring"
        >
          <CalendarDays size={16} className="shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1 truncate">{summary}</span>
          {selected ? (
            <span
              role="button"
              tabIndex={0}
              aria-label="Clear date"
              onClick={(e) => {
                e.stopPropagation();
                setSelected(null);
                setRepeat(false);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.stopPropagation();
                  setSelected(null);
                  setRepeat(false);
                }
              }}
              className="rounded p-0.5 text-muted-foreground transition hover:text-foreground"
            >
              <X size={14} />
            </span>
          ) : null}
        </button>

        {open ? (
          <div
            ref={popover}
            className="absolute left-0 top-full z-20 mt-2 w-[min(20rem,calc(100vw-2rem))] rounded-2xl border border-border bg-popover p-3 shadow-lg"
          >
            <div className="mb-2 flex items-center justify-between">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                aria-label="Previous month"
                className="rounded-lg p-1.5 text-muted-foreground transition hover:bg-secondary hover:text-foreground"
              >
                <ChevronLeft size={16} />
              </button>
              <span className="text-sm font-semibold">
                {MONTHS[cursor.m]} {cursor.y}
              </span>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                aria-label="Next month"
                className="rounded-lg p-1.5 text-muted-foreground transition hover:bg-secondary hover:text-foreground"
              >
                <ChevronRight size={16} />
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center">
              {WEEKDAY_SHORT.slice(1).map((d) => (
                <span key={d} className="py-1 text-[11px] font-medium text-muted-foreground">
                  {d}
                </span>
              ))}

              {cells.map((cell) => {
                const isSelected = cell.date === selected;
                const inWeek = week && cell.date >= week.start && cell.date <= week.end;
                const isToday = cell.date === today;

                return (
                  <button
                    key={cell.date}
                    type="button"
                    onClick={() => {
                      setSelected(cell.date);
                      setCursor(monthOf(cell.date));
                    }}
                    aria-pressed={isSelected}
                    className={[
                      'tabular relative aspect-square rounded-lg text-sm transition',
                      isSelected
                        ? 'bg-brand font-semibold text-brand-foreground'
                        : inWeek
                          ? 'bg-accent text-accent-foreground'
                          : 'hover:bg-secondary',
                      cell.inMonth ? '' : 'text-muted-foreground/50',
                    ].join(' ')}
                  >
                    {cell.day}
                    {isToday && !isSelected ? (
                      <span className="absolute inset-x-0 bottom-1 mx-auto size-1 rounded-full bg-brand" />
                    ) : null}
                  </button>
                );
              })}
            </div>

            {week ? (
              <p className="mt-2 border-t border-border pt-2 text-center text-xs text-muted-foreground">
                Week of {pretty(week.start)} – {pretty(week.end)}
              </p>
            ) : null}

            <div className="mt-2 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelected(today);
                  setCursor(monthOf(today));
                }}
                className={buttonClass('secondary', 'sm') + ' flex-1'}
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className={buttonClass('primary', 'sm') + ' flex-1'}
              >
                Done
              </button>
            </div>
          </div>
        ) : null}
      </div>

      <label className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
        <input
          type="checkbox"
          checked={repeat}
          onChange={(e) => setRepeat(e.target.checked)}
          disabled={!selected && defaultDayOfWeek == null}
          className="size-3.5 rounded border-input accent-[var(--brand)]"
        />
        Repeat every {selectedDow ? WEEKDAYS[selectedDow] : 'week'}
      </label>
    </div>
  );
}
