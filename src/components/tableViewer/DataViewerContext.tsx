'use client';

import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

interface ColumnSizingState {
  fitted: boolean;
  onFittedChange: (fitted: boolean) => void;
  stickyActionColumn: boolean;
  onStickyActionColumnChange: (sticky: boolean) => void;
}

const DataViewerContext = createContext<ColumnSizingState | null>(null);

export function DataViewerProvider({ children, defaultFitted = true }: { children: ReactNode; defaultFitted?: boolean }) {
  const [fitted, setFitted] = useState(defaultFitted);
  const [stickyActionColumn, setStickyActionColumn] = useState(true);
  const value = useMemo(() => ({
    fitted,
    onFittedChange: setFitted,
    stickyActionColumn,
    onStickyActionColumnChange: setStickyActionColumn,
  }), [fitted, stickyActionColumn]);

  return <DataViewerContext.Provider value={value}>{children}</DataViewerContext.Provider>;
}

export function useColumnSizing() {
  return useContext(DataViewerContext);
}
