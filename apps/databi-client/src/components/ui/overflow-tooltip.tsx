'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/utils';

const INTERACTIVE_DESCENDANT_SELECTOR = 'button, a, input, select, textarea';

interface Coords {
  left: number;
  top: number;
  placeBelow: boolean;
}

function useFloatingTooltipState(sideOffset = 6, preferredSide: 'top' | 'bottom' = 'top') {
  const tooltipId = React.useId();
  const [open, setOpen] = React.useState(false);
  const [coords, setCoords] = React.useState<Coords | null>(null);

  const close = React.useCallback(() => {
    setOpen(false);
  }, []);

  const showAtElement = React.useCallback(
    (el: HTMLElement | null) => {
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const placeBelow = preferredSide === 'bottom' ? true : rect.top < 48;
      setCoords({
        left: rect.left + rect.width / 2,
        top: placeBelow ? rect.bottom + sideOffset : rect.top - sideOffset,
        placeBelow,
      });
      setOpen(true);
    },
    [preferredSide, sideOffset]
  );

  React.useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    window.addEventListener('scroll', close, { capture: true, passive: true });
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('scroll', close, { capture: true });
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, close]);

  return { tooltipId, open, coords, close, showAtElement };
}

function TooltipPortal({
  open,
  tooltipId,
  coords,
  contentClassName,
  children,
}: {
  open: boolean;
  tooltipId: string;
  coords: Coords | null;
  contentClassName?: string;
  children: React.ReactNode;
}) {
  if (!open || typeof document === 'undefined') return null;
  return createPortal(
    <div
      id={tooltipId}
      role="tooltip"
      data-slot="tooltip-content"
      style={
        coords
          ? {
              position: 'fixed',
              left: `${coords.left}px`,
              top: `${coords.top}px`,
              transform: coords.placeBelow ? 'translate(-50%, 0)' : 'translate(-50%, -100%)',
            }
          : undefined
      }
      className={cn(
        'bg-foreground text-background pointer-events-none z-50 w-fit max-w-[min(32rem,calc(100vw-2rem))] rounded-md px-3 py-1.5 text-xs text-balance whitespace-normal break-words shadow-md',
        contentClassName
      )}
    >
      {children}
    </div>,
    document.body
  );
}

interface OverflowTooltipSpanProps {
  children: React.ReactNode;
  tooltipContent?: React.ReactNode;
  className?: string;
  contentClassName?: string;
  role?: string;
  'aria-label'?: string;
}

/**
 * Lightweight idle-free overflow tooltip trigger.
 * Renders a plain <span> with zero Radix roots, zero portals, and zero duplicated JSX
 * when idle. Only mounts a fixed-position tooltip portal on hover/focus when the
 * element actually overflows horizontally (scrollWidth > clientWidth + 1).
 */
export function OverflowTooltipSpan({
  children,
  tooltipContent,
  className,
  contentClassName,
  role,
  'aria-label': ariaLabel,
}: OverflowTooltipSpanProps) {
  const triggerRef = React.useRef<HTMLSpanElement>(null);
  const { tooltipId, open, coords, close, showAtElement } = useFloatingTooltipState();

  const openIfOverflowing = React.useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    if (el.scrollWidth <= el.clientWidth + 1) {
      close();
      return;
    }
    if (el.querySelector(INTERACTIVE_DESCENDANT_SELECTOR)) {
      return;
    }
    showAtElement(el);
  }, [close, showAtElement]);

  return (
    <>
      <span
        ref={triggerRef}
        role={role}
        aria-label={ariaLabel}
        aria-describedby={open ? tooltipId : undefined}
        onPointerEnter={openIfOverflowing}
        onPointerLeave={close}
        onFocus={openIfOverflowing}
        onBlur={close}
        className={className}
      >
        {children}
      </span>
      <TooltipPortal
        open={open}
        tooltipId={tooltipId}
        coords={coords}
        contentClassName={contentClassName}
      >
        {tooltipContent ?? children}
      </TooltipPortal>
    </>
  );
}

interface HoverTooltipProps {
  content: React.ReactNode;
  children: React.ReactElement<React.HTMLAttributes<HTMLElement>>;
  side?: 'top' | 'bottom';
  sideOffset?: number;
  contentClassName?: string;
  disabled?: boolean;
}

/**
 * Lightweight hover/focus tooltip without Radix root overhead per table row.
 * Clones the single child trigger directly so DOM siblings/flex structure stay unchanged.
 */
export function HoverTooltip({
  content,
  children,
  side = 'top',
  sideOffset = 6,
  contentClassName,
  disabled = false,
}: HoverTooltipProps) {
  const { tooltipId, open, coords, close, showAtElement } = useFloatingTooltipState(
    sideOffset,
    side
  );

  if (disabled || !content) {
    return children;
  }

  const triggerProps = children.props;
  const openTrigger = (event: React.SyntheticEvent<HTMLElement>) => {
    showAtElement(event.currentTarget);
  };

  const enhancedTrigger = React.cloneElement(children, {
    'aria-describedby': open ? tooltipId : triggerProps['aria-describedby'],
    onPointerEnter: (event: React.PointerEvent<HTMLElement>) => {
      openTrigger(event);
      triggerProps.onPointerEnter?.(event);
    },
    onMouseEnter: (event: React.MouseEvent<HTMLElement>) => {
      openTrigger(event);
      triggerProps.onMouseEnter?.(event);
    },
    onPointerLeave: (event: React.PointerEvent<HTMLElement>) => {
      close();
      triggerProps.onPointerLeave?.(event);
    },
    onMouseLeave: (event: React.MouseEvent<HTMLElement>) => {
      close();
      triggerProps.onMouseLeave?.(event);
    },
    onFocus: (event: React.FocusEvent<HTMLElement>) => {
      openTrigger(event);
      triggerProps.onFocus?.(event);
    },
    onBlur: (event: React.FocusEvent<HTMLElement>) => {
      close();
      triggerProps.onBlur?.(event);
    },
  });

  return (
    <>
      {enhancedTrigger}
      <TooltipPortal
        open={open}
        tooltipId={tooltipId}
        coords={coords}
        contentClassName={contentClassName}
      >
        {content}
      </TooltipPortal>
    </>
  );
}
