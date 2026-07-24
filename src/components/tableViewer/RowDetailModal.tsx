'use client';

import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { getLocaleTexts } from '@/i18n';
import type { TableColumn } from '@/types/tableViewer';
import type { VirtualParam } from '@ikxvxn/databi-sharedtypes';

type Tab = 'general' | 'params';

export interface RowDetailModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  row: Record<string, unknown> | null;
  columns: TableColumn[];
  virtualParams: VirtualParam[];
}

function formatValue(value: unknown): string {
  if (value === null || value === undefined) return '-';
  if (typeof value === 'boolean') return value ? 'Si' : 'No';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

export function RowDetailModal({
  open,
  onOpenChange,
  row,
  columns,
  virtualParams,
}: RowDetailModalProps) {
  const [activeTab, setActiveTab] = useState<Tab>('general');
  const locale = getLocaleTexts();
  const pageTexts = locale.pages.dataViewer;

  useEffect(() => {
    if (!open) setActiveTab('general');
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto overflow-x-hidden w-[95vw] sm:w-full general-modal-container">
        <div className="w-full overflow-x-hidden">
          <DialogHeader>
            <DialogTitle>{pageTexts.detailModalTitle}</DialogTitle>
          </DialogHeader>

          <div className="flex flex-col gap-4 mt-4">
            <div className="flex gap-4 border-b">
              <button
                onClick={() => setActiveTab('general')}
                className={`pb-2 text-sm font-medium transition-colors ${
                  activeTab === 'general'
                    ? 'border-b-2 border-primary text-primary'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {pageTexts.generalInfo}
              </button>
              <button
                onClick={() => setActiveTab('params')}
                className={`pb-2 text-sm font-medium transition-colors ${
                  activeTab === 'params'
                    ? 'border-b-2 border-primary text-primary'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {pageTexts.parameters}
              </button>
            </div>

            {activeTab === 'general' && (
              <div className="grid grid-cols-2 gap-4">
                {columns.map((col) => (
                  <div key={col.key} className="flex flex-col gap-1">
                    <p className="text-xs text-muted-foreground">{col.label}</p>
                    <p className="text-sm font-medium">{formatValue(row?.[col.key])}</p>
                  </div>
                ))}
                {columns.length === 0 && (
                  <p className="col-span-2 text-sm text-muted-foreground">
                    {pageTexts.noAdditionalFields}
                  </p>
                )}
              </div>
            )}

            {activeTab === 'params' && (
              <div className="grid grid-cols-2 gap-4">
                {virtualParams.length === 0 ? (
                  <p className="col-span-2 text-sm text-muted-foreground">
                    {pageTexts.noConfiguredParams}
                  </p>
                ) : (
                  virtualParams.map((vp) => (
                    <div key={vp.id} className="flex flex-col gap-1">
                      <p className="text-xs text-muted-foreground">{vp.name}</p>
                      <p className="text-sm font-medium">{formatValue(row?.[vp.name])}</p>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
