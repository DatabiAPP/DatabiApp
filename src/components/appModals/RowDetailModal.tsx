'use client';

import { useState, useEffect } from 'react';
import { Sliders } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { SeccionTitleGroup } from '@/components/seccionTitleGroups';
import { EmptyState } from '@/components/emptyState';
import { getLocaleTexts } from '@/i18n';
import type { TableColumn } from '@/types/tableViewer';
import type { VirtualParam } from '@ikxvxn/databi-sharedtypes';
import { getFieldAliasForSource, getParamAliasForSource } from '@/i18n/sourceAliases';

type Tab = 'general' | 'params';

export interface RowDetailModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  row: Record<string, unknown> | null;
  columns: TableColumn[];
  virtualParams: VirtualParam[];
  sourceKey?: string | number;
  tableName?: string;
}

/** Capitaliza la primera letra de un string. */
function capitalize(str: string): string {
  if (!str) return str;
  return str.charAt(0).toUpperCase() + str.slice(1);
}

/** Devuelve true si el valor debe mostrarse (no vacío, no "-"). */
function hasValue(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  const str = String(value).trim();
  return str !== '' && str !== '-';
}

export function RowDetailModal({
  open,
  onOpenChange,
  row,
  columns,
  virtualParams,
  sourceKey,
  tableName,
}: RowDetailModalProps) {
  const [activeTab, setActiveTab] = useState<Tab>('general');
  const locale = getLocaleTexts();
  const pageTexts = locale.pages.dataViewer;

  useEffect(() => {
    if (!open) setActiveTab('general');
  }, [open]);

  /** Formatea el valor de una celda. */
  function formatValue(value: unknown): string {
    if (value === null || value === undefined) return '-';
    if (typeof value === 'boolean') return value ? 'Sí' : 'No';
    if (typeof value === 'object') return JSON.stringify(value);
    return String(value);
  }

  /** Etiqueta a mostrar para un campo o parámetro según la fuente de datos. */
  function fieldLabel(key: string, fallback: string): string {
    if (!tableName) return fallback;
    const resolved = getFieldAliasForSource(sourceKey, tableName, key, fallback);
    return resolved === key ? fallback : resolved;
  }

  function paramLabel(name: string): string {
    if (!tableName) return capitalize(name);
    const resolved = getParamAliasForSource(sourceKey, tableName, name, capitalize(name));
    return resolved === name ? capitalize(name) : resolved;
  }

  const visibleColumns = columns.filter((col) => hasValue(row?.[col.key]));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl h-[90vh] overflow-hidden w-[95vw] sm:w-full general-modal-container flex flex-col">
        <div className="w-full overflow-x-hidden flex flex-col h-full">
          <DialogHeader>
            <DialogTitle className="sr-only">{pageTexts.detailModalTitle}</DialogTitle>
            <SeccionTitleGroup title={pageTexts.detailModalTitle} />
          </DialogHeader>

          <div className="flex flex-col gap-4 min-h-0 flex-1">
            {/* Tabs */}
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

            {/* Tab: Información General */}
            {activeTab === 'general' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 overflow-y-auto">
                {visibleColumns.map((col) => (
                  <div key={col.key} className="flex flex-col gap-1">
                    <p className="text-xs text-muted-foreground">
                      {fieldLabel(col.key, capitalize(col.label))}
                    </p>
                    <p className="text-sm font-medium">{formatValue(row?.[col.key])}</p>
                  </div>
                ))}
                {visibleColumns.length === 0 && (
                  <p className="col-span-2 text-sm text-muted-foreground">
                    {pageTexts.noAdditionalFields}
                  </p>
                )}
              </div>
            )}

            {/* Tab: Parámetros */}
            {activeTab === 'params' && (
              <>
                {virtualParams.length === 0 ? (
                  <div className="flex flex-col flex-1 items-center justify-center">
                    <EmptyState text={pageTexts.noConfiguredParams} icon={<Sliders />} />
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {virtualParams.map((vp) => (
                      <div key={vp.id} className="flex flex-col gap-1">
                        <p className="text-xs text-muted-foreground">{paramLabel(vp.name)}</p>
                        <p className="text-sm font-medium">{formatValue(row?.[vp.name])}</p>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
