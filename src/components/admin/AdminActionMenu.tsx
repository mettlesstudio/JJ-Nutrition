import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MoreVertical } from 'lucide-react';
import { CircularSpinner } from './AdminLoading';

export interface AdminActionMenuItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  disabled?: boolean;
  danger?: boolean;
  dividerBefore?: boolean;
  href?: string;
  onSelect?: () => void;
}

interface AdminActionMenuProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: AdminActionMenuItem[];
  triggerLabel: string;
  busy?: boolean;
  busyLabel?: string;
  align?: 'right' | 'left';
  menuWidth?: number;
}

const GAP = 6;
const VIEWPORT_PAD = 8;

export const AdminActionMenu: React.FC<AdminActionMenuProps> = ({
  open,
  onOpenChange,
  items,
  triggerLabel,
  busy = false,
  busyLabel,
  align = 'right',
  menuWidth = 184,
}) => {
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState<{ top: number; left: number; placement: 'bottom' | 'top' } | null>(null);

  const computePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const menuEl = menuRef.current;
    const measuredHeight = menuEl?.offsetHeight || Math.max(items.length * 36 + 12, 120);
    const measuredWidth = menuEl?.offsetWidth || menuWidth;

    const spaceBelow = window.innerHeight - rect.bottom - VIEWPORT_PAD;
    const spaceAbove = rect.top - VIEWPORT_PAD;
    const shouldFlipUp = spaceBelow < measuredHeight + GAP && spaceAbove > spaceBelow;

    let top = shouldFlipUp
      ? Math.max(VIEWPORT_PAD, rect.top - measuredHeight - GAP)
      : Math.min(window.innerHeight - measuredHeight - VIEWPORT_PAD, rect.bottom + GAP);

    let left = align === 'right' ? rect.right - measuredWidth : rect.left;
    if (left + measuredWidth > window.innerWidth - VIEWPORT_PAD) {
      left = window.innerWidth - measuredWidth - VIEWPORT_PAD;
    }
    if (left < VIEWPORT_PAD) {
      left = VIEWPORT_PAD;
    }

    setCoords({ top, left, placement: shouldFlipUp ? 'top' : 'bottom' });
  }, [align, items.length, menuWidth]);

  useLayoutEffect(() => {
    if (!open) {
      setCoords(null);
      return;
    }
    computePosition();
    const raf = window.requestAnimationFrame(computePosition);
    return () => window.cancelAnimationFrame(raf);
  }, [open, computePosition]);

  useEffect(() => {
    if (!open) return;

    const handleScrollOrResize = () => {
      computePosition();
    };
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      onOpenChange(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onOpenChange(false);
        triggerRef.current?.focus();
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
        const menuEl = menuRef.current;
        if (!menuEl) return;
        const focusable = Array.from(
          menuEl.querySelectorAll<HTMLElement>('button:not([disabled]), a[href]')
        );
        if (focusable.length === 0) return;
        e.preventDefault();
        const currentIdx = focusable.indexOf(document.activeElement as HTMLElement);
        let nextIdx = 0;
        if (e.key === 'Home') nextIdx = 0;
        else if (e.key === 'End') nextIdx = focusable.length - 1;
        else if (e.key === 'ArrowDown') nextIdx = (currentIdx + 1) % focusable.length;
        else nextIdx = (currentIdx - 1 + focusable.length) % focusable.length;
        focusable[nextIdx]?.focus();
      }
    };

    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onOpenChange, computePosition]);

  // Focus first enabled item when menu opens via keyboard/click
  useEffect(() => {
    if (!open || !coords) return;
    const first = menuRef.current?.querySelector<HTMLElement>('button:not([disabled]), a[href]');
    first?.focus({ preventScroll: true });
  }, [open, Boolean(coords)]);

  if (busy) {
    return (
      <span
        className="inline-flex items-center justify-center w-7 h-7 flex-shrink-0"
        aria-label={busyLabel || 'Working...'}
      >
        <CircularSpinner size="sm" className="text-teal-700" />
      </span>
    );
  }

  return (
    <div className="relative flex-shrink-0">
      <button
        ref={triggerRef}
        type="button"
        aria-label={triggerLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          onOpenChange(!open);
        }}
        className={`p-1.5 rounded-md transition-colors cursor-pointer ${
          open
            ? 'bg-slate-100 text-slate-800'
            : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
        }`}
      >
        <MoreVertical className="w-4 h-4" />
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={triggerLabel}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              top: coords ? `${coords.top}px` : '-9999px',
              left: coords ? `${coords.left}px` : '-9999px',
              width: `${menuWidth}px`,
              visibility: coords ? 'visible' : 'hidden',
              zIndex: 80,
            }}
            className="rounded-lg border border-slate-200 bg-white shadow-[0_10px_28px_rgba(15,23,42,0.14)] py-1"
          >
            {items.map((item) => (
              <React.Fragment key={item.id}>
                {item.dividerBefore && <div className="my-1 border-t border-slate-100" />}
                {item.href && !item.disabled ? (
                  <a
                    role="menuitem"
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenChange(false);
                      item.onSelect?.();
                    }}
                    className="w-full px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-50 focus:bg-slate-50 focus:outline-none flex items-center gap-2 cursor-pointer"
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    role="menuitem"
                    disabled={item.disabled}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (item.disabled) return;
                      onOpenChange(false);
                      item.onSelect?.();
                    }}
                    className={`w-full px-3 py-1.5 text-left text-xs flex items-center gap-2 focus:outline-none transition-colors ${
                      item.disabled
                        ? 'text-slate-300 cursor-not-allowed'
                        : item.danger
                        ? 'text-rose-600 hover:bg-rose-50 focus:bg-rose-50 cursor-pointer'
                        : 'text-slate-700 hover:bg-slate-50 focus:bg-slate-50 cursor-pointer'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                )}
              </React.Fragment>
            ))}
          </div>,
          document.body
        )}
    </div>
  );
};
