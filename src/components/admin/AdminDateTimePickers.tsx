import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronLeft, ChevronRight, Clock } from 'lucide-react';

const GAP = 6;
const VIEWPORT_PAD = 8;

function usePortalPosition(
  open: boolean,
  triggerRef: React.RefObject<HTMLButtonElement | null>,
  panelRef: React.RefObject<HTMLDivElement | null>,
  panelWidth: number,
  panelHeight: number
) {
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);

  const compute = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const w = panelRef.current?.offsetWidth || panelWidth;
    const h = panelRef.current?.offsetHeight || panelHeight;

    const spaceBelow = window.innerHeight - rect.bottom - VIEWPORT_PAD;
    const spaceAbove = rect.top - VIEWPORT_PAD;
    const flipUp = spaceBelow < h + GAP && spaceAbove > spaceBelow;

    const top = flipUp
      ? Math.max(VIEWPORT_PAD, rect.top - h - GAP)
      : Math.min(window.innerHeight - h - VIEWPORT_PAD, rect.bottom + GAP);

    let left = rect.left;
    if (left + w > window.innerWidth - VIEWPORT_PAD) {
      left = window.innerWidth - w - VIEWPORT_PAD;
    }
    if (left < VIEWPORT_PAD) left = VIEWPORT_PAD;

    setCoords({ top, left });
  }, [triggerRef, panelRef, panelWidth, panelHeight]);

  useLayoutEffect(() => {
    if (!open) {
      setCoords(null);
      return;
    }
    compute();
    const raf = window.requestAnimationFrame(compute);
    return () => window.cancelAnimationFrame(raf);
  }, [open, compute]);

  useEffect(() => {
    if (!open) return;
    const onChange = () => compute();
    window.addEventListener('scroll', onChange, true);
    window.addEventListener('resize', onChange);
    return () => {
      window.removeEventListener('scroll', onChange, true);
      window.removeEventListener('resize', onChange);
    };
  }, [open, compute]);

  return coords;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const DAY_HEADERS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

