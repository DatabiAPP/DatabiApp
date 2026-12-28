'use client';

import {
  createContext,
  useCallback,
  useContext,
  useId,
  useMemo,
  useRef,
  type HTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { cn } from '@/lib/utils';

type TabsContextValue = {
  value: string;
  onValueChange: (value: string) => void;
  baseId: string;
  registerTrigger: (value: string, element: HTMLButtonElement | null) => void;
  getTriggerValues: () => string[];
  focusTrigger: (value: string) => void;
};

const TabsContext = createContext<TabsContextValue | null>(null);

function useTabsContext(component: string): TabsContextValue {
  const ctx = useContext(TabsContext);
  if (!ctx) {
    throw new Error(`<${component}> must be used within <Tabs>.`);
  }
  return ctx;
}

interface TabsProps extends HTMLAttributes<HTMLDivElement> {
  value: string;
  onValueChange: (value: string) => void;
  children: ReactNode;
}

function Tabs({ value, onValueChange, className, children, ...props }: TabsProps) {
  const baseId = useId();
  const triggersRef = useRef<Map<string, HTMLButtonElement>>(new Map());
  const orderRef = useRef<string[]>([]);

  const registerTrigger = useCallback((key: string, element: HTMLButtonElement | null) => {
    if (element) {
      triggersRef.current.set(key, element);
      if (!orderRef.current.includes(key)) orderRef.current.push(key);
    } else {
      triggersRef.current.delete(key);
      orderRef.current = orderRef.current.filter(item => item !== key);
    }
  }, []);

  const getTriggerValues = useCallback(
    () => orderRef.current.filter((key) => !triggersRef.current.get(key)?.disabled),
    []
  );

  const focusTrigger = useCallback((key: string) => {
    triggersRef.current.get(key)?.focus();
  }, []);

  const contextValue = useMemo<TabsContextValue>(
    () => ({ value, onValueChange, baseId, registerTrigger, getTriggerValues, focusTrigger }),
    [value, onValueChange, baseId, registerTrigger, getTriggerValues, focusTrigger]
  );

  return (
    <TabsContext.Provider value={contextValue}>
      <div data-slot="tabs" className={cn('flex flex-col gap-4', className)} {...props}>
        {children}
      </div>
    </TabsContext.Provider>
  );
}

interface TabsListProps extends HTMLAttributes<HTMLDivElement> {
  'aria-label': string;
}

function TabsList({ className, ...props }: TabsListProps) {
  return (
    <div
      data-slot="tabs-list"
      role="tablist"
      className={cn(
        'flex flex-nowrap gap-2 overflow-x-auto border-b [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
        className
      )}
      {...props}
    />
  );
}

interface TabsTriggerProps extends Omit<HTMLAttributes<HTMLButtonElement>, 'onClick'> {
  value: string;
  disabled?: boolean;
}

function TabsTrigger({ value, disabled, className, onKeyDown, children, ...props }: TabsTriggerProps) {
  const { value: activeValue, onValueChange, baseId, registerTrigger, getTriggerValues, focusTrigger } =
    useTabsContext('TabsTrigger');
  const active = activeValue === value;

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    onKeyDown?.(event);
    if (event.defaultPrevented) return;
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    const values = getTriggerValues();
    if (!values.length) return;
    event.preventDefault();
    const index = values.indexOf(value);
    const next =
      event.key === 'Home'
        ? values[0]
        : event.key === 'End'
          ? values[values.length - 1]
          : event.key === 'ArrowRight'
            ? values[(index + 1) % values.length]
            : values[(index - 1 + values.length) % values.length];
    if (next) {
      onValueChange(next);
      focusTrigger(next);
    }
  };

  const refCallback = useCallback(
    (element: HTMLButtonElement | null) => {
      registerTrigger(value, element);
    },
    [registerTrigger, value]
  );

  return (
    <button
      ref={refCallback}
      type="button"
      data-slot="tabs-trigger"
      data-state={active ? 'active' : 'inactive'}
      role="tab"
      id={`${baseId}-${value}`}
      aria-controls={`${baseId}-${value}-panel`}
      aria-selected={active}
      tabIndex={active ? 0 : -1}
      disabled={disabled}
      onClick={() => onValueChange(value)}
      onKeyDown={handleKeyDown}
      className={cn(
        'shrink-0 whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition-colors duration-180 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 motion-reduce:transition-none',
        active
          ? 'border-primary text-primary'
          : 'border-transparent text-muted-foreground hover:text-foreground',
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

interface TabsContentProps extends HTMLAttributes<HTMLDivElement> {
  value: string;
  forceMount?: boolean;
}

function TabsContent({ value, forceMount = false, className, children, ...props }: TabsContentProps) {
  const { value: activeValue, baseId } = useTabsContext('TabsContent');
  const active = activeValue === value;

  if (!active && !forceMount) return null;

  return (
    <div
      data-slot="tabs-content"
      data-state={active ? 'active' : 'inactive'}
      role="tabpanel"
      id={`${baseId}-${value}-panel`}
      aria-labelledby={`${baseId}-${value}`}
      hidden={!active}
      className={cn(
        'data-[state=active]:animate-in data-[state=active]:fade-in-0 data-[state=active]:duration-180 motion-reduce:data-[state=active]:duration-100 focus-visible:outline-none',
        !active && 'hidden',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export { Tabs, TabsList, TabsTrigger, TabsContent };
