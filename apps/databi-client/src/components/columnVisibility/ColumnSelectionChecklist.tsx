'use client';

import { useId, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { ArrowDown, ArrowUp, GripVertical, SearchX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SearchInput } from '@/components/searchInput';
import { SelectionActionButtons } from '@/components/selectionActionButtons';
import { TableState } from '@/components/tableState';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';

export type SelectionOption = { value: string; label: string };

export interface ColumnSelectionChecklistProps {
  options: SelectionOption[];
  selectedValues: string[];
  onSelectionChange: (values: string[]) => void;
  selectAllLabel: string;
  clearLabel: string;
  ariaLabel: string;
  loadingLabel?: string;
  disabled?: boolean;
  minimumSelectionCount?: number;
  maxColumns: 3 | 5;
  maxHeightClassName?: string;
  fillHeight?: boolean;
  loading?: boolean;
  searchLabel: string;
  searchPlaceholder: string;
  noSearchResultsLabel: string;
  clearSearchLabel: string;
  reorder?: {
    moveUpLabel: (label: string) => string;
    moveDownLabel: (label: string) => string;
    dragLabel: (label: string) => string;
    movedLabel: (label: string, position: number) => string;
    hiddenLabel: string;
    onMove: (value: string, offset: -1 | 1) => void;
    onDrop: (value: string, target: string) => void;
  };
}

const normalizeSearch = (value: string) =>
  value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();

const getChecklistColumns = (maxColumns: 3 | 5) =>
  maxColumns === 3
    ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
    : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5';

type ColumnDrag = {
  pointerId: number;
  bounds: DOMRect;
  startY: number;
  startScroll: number;
  index: number;
  target: number;
  step: number;
  rows: { element: HTMLElement; option: SelectionOption; center: number }[];
};

function SelectionChecklistSkeleton({
  label,
  maxColumns,
  fillHeight = false,
}: {
  label: string;
  maxColumns: 3 | 5;
  fillHeight?: boolean;
}) {
  const columnClasses = getChecklistColumns(maxColumns);
  return (
    <div
      role="status"
      aria-label={label}
      aria-busy="true"
      className={`grid ${fillHeight ? 'min-h-0 flex-1 content-start' : 'max-h-52'} ${columnClasses} gap-1 overflow-hidden`}
    >
      {Array.from({ length: 8 }, (_, index) => (
        <div key={index} className="flex items-center gap-2 rounded px-2 py-1.5">
          <Skeleton className="size-4 shrink-0 rounded-sm" />
          <Skeleton className="h-4 w-12" />
        </div>
      ))}
    </div>
  );
}

export function ColumnSelectionChecklist({
  options,
  selectedValues,
  onSelectionChange,
  selectAllLabel,
  clearLabel,
  ariaLabel,
  loadingLabel = ariaLabel,
  disabled = false,
  minimumSelectionCount = 0,
  maxColumns,
  maxHeightClassName = 'max-h-52 overflow-y-auto',
  fillHeight = false,
  loading = false,
  searchLabel,
  searchPlaceholder,
  noSearchResultsLabel,
  clearSearchLabel,
  reorder,
}: ColumnSelectionChecklistProps) {
  const searchId = useId();
  const [searchQuery, setSearchQuery] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const drag = useRef<ColumnDrag | null>(null);
  const scrollFrame = useRef(0);
  useLayoutEffect(() => () => cancelAnimationFrame(scrollFrame.current), []);
  const previousPositions = useRef<Map<Element, number> | null>(null);
  const moveAnimations = useRef(new WeakMap<Element, Animation>());
  useLayoutEffect(() => {
    const positions = previousPositions.current;
    previousPositions.current = null;
    if (!positions) return;
    for (const [row, top] of positions) {
      if (row.parentElement !== listRef.current) continue;
      moveAnimations.current.get(row)?.cancel();
      const delta = top - row.getBoundingClientRect().top;
      if (delta !== 0) {
        moveAnimations.current.set(row, row.animate(
          [{ transform: `translateY(${delta}px)` }, { transform: 'translateY(0)' }],
          { duration: 180, easing: 'cubic-bezier(0.2, 0, 0, 1)' },
        ));
      }
    }
  }, [options]);
  const beforeMove = (label: string, position: number) => {
    setAnnouncement(reorder?.movedLabel(label, position) ?? '');
    if (!listRef.current || typeof Element.prototype.animate !== 'function' ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    previousPositions.current = new Map(
      Array.from(listRef.current.children, row => [row, row.getBoundingClientRect().top]),
    );
  };
  const selectedValueSet = new Set(selectedValues);
  const allSelected = options.length > 0 && options.every(option => selectedValueSet.has(option.value));
  const normalizedSearchQuery = normalizeSearch(searchQuery.trim());
  const filteredOptions = normalizedSearchQuery
    ? options.filter(option => normalizeSearch(option.label).includes(normalizedSearchQuery))
    : options;
  const columnClasses = reorder ? 'grid-cols-1' : getChecklistColumns(maxColumns);

  const startDrag = (event: PointerEvent<HTMLSpanElement>, option: SelectionOption) => {
    const list = listRef.current;
    if (!list || drag.current || event.button !== 0 || event.pointerType === 'touch') return;
    const elements = Array.from(list.children).filter((child): child is HTMLElement => child instanceof HTMLElement);
    const index = filteredOptions.indexOf(option);
    const row = elements[index];
    if (!row || elements.length < 2) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const bounds = list.getBoundingClientRect();
    const startScroll = list.scrollTop;
    const rows = elements.map((element, i) => {
      moveAnimations.current.get(element)?.cancel();
      const rect = element.getBoundingClientRect();
      return { element, option: filteredOptions[i], center: rect.top + rect.height / 2 - bounds.top + startScroll };
    });
    const gap = elements[1].offsetTop - elements[0].offsetTop - elements[0].offsetHeight;
    drag.current = { pointerId: event.pointerId, bounds, startY: event.clientY, startScroll, index, target: index, step: row.offsetHeight + gap, rows };
    row.dataset.dragging = 'true';
    for (const { element } of rows) {
      if (element !== row) element.dataset.shifting = 'true';
    }
  };

  const previewDrag = (list: HTMLDivElement, active: ColumnDrag, clientY: number) => {
    const { index, rows, startY, startScroll, step } = active;
    const offset = clientY - startY + list.scrollTop - startScroll;
    const center = rows[index].center + offset;
    // Hit-test the original slots so the moving rows do not change the drag thresholds.
    let target = index;
    if (offset < 0) {
      while (target > 0 && center <= rows[target - 1].center) target--;
    } else {
      while (target < rows.length - 1 && center >= rows[target + 1].center) target++;
    }
    const travel = Math.max(rows[0].center, Math.min(rows[rows.length - 1].center, center)) - rows[index].center;
    rows[index].element.style.transform = `translateY(${travel}px)`;
    if (active.target === target) return;
    active.target = target;
    for (let i = 0; i < rows.length; i++) {
      if (i === index) continue;
      const shift = i >= Math.min(index, target) && i <= Math.max(index, target) ? (target < index ? step : -step) : 0;
      rows[i].element.style.transform = shift ? `translateY(${shift}px)` : '';
    }
  };

  const moveDrag = (event: PointerEvent<HTMLSpanElement>) => {
    const active = drag.current;
    const list = listRef.current;
    if (!active || !list || active.pointerId !== event.pointerId) return;
    const { clientX, clientY } = event;
    const { top, bottom, left, right } = active.bounds;
    cancelAnimationFrame(scrollFrame.current);
    previewDrag(list, active, clientY);
    if (clientX < left || clientX > right || clientY < top - 24 || clientY > bottom + 24) return;
    const speed = clientY < top + 24 ? -6 : clientY > bottom - 24 ? 6 : 0;
    if (!speed) return;
    const scroll = () => {
      const previous = list.scrollTop;
      list.scrollTop += speed;
      if (list.scrollTop === previous) return;
      previewDrag(list, active, clientY);
      scrollFrame.current = requestAnimationFrame(scroll);
    };
    scrollFrame.current = requestAnimationFrame(scroll);
  };

  const finishDrag = (event: PointerEvent<HTMLSpanElement>, drop = false) => {
    const active = drag.current;
    if (!active || active.pointerId !== event.pointerId) return;
    const { bounds, index, rows } = active;
    cancelAnimationFrame(scrollFrame.current);
    const inside = event.clientX >= bounds.left && event.clientX <= bounds.right &&
      event.clientY >= bounds.top && event.clientY <= bounds.bottom;
    if (drop && inside && listRef.current) previewDrag(listRef.current, active, event.clientY);
    const source = rows[index].option;
    const target = rows[active.target].option;
    const position = options.findIndex(option => option.value === target.value);
    const moved = drop && inside && reorder && !disabled && source !== target && position >= 0;
    drag.current = null;
    for (const { element } of rows) {
      delete element.dataset.dragging;
      delete element.dataset.shifting;
      element.style.transform = '';
    }
    if (moved) {
      // Commit the preview directly so the next grab hits the new layout, not an animating row.
      setAnnouncement(reorder.movedLabel(source.label, position + 1));
      reorder.onDrop(source.value, target.value);
    }
  };

  return (
    <div className={fillHeight ? 'flex min-h-0 flex-1 flex-col gap-2' : 'space-y-2'}>
      <div className="flex min-w-0 shrink-0 items-end gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <Label htmlFor={searchId}>{searchLabel}</Label>
          <SearchInput
            id={searchId}
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder={searchPlaceholder}
            ariaLabel={searchLabel}
            clearAriaLabel={clearSearchLabel}
            disabled={disabled || loading}
            className="min-w-0 flex-1"
          />
        </div>
        {reorder && <span className="sr-only" role="status">{announcement}</span>}
        <SelectionActionButtons
          selectAllLabel={selectAllLabel}
          clearLabel={clearLabel}
          selectAllDisabled={disabled || loading || allSelected}
          clearDisabled={disabled || loading || selectedValues.length === 0}
          onSelectAll={() => onSelectionChange(options.map(option => option.value))}
          onClear={() => onSelectionChange([])}
        />
      </div>
      {loading ? (
        <SelectionChecklistSkeleton label={loadingLabel} maxColumns={maxColumns} fillHeight={fillHeight} />
      ) : filteredOptions.length === 0 ? (
        <div role="status" className={fillHeight ? 'flex min-h-0 flex-1 items-center justify-center' : undefined}>
          <TableState icon={<SearchX />} text={noSearchResultsLabel} className={fillHeight ? 'min-h-0 py-8' : 'min-h-32'} />
        </div>
      ) : (
        <div
          ref={listRef}
          role="group"
          aria-label={ariaLabel}
          className={`grid ${
            fillHeight ? 'min-h-0 flex-1 content-start overflow-y-auto overscroll-contain pr-1' : maxHeightClassName
          } ${columnClasses} gap-1`}
        >
          {filteredOptions.map(option => {
            const index = reorder ? options.indexOf(option) : -1;
            const checked = selectedValueSet.has(option.value);
            const optionDisabled =
              disabled || (checked && selectedValues.length <= minimumSelectionCount);
            return (
              <div
                key={option.value}
                className={`relative flex min-h-9 min-w-0 items-center gap-1 rounded-md border px-2.5 py-1.5 text-sm font-normal transition-colors motion-reduce:transition-none data-[dragging=true]:z-10 data-[dragging=true]:border-primary/50 data-[dragging=true]:bg-card data-[dragging=true]:shadow-md motion-safe:data-[shifting=true]:transition-transform motion-safe:data-[shifting=true]:duration-150 [@media(pointer:coarse)]:min-h-11 ${
                  checked ? 'border-primary/30 bg-primary/5' : 'border-border hover:bg-muted/40'
                }`}
              >
                {reorder && !disabled && filteredOptions.length > 1 && (
                  <span
                    title={reorder.dragLabel(option.label)}
                    className="inline-flex size-8 shrink-0 cursor-grab touch-none select-none items-center justify-center text-muted-foreground active:cursor-grabbing [@media(pointer:coarse)]:hidden"
                    onPointerDown={event => startDrag(event, option)}
                    onPointerMove={moveDrag}
                    onPointerUp={event => finishDrag(event, true)}
                    onLostPointerCapture={finishDrag}
                  >
                    <GripVertical className="size-4" aria-hidden="true" />
                  </span>
                )}
                <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 self-stretch">
                  <Checkbox
                  checked={checked}
                  disabled={optionDisabled}
                  onChange={event =>
                    onSelectionChange(
                      event.target.checked
                        ? [...selectedValues, option.value]
                        : selectedValues.filter(value => value !== option.value)
                    )
                  }
                  />
                  <span className={`min-w-0 truncate ${reorder && !checked ? 'text-muted-foreground' : ''}`} title={option.label}>{option.label}</span>
                </label>
                {reorder && !checked && <span className="shrink-0 text-xs text-muted-foreground">{reorder.hiddenLabel}</span>}
                {reorder && (
                  <div className="flex shrink-0 items-center">
                    <Button type="button" size="icon" variant="ghost" className="size-8 [@media(pointer:coarse)]:size-11"
                      aria-label={reorder.moveUpLabel(option.label)} disabled={disabled || index === 0}
                      onClick={() => {
                        beforeMove(option.label, index);
                        reorder.onMove(option.value, -1);
                      }}>
                      <ArrowUp aria-hidden="true" />
                    </Button>
                    <Button type="button" size="icon" variant="ghost" className="size-8 [@media(pointer:coarse)]:size-11"
                      aria-label={reorder.moveDownLabel(option.label)} disabled={disabled || index === options.length - 1}
                      onClick={() => {
                        beforeMove(option.label, index + 2);
                        reorder.onMove(option.value, 1);
                      }}>
                      <ArrowDown aria-hidden="true" />
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