function toIsoDate(year: number, monthIdx: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(monthIdx + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function formatReadableDate(iso: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-AU', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export interface AdminDatePickerProps {
  value: string; // YYYY-MM-DD
  onChange: (isoDate: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  disabled?: boolean;
}

export const AdminDatePicker: React.FC<AdminDatePickerProps> = ({
  value,
  onChange,
  placeholder = 'Select date',
  ariaLabel = 'Select date',
  disabled = false,
}) => {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const coords = usePortalPosition(open, triggerRef, panelRef, 288, 320);

  const today = new Date();
  const initialDate = value && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(Number(value.slice(0, 4)), Number(value.slice(5, 7)) - 1, 1)
    : new Date(today.getFullYear(), today.getMonth(), 1);

  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const firstDayOffset = (new Date(viewYear, viewMonth, 1).getDay() + 6) % 7; // Mon=0
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const todayIso = toIsoDate(today.getFullYear(), today.getMonth(), today.getDate());

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className={`w-full h-10 px-3 rounded-lg border text-left text-sm flex items-center justify-between gap-2 transition-colors ${
          disabled
            ? 'bg-slate-50 border-slate-200 text-slate-400 cursor-not-allowed'
            : open
            ? 'bg-white border-teal-600 ring-2 ring-teal-600/15 text-slate-900 cursor-pointer'
            : 'bg-white border-slate-200 hover:border-slate-300 text-slate-900 cursor-pointer'
        }`}
      >
        <span className={`truncate admin-num ${value ? 'text-slate-900' : 'text-slate-400'}`}>
          {value ? formatReadableDate(value) : placeholder}
        </span>
        <Calendar className="w-4 h-4 text-slate-400 flex-shrink-0" />
      </button>

      {open &&
        createPortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-label={ariaLabel}
            style={{
              position: 'fixed',
              top: coords ? `${coords.top}px` : '-9999px',
              left: coords ? `${coords.left}px` : '-9999px',
              width: '288px',
              visibility: coords ? 'visible' : 'hidden',
              zIndex: 85,
            }}
            className="rounded-2xl border border-slate-200 bg-white shadow-[0_14px_36px_rgba(15,23,42,0.16)] p-3.5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={prevMonth}
                aria-label="Previous month"
                className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-600 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="text-sm font-semibold text-slate-900">
                {MONTH_NAMES[viewMonth]} {viewYear}
              </div>
              <button
                type="button"
                onClick={nextMonth}
                aria-label="Next month"
                className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-600 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center">
              {DAY_HEADERS.map((h) => (
                <div key={h} className="text-[11px] font-medium text-slate-400 py-1">
                  {h}
                </div>
              ))}
              {Array.from({ length: firstDayOffset }).map((_, idx) => (
                <div key={`pad-${idx}`} />
              ))}
              {Array.from({ length: daysInMonth }).map((_, idx) => {
                const day = idx + 1;
                const iso = toIsoDate(viewYear, viewMonth, day);
                const isSelected = iso === value;
                const isToday = iso === todayIso;
                return (
                  <button
                    key={iso}
                    type="button"
                    onClick={() => {
                      onChange(iso);
                      setOpen(false);
                      triggerRef.current?.focus();
                    }}
                    className={`w-8 h-8 mx-auto rounded-full text-xs font-medium admin-num transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-teal-700 text-white shadow-xs'
                        : isToday
                        ? 'bg-teal-50 text-teal-800 ring-1 ring-teal-300 hover:bg-teal-100'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {day}
                  </button>
                );
              })}
            </div>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => {
                  setViewYear(today.getFullYear());
                  setViewMonth(today.getMonth());
                  onChange(todayIso);
                  setOpen(false);
                }}
                className="font-medium text-teal-700 hover:underline cursor-pointer"
              >
                Today
              </button>
              {value && (
                <button
                  type="button"
                  onClick={() => {
                    onChange('');
                    setOpen(false);
                  }}
                  className="text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

function parseTime24(value: string): { hour12: number; minute: number; period: 'AM' | 'PM' } {
  const [hhRaw, mmRaw] = (value || '09:00').split(':').map(Number);
  const hh = Number.isFinite(hhRaw) ? Math.min(23, Math.max(0, hhRaw)) : 9;
  const mm = Number.isFinite(mmRaw) ? Math.min(59, Math.max(0, mmRaw)) : 0;
  const period: 'AM' | 'PM' = hh >= 12 ? 'PM' : 'AM';
  const hour12 = hh % 12 === 0 ? 12 : hh % 12;
  return { hour12, minute: mm, period };
}

function toTime24(hour12: number, minute: number, period: 'AM' | 'PM'): string {
  let hh = hour12 % 12;
  if (period === 'PM') hh += 12;
  return `${String(hh).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function formatReadableTime(value: string): string {
  if (!value) return '';
  const { hour12, minute, period } = parseTime24(value);
  return `${hour12}:${String(minute).padStart(2, '0')} ${period}`;
}

export interface AdminTimePickerProps {
  value: string; // HH:mm (24h)
  onChange: (hhmm: string) => void;
  ariaLabel?: string;
  disabled?: boolean;
}

const HOURS_12 = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const MINUTES_STEP = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

export const AdminTimePicker: React.FC<AdminTimePickerProps> = ({
  value,
  onChange,
  ariaLabel = 'Select time',
  disabled = false,
}) => {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const coords = usePortalPosition(open, triggerRef, panelRef, 232, 240);

  const parsed = parseTime24(value);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className={`w-full h-10 px-3 rounded-lg border text-left text-sm flex items-center justify-between gap-2 transition-colors ${
          disabled
            ? 'bg-slate-50 border-slate-200 text-slate-400 cursor-not-allowed'
            : open
            ? 'bg-white border-teal-600 ring-2 ring-teal-600/15 text-slate-900 cursor-pointer'
            : 'bg-white border-slate-200 hover:border-slate-300 text-slate-900 cursor-pointer'
        }`}
      >
        <span className="admin-num font-medium text-slate-900">{formatReadableTime(value)}</span>
        <Clock className="w-4 h-4 text-slate-400 flex-shrink-0" />
      </button>

      {open &&
        createPortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-label={ariaLabel}
            style={{
              position: 'fixed',
              top: coords ? `${coords.top}px` : '-9999px',
              left: coords ? `${coords.left}px` : '-9999px',
              width: '232px',
              visibility: coords ? 'visible' : 'hidden',
              zIndex: 85,
            }}
            className="rounded-2xl border border-slate-200 bg-white shadow-[0_14px_36px_rgba(15,23,42,0.16)] p-2.5 space-y-2"
          >
            <div className="grid grid-cols-3 gap-1.5 text-center text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              <span>Hr</span>
              <span>Min</span>
              <span>Period</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 h-44">
              {/* Hours */}
              <div className="overflow-y-auto admin-scroll space-y-0.5 pr-0.5">
                {HOURS_12.map((h) => {
                  const selected = parsed.hour12 === h;
                  return (
                    <button
                      key={h}
                      type="button"
                      onClick={() => onChange(toTime24(h, parsed.minute, parsed.period))}
                      className={`w-full py-1.5 rounded-lg text-xs font-medium admin-num transition-colors cursor-pointer ${
                        selected ? 'bg-teal-700 text-white' : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {String(h).padStart(2, '0')}
                    </button>
                  );
                })}
              </div>

              {/* Minutes */}
              <div className="overflow-y-auto admin-scroll space-y-0.5 pr-0.5">
                {MINUTES_STEP.map((m) => {
                  const selected = parsed.minute === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => onChange(toTime24(parsed.hour12, m, parsed.period))}
                      className={`w-full py-1.5 rounded-lg text-xs font-medium admin-num transition-colors cursor-pointer ${
                        selected ? 'bg-teal-700 text-white' : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {String(m).padStart(2, '0')}
                    </button>
                  );
                })}
              </div>

              {/* AM / PM */}
              <div className="space-y-1">
                {(['AM', 'PM'] as const).map((p) => {
                  const selected = parsed.period === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => onChange(toTime24(parsed.hour12, parsed.minute, p))}
                      className={`w-full py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        selected ? 'bg-teal-700 text-white' : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {p}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-1.5 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  triggerRef.current?.focus();
                }}
                className="px-3 py-1 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
