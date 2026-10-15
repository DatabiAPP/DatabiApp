'use client';

import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { Plus } from 'lucide-react';
import { ActionButton } from '@/components/ui/action-button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

interface FieldAddControlProps {
  children: ReactNode;
  addLabel: string;
  buttonText?: string;
  showIcon?: boolean;
  onAdd: () => void;
  disabled?: boolean;
}

export default function FieldAddControl({
  children,
  addLabel,
  buttonText,
  showIcon = true,
  onAdd,
  disabled,
}: FieldAddControlProps) {
  return (
    <div className="flex items-center gap-2">
      <div className="min-w-0 flex-1">{children}</div>
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="flex shrink-0">
            <ActionButton
              type="button"
              variant="outline"
              color="primary"
              icon={showIcon ? <Plus /> : undefined}
              aria-label={addLabel}
              disabled={disabled}
              onClick={onAdd}
            >
              {buttonText}
            </ActionButton>
          </span>
        </TooltipTrigger>
        <TooltipContent>{addLabel}</TooltipContent>
      </Tooltip>
    </div>
  );
}

interface SearchableFieldAddControlProps {
  options: { key: string; name: string }[];
  ariaLabel: string;
  addLabel: string;
  onAdd: (key: string) => void;
  disabled?: boolean;
}

export const SearchableFieldAddControl = ({
  options,
  ariaLabel,
  addLabel,
  onAdd,
  disabled = false,
}: SearchableFieldAddControlProps) => {
  const listboxId = useId();
  const [search, setSearch] = useState('');
  const [pendingKey, setPendingKey] = useState('');
  const [activeIndex, setActiveIndex] = useState(-1);
  const [open, setOpen] = useState(false);
  const listboxRef = useRef<HTMLDivElement>(null);
  const scrollbarPointerActive = useRef(false);
  const normalizedSearch = search.trim().toLocaleLowerCase();
  const matchingOptions = options.filter((option) =>
    option.name.toLocaleLowerCase().includes(normalizedSearch)
  );
  const selectedKey = matchingOptions.some((option) => option.key === pendingKey)
    ? pendingKey
    : '';
  const controlDisabled = disabled || options.length === 0;

  useEffect(() => {
    if (activeIndex < 0) return;
    listboxRef.current?.children.item(activeIndex)?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  useEffect(() => {
    if (!open) return;
    const releaseScrollbarPointer = () => {
      scrollbarPointerActive.current = false;
    };
    window.addEventListener('pointerup', releaseScrollbarPointer, true);
    window.addEventListener('pointercancel', releaseScrollbarPointer, true);
    return () => {
      window.removeEventListener('pointerup', releaseScrollbarPointer, true);
      window.removeEventListener('pointercancel', releaseScrollbarPointer, true);
    };
  }, [open]);

  const keepScrollbarInteraction: NonNullable<ComponentProps<typeof PopoverContent>['onInteractOutside']> = (event) => {
    const bounds = listboxRef.current?.getBoundingClientRect();
    const { originalEvent } = event.detail;
    if (!('clientX' in originalEvent) || !('clientY' in originalEvent)) return;
    const { clientX, clientY } = originalEvent;
    if (
      bounds &&
      clientX >= bounds.left && clientX <= bounds.right &&
      clientY >= bounds.top && clientY <= bounds.bottom
    ) {
      scrollbarPointerActive.current = true;
      event.preventDefault();
    }
  };

  const add = (key = selectedKey) => {
    if (!key || disabled) return;
    onAdd(key);
    setSearch('');
    setPendingKey('');
    setActiveIndex(-1);
    setOpen(false);
  };

  return (
    <FieldAddControl
      addLabel={addLabel}
      buttonText={addLabel}
      onAdd={() => add()}
      disabled={controlDisabled || !selectedKey}
    >
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverAnchor asChild>
          <div className="w-full min-w-0">
            <Input
              role="combobox"
              aria-label={ariaLabel}
              aria-autocomplete="list"
              aria-expanded={open}
              aria-controls={listboxId}
              aria-activedescendant={activeIndex >= 0 ? `${listboxId}-${activeIndex}` : undefined}
              placeholder={ariaLabel}
              value={search}
              disabled={controlDisabled}
              onClick={() => setOpen(true)}
              onChange={(event) => {
                setSearch(event.target.value);
                setPendingKey('');
                setActiveIndex(-1);
                setOpen(true);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  event.stopPropagation();
                  add();
                } else if (event.key === 'Escape') {
                  setOpen(false);
                  setPendingKey('');
                  setActiveIndex(-1);
                } else if (
                  (event.key === 'ArrowDown' || event.key === 'ArrowUp') &&
                  matchingOptions.length > 0
                ) {
                  event.preventDefault();
                  const direction = event.key === 'ArrowDown' ? 1 : -1;
                  const nextIndex =
                    activeIndex === -1
                      ? direction === 1
                        ? 0
                        : matchingOptions.length - 1
                      : (activeIndex + direction + matchingOptions.length) %
                        matchingOptions.length;
                  setActiveIndex(nextIndex);
                  setPendingKey(matchingOptions[nextIndex].key);
                  setOpen(true);
                }
              }}
            />
          </div>
        </PopoverAnchor>
        <PopoverContent
          align="start"
          className="w-[var(--radix-popover-trigger-width)] p-0"
          onOpenAutoFocus={(event) => event.preventDefault()}
          onPointerDownOutside={keepScrollbarInteraction}
          onInteractOutside={keepScrollbarInteraction}
          onFocusOutside={(event) => {
            if (scrollbarPointerActive.current) event.preventDefault();
          }}
        >
          <div
            ref={listboxRef}
            id={listboxId}
            role="listbox"
            aria-label={ariaLabel}
            onWheel={(event) => event.stopPropagation()}
            onTouchMove={(event) => event.stopPropagation()}
            className="overflow-x-hidden overflow-y-auto overscroll-contain p-1"
            style={{
              maxHeight: 'min(13rem, var(--radix-popover-content-available-height, 13rem))',
              overflowY: 'auto',
              overscrollBehaviorY: 'contain',
              touchAction: 'pan-y',
            }}
          >
            {matchingOptions.map((option, index) => (
              <button
                key={option.key}
                id={`${listboxId}-${index}`}
                type="button"
                role="option"
                aria-selected={option.key === selectedKey}
                onClick={() => add(option.key)}
                className={`relative flex w-full cursor-pointer select-none items-center rounded-sm px-2 py-1.5 text-left text-sm outline-none hover:bg-accent hover:text-accent-foreground ${
                  option.key === selectedKey ? 'bg-accent text-accent-foreground' : ''
                }`}
              >
                {option.name}
              </button>
            ))}
          </div>
        </PopoverContent>
      </Popover>
    </FieldAddControl>
  );
};
