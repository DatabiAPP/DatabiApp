'use client';

import React from 'react';
import StepWrapper from '../StepWrapper';
import { SubseccionTitleGroup } from '@/components/seccionTitleGroups';
import { getLocaleTexts } from '@/i18n';
import { LogEventType } from '@/types/dataSourceModal';
import type { LogEntry } from '@/types/dataSourceModal';
import { PlugZap, RefreshCw, CheckCircle, XCircle, Settings } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

interface Props {
  isActive?: boolean;
  logs?: LogEntry[];
}

/** Configuración visual por tipo de evento - usando colores consistentes con DataSourceCard */
const EVENT_CONFIG: Record<LogEventType, { icon: LucideIcon; bgColor: string; iconColor: string }> =
  {
    [LogEventType.ConnectionCreated]: {
      icon: PlugZap,
      bgColor: 'bg-[var(--color-ok)]',
      iconColor: 'text-white',
    },
    [LogEventType.SyncStarted]: {
      icon: RefreshCw,
      bgColor: 'bg-[var(--color-info)]',
      iconColor: 'text-white',
    },
    [LogEventType.SyncCompleted]: {
      icon: CheckCircle,
      bgColor: 'bg-[var(--color-ok)]',
      iconColor: 'text-white',
    },
    [LogEventType.SyncFailed]: {
      icon: XCircle,
      bgColor: 'bg-[var(--color-error)]',
      iconColor: 'text-white',
    },
    [LogEventType.ConfigUpdated]: {
      icon: Settings,
      bgColor: 'bg-[var(--color-warning)]',
      iconColor: 'text-white',
    },
  };

/** Datos simbólicos para desarrollo */
const MOCK_LOGS: LogEntry[] = [
  {
    id: '1',
    eventType: LogEventType.ConnectionCreated,
    timestamp: new Date('2026-01-10T14:30:00'),
    executedBy: 'admin@empresa.com',
    details: 'Conexión inicial establecida',
  },
  {
    id: '2',
    eventType: LogEventType.SyncStarted,
    timestamp: new Date('2026-01-11T08:00:00'),
    executedBy: 'Sistema',
  },
  {
    id: '3',
    eventType: LogEventType.SyncCompleted,
    timestamp: new Date('2026-01-11T08:15:00'),
    executedBy: 'Sistema',
    details: '1,234 registros sincronizados',
  },
  {
    id: '4',
    eventType: LogEventType.SyncFailed,
    timestamp: new Date('2026-01-12T08:00:00'),
    executedBy: 'Sistema',
    details: 'Error de conexión: timeout',
  },
  {
    id: '5',
    eventType: LogEventType.ConfigUpdated,
    timestamp: new Date('2026-01-13T10:45:00'),
    executedBy: 'admin@empresa.com',
    details: 'Frecuencia de sincronización actualizada a diario',
  },
];

const formatDate = (date: Date): string => {
  return new Intl.DateTimeFormat('es', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
};

const StepLog = ({ isActive = true, logs }: Props) => {
  const locale = getLocaleTexts();
  const modal = locale.pages.dataSources.modal;
  const logEvents = modal.logEvents as Record<string, string>;

  // Usar datos mock si no hay logs reales
  const displayLogs = logs && logs.length > 0 ? logs : MOCK_LOGS;

  return (
    <StepWrapper active={isActive}>
      <SubseccionTitleGroup title={modal.logTitle} description={modal.logDescription} ordinal={5} />

      {displayLogs.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-4 border rounded-md bg-muted/30">
          {modal.noLogs}
        </p>
      ) : (
        <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1">
          {displayLogs.map((log) => {
            const config = EVENT_CONFIG[log.eventType];
            const Icon = config.icon;
            const eventLabel = logEvents[log.eventType] || log.eventType;

            return (
              <div
                key={log.id}
                className="flex items-center gap-2 py-1.5 px-2 rounded border bg-card hover:bg-muted/30 transition-colors"
              >
                <div
                  className={`flex-shrink-0 w-6 h-6 rounded-full flex items-center justify-center ${config.bgColor}`}
                >
                  <Icon className={`h-3 w-3 ${config.iconColor}`} />
                </div>

                <div className="flex-1 min-w-0 flex items-center gap-2">
                  <span className="font-medium text-xs truncate">{eventLabel}</span>
                  {log.details && (
                    <span className="text-xs text-muted-foreground truncate hidden sm:inline">
                      — {log.details}
                    </span>
                  )}
                </div>

                <time className="text-xs text-muted-foreground flex-shrink-0">
                  {formatDate(log.timestamp)}
                </time>
              </div>
            );
          })}
        </div>
      )}
    </StepWrapper>
  );
};

export default StepLog;
