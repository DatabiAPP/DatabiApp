"use client";

import React from 'react';
import { z } from 'zod';
import { apiFetch } from '@/api/apiClient';
import StepWrapper from '../StepWrapper';
import { Select, SelectContent, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { SelectOptions } from '@/components/SelectOptions';
import { SatelliteDish } from 'lucide-react';
import { SubseccionTitleGroup } from '@/components/seccionTitleGroups';
import { DataSourceStatus } from '@ikxvxn/databi-sharedtypes';

interface Props {
  isActive?: boolean;
  selectedProvider: string;
  setSelectedProvider: (v: string) => void;
  originTypeMap: Record<string, unknown>;
  onConnectionStatusChange: (status: DataSourceStatus) => void;
  connectionStatus: DataSourceStatus;
  statusConfig: Record<string, { bgColor?: string; label?: string }>;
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
  const [connectionError, setConnectionError] = React.useState<string | null>(null);
  const [isCheckingDbStatus, setIsCheckingDbStatus] = React.useState(false);

  // zod schema local
  const connectionSchema = z.object({
    url: z
      .string()
      .min(1, { message: 'La URL es obligatoria' })
      .refine((v) => v.startsWith('http'), {
        message: 'Debe comenzar con http o https (ej: https://api.ejemplo.com/entrypoint)',
      }),
  });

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
        setConnectionError(result.error.issues[0].message);
        return;
      }
    }
    setConnectionError(null);

    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 10000);
    setIsCheckingDbStatus(true);

    try {
      const endpoint = `/external-dbs/pingByDbURL?endpointUrl=${encodeURIComponent(
        connectionName
      )}&typeOfOrigin=${encodeURIComponent(selectedProvider)}`;

      const minDelay = new Promise((res) => setTimeout(res, 1500));
      const fetchPromise = apiFetch(endpoint, { method: 'GET', signal: controller.signal });
      const [dataUnknown] = await Promise.all([fetchPromise, minDelay]);

      const data = typeof dataUnknown === 'object' && dataUnknown !== null ? (dataUnknown as Record<string, unknown>) : null;

      if (data && data['ok'] === true) {
        onConnectionStatusChange('incomplete');
        setConnectionError(null);
      } else {
        onConnectionStatusChange('error');
        setConnectionError('No se pudo verificar la conexión. Revise la URL y el tipo de origen.');
      }
    } catch (err) {
      const e = err as { name?: string };
      if (e?.name === 'AbortError') {
        setConnectionError('La verificación tardó demasiado y fue cancelada. Intente de nuevo.');
      } else {
        setConnectionError('Error en la verificación. Revise su conexión y vuelva a intentar.');
      }
      onConnectionStatusChange('error');
    } finally {
      clearTimeout(timeout);
      setIsCheckingDbStatus(false);
    }
  };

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
              connectionStatus === 'inactive'
                ? 'bg-[var(--color-unknown)]'
                : statusConfig[connectionStatus]?.bgColor || 'bg-[var(--color-unknown)]'
            } transition-colors duration-[750ms]`}
            title={
              connectionStatus === 'inactive' ? undefined : statusConfig[connectionStatus]?.label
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
