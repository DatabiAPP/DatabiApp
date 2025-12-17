'use client';

import React from 'react';
import StepWrapper from '../StepWrapper';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { SelectOptions } from '@/components/SelectOptions';
import { SatelliteDish } from 'lucide-react';
import { SubseccionTitleGroup } from '@/components/seccionTitleGroups';
import { DataSourceStatusEnum, DataSourceStatus } from '@ikxvxn/databi-sharedtypes';
import type { StatusConfig } from '@/config/pagesSchema';
import { useConnectionVerify } from '@/hooks/useConnectionVerify';

interface Props {
  isActive?: boolean;
  selectedProvider: string;
  setSelectedProvider: (v: string) => void;
  originTypeMap: Map<string, string>;
  onConnectionStatusChange: (status: DataSourceStatusEnum) => void;
  connectionStatus: DataSourceStatusEnum;
  statusConfig: Record<DataSourceStatus, StatusConfig>;
}

const StepConnection = ({
  isActive = true,
  selectedProvider,
  setSelectedProvider,
  originTypeMap,
  onConnectionStatusChange,
  connectionStatus,
  statusConfig,
}: Props) => {
  // Local state for connection UI (errors and input)
  const [connectionName, setConnectionName] = React.useState('');
  const [providerError, setProviderError] = React.useState<string | null>(null);
  const {
    isChecking: isCheckingDbStatus,
    error: connectionError,
    verify,
  } = useConnectionVerify(onConnectionStatusChange);

  // zod schema local
  const connectionSchema = (() => {
    try {
      // lazy import z to avoid top-level dependency issues
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const { z } = require('zod');
      return z.object({
        url: z.string().min(1, { message: 'La URL es obligatoria' }).startsWith('http', {
          message: 'Debe comenzar con http o https (ej: https://api.ejemplo.com/entrypoint)',
        }),
      });
    } catch (e) {
      return null;
    }
  })();

  const handleVerify = async () => {
    // Validate provider
    if (!selectedProvider) {
      setProviderError('Debe seleccionar una fuente de origen de datos');
      return;
    }
    setProviderError(null);

    // Validate url
    if (connectionSchema) {
      const result = connectionSchema.safeParse({ url: connectionName });
      if (!result.success) {
        setProviderError(result.error.issues[0].message);
        return;
      }
    }

    await verify(connectionName, selectedProvider);
  };

  const statusKey = String(connectionStatus) as DataSourceStatus;

  return (
    <StepWrapper active={isActive} mt>
      <div className="absolute top-4 right-4">
        {isCheckingDbStatus ? (
          <div className="w-6 h-6 rounded-full flex items-center justify-center bg-[var(--color-unknown)] transition-colors duration-[750ms]">
            <Spinner className="h-4 w-4 text-white" />
          </div>
        ) : (
          <div
            className={`w-6 h-6 rounded-full ${
              connectionStatus === DataSourceStatusEnum.inactive
                ? 'bg-[var(--color-unknown)]'
                : statusConfig[statusKey]?.bgColor || 'bg-[var(--color-unknown)]'
            } transition-colors duration-[750ms]`}
            title={
              connectionStatus === DataSourceStatusEnum.inactive
                ? undefined
                : statusConfig[statusKey]?.label
            }
          />
        )}
      </div>

      <SubseccionTitleGroup
        title="Colección de Base de Datos"
        description="Configure la conexión a su base de datos externa"
        ordinal={1}
      />

      <div className="space-y-2">
        <Label className="text-sm font-medium">Fuente de Origen de Datos</Label>
        <Select value={selectedProvider} onValueChange={(v) => setSelectedProvider(v)}>
          <SelectTrigger
            className={`h-9 !w-full cursor-pointer${
              providerError
                ? ' border-[var(--color-error)] focus-visible:ring-[var(--color-error)]'
                : ''
            }`}
          >
            <SelectValue placeholder="Seleccionar fuente..." />
          </SelectTrigger>
          <SelectContent>
            <SelectOptions options={originTypeMap} />
          </SelectContent>
        </Select>
        {providerError && (
          <p className="text-xs mt-1" style={{ color: 'var(--color-error)' }}>
            {providerError}
          </p>
        )}
      </div>

      <div className="space-y-2">
        <Label className="text-sm font-medium">URL de Conexión</Label>
        <div className="flex gap-2">
          <Input
            placeholder="https://api.ejemplo.com/entrypoint"
            value={connectionName}
            onChange={(e) => setConnectionName(e.target.value)}
            className={`flex-1 ${
              connectionError
                ? 'border-[var(--color-error)] focus-visible:ring-[var(--color-error)]'
                : ''
            }`}
          />
          <Button
            variant="outline"
            className={`whitespace-nowrap cursor-pointer bg-white gap-2 hover:bg-[#4e6181]/10 hover:border-[#4e6181]/30 ${
              isCheckingDbStatus ? 'opacity-60 pointer-events-none' : ''
            }`}
            onClick={handleVerify}
            type="button"
            disabled={isCheckingDbStatus}
            aria-disabled={isCheckingDbStatus}
          >
            <SatelliteDish className="icon-sm text-[var(--databi-primary)]" aria-hidden="true" />
            <span className="text-[var(--databi-primary)]">Verificar</span>
          </Button>
        </div>
        {connectionError && (
          <p className="text-xs mt-1" style={{ color: 'var(--color-error)' }}>
            {connectionError}
          </p>
        )}
      </div>
    </StepWrapper>
  );
};

export default StepConnection;
