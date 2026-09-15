'use client';

import { CheckCircle2, Circle, XCircle } from 'lucide-react';
import { Spinner } from '@/components/ui/spinner';
import type { ManualSyncProgress, ManualSyncTableState } from '@/api/externalDbService';

interface ManualSyncProgressListProps {
  title: string;
  progress: ManualSyncProgress;
  stateLabels: Record<ManualSyncTableState, string>;
}

/** Icono por estado de tabla dentro de la lista de progreso de "Actualizar tablas". */
function StateIcon({ state }: { state: ManualSyncTableState }) {
  switch (state) {
    case 'processing':
      return <Spinner className="text-[var(--color-info)]" />;
    case 'done':
      return <CheckCircle2 className="size-4 text-[var(--color-ok)]" aria-hidden="true" />;
    case 'error':
      return <XCircle className="size-4 text-[var(--color-error)]" aria-hidden="true" />;
    default:
      return <Circle className="size-4 text-muted-foreground" aria-hidden="true" />;
  }
}

export function ManualSyncProgressList({
  title,
  progress,
  stateLabels,
}: ManualSyncProgressListProps) {
  if (progress.tables.length === 0) return null;

  return (
    <div className="rounded-md border p-3 text-sm" aria-live="polite">
      <p className="mb-2 font-medium">{title}</p>
      <ul className="flex flex-col gap-1.5">
        {progress.tables.map((table) => (
          <li key={table.name} className="flex items-center gap-2">
            <StateIcon state={table.state} />
            <span className="flex-1 truncate">{table.name}</span>
            <span
              className={
                table.state === 'error' ? 'text-[var(--color-error)]' : 'text-muted-foreground'
              }
              title={table.error}
            >
              {stateLabels[table.state]}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
