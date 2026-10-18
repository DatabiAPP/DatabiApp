'use client';

import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

interface ColumnSizingState {
  fitted: boolean;
  onFittedChange: (fitted: boolean) => void;
}

const DataViewerContext = createContext<ColumnSizingState | null>(null);

export function DataViewerProvider({ children }: { children: ReactNode }) {
  const [fitted, setFitted] = useState(true);
  const value = useMemo(() => ({ fitted, onFittedChange: setFitted }), [fitted]);

  return <DataViewerContext.Provider value={value}>{children}</DataViewerContext.Provider>;
}

export function useColumnSizing() {
  return useContext(DataViewerContext);
}
