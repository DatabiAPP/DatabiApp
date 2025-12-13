'use client';

import { useState } from 'react';
import { z } from 'zod';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { SeccionTitleGroup, SubseccionTitleGroup } from '@/components/seccionTitleGroups';
import { getLocaleTexts } from '@/i18n';
import { getStatusConfig } from '@/config/pagesSchema';
import {
  DataSourceStatus,
  defaultTablesByExternalDb,
  ITablexParamsSuggestions,
  TypeOfOriginEnum,
} from '@ikxvxn/databi-sharedtypes';
import { useAppSelector } from '@/store/hooks';
import { selectOriginTypeMap } from '@/store/dataSourceSlice';
import { SelectOptions } from '@/components/SelectOptions';
import { Check, X, Trash2, ArrowRightLeft } from 'lucide-react';
import { apiFetch } from '@/api/apiClient';
import { Spinner } from '@/components/ui/spinner';

interface AddDataSourceModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function AddDataSourceModal({ open, onOpenChange }: AddDataSourceModalProps) {
  const locale = getLocaleTexts();
  const common = locale.common;
  const pageDataSources = locale.pages.dataSources;
  const statusConfig = getStatusConfig(pageDataSources.status);

  // Estado de avance de los pasos (cards)
  // [0]: conexión, [1]: tablas, [2]: mapeo, [3]: sync, [4]: log
  const [stepActive, setStepActive] = useState([true, false, false, false, false]);

  // Permite activar/desactivar pasos pasando los índices a activar
  const setStepsActive = (activeIndices: number[]) => {
    setStepActive((prev) => prev.map((_, i) => activeIndices.includes(i)));
  };

  // Estado para log de sincronización
  const [syncLog, setSyncLog] = useState<string[]>([]);

  const [connectionStatus, setConnectionStatus] = useState<DataSourceStatus>('inactive');
  const [isCheckingDbStatus, setIsCheckingDbStatus] = useState(false);
  const [selectedTables, setSelectedTables] = useState<string[]>([]);
  const [connectionName, setConnectionName] = useState('');
  // Errores separados para fuente y URL
  const [providerError, setProviderError] = useState<string | null>(null);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [selectedProvider, setSelectedProvider] = useState('');
  const [selectedTableForMapping, setSelectedTableForMapping] = useState('');
  const [tableMappings, setTableMappings] = useState<
    Record<string, { originalField: string; alias: string }[]>
  >({});
  const [syncType, setSyncType] = useState('manual');
  const [syncFrequency, setSyncFrequency] = useState('daily');
  const [syncTime, setSyncTime] = useState('02:00');

  // Reset all state when modal closes
  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setStepActive([true, false, false, false, false]);
      setSyncLog([]);
      setConnectionStatus('inactive');
      setSelectedTables([]);
      setConnectionName('');
      setProviderError(null);
      setConnectionError(null);
      setSelectedProvider('');
      setSelectedTableForMapping('');
      setTableMappings({});
      setSyncType('manual');
      setSyncFrequency('daily');
      setSyncTime('02:00');
    }
    onOpenChange(nextOpen);
  };

  // Obtener mapeos de la tabla seleccionada
  const fieldMappings = selectedTableForMapping ? tableMappings[selectedTableForMapping] || [] : [];

  // Obtener opciones dinámicas de tipos de origen desde el store
  const originTypeMap = useAppSelector(selectOriginTypeMap);

  const databases = [
    { key: 'ventas', label: 'Ventas' },
    { key: 'compras', label: 'Compras' },
    { key: 'inventarios', label: 'Inventarios' },
  ];

  // Obtener tablas y campos sugeridos desde el paquete compartido según el provider seleccionado
  // Sólo cargar cuando el provider esté seleccionado y el estado de conexión sea distinto de 'inactive'
  // Mapear el string `selectedProvider` (p. ej. 'quickbooks_desktop')
  // al valor numérico del enum `TypeOfOriginEnum` antes de indexar
  // `defaultTablesByExternalDb`, que usa las claves del enum.
  let tablesFromShared: ITablexParamsSuggestions[] = [];
  if (selectedProvider && connectionStatus !== 'inactive') {
    const enumKey = (TypeOfOriginEnum as any)[selectedProvider as string];
    if (enumKey !== undefined) {
      tablesFromShared = (defaultTablesByExternalDb as any)[enumKey] || [];
    } else {
      tablesFromShared = [];
    }
  }

  const tables = tablesFromShared.length
    ? tablesFromShared.map((t) => ({ key: t.table, label: t.table }))
    : [];

  // Campos de ejemplo por tabla (derivado de `fields` en shared types)
  const sampleFields: Record<string, string[]> = {};
  tablesFromShared.forEach((t) => {
    sampleFields[t.table] = t.fields.map((f: any) => f.name);
  });

  // DEPRECATED: activateStep. Usar setStepsActive para control total.

  // Zod schema para la URL de conexión (versión recomendada)
  const connectionSchema = z.object({
    url: z.string().min(1, { message: 'La URL es obligatoria' }).startsWith('http', {
      message: 'Debe comenzar con http o https (ej: https://api.ejemplo.com/entrypoint)',
    }),
  });

  // Verificar conexión a DB y avanzar al siguiente paso
  const handleVerifyDb = async () => {
    // Validar que se haya seleccionado una fuente
    if (!selectedProvider) {
      setProviderError('Debe seleccionar una fuente de origen de datos');
      return;
    } else {
      setProviderError(null);
    }

    // Validar la URL antes de continuar
    const result = connectionSchema.safeParse({ url: connectionName });
    if (!result.success) {
      setConnectionError(result.error.issues[0].message);
      return;
    }
    setConnectionError(null);

    // Preparar petición con AbortController + timeout
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 10000);

    // Mostrar spinner
    setIsCheckingDbStatus(true);
    // Forzar mínimo de 1.5s con Promise
    try {
      const endpoint = `/external-dbs/pingByDbURL?endpointUrl=${encodeURIComponent(
        connectionName
      )}&typeOfOrigin=${encodeURIComponent(selectedProvider)}`;

      const minDelay = new Promise((res) => setTimeout(res, 1500));
      const fetchPromise = apiFetch(endpoint, { method: 'GET', signal: controller.signal });
      const [data] = await Promise.all([fetchPromise, minDelay]);

      // Esperamos formato { ok: boolean }
      if (data && data.ok === true) {
        setConnectionStatus('incomplete');
        setConnectionError(null);
        setStepsActive([0, 1]);
      } else {
        setConnectionStatus('error');
        setConnectionError('No se pudo verificar la conexión. Revise la URL y el tipo de origen.');
        // Mantener sólo el paso 0 activo
        setStepsActive([0]);
      }
    } catch (err: any) {
      if (err.name === 'AbortError') {
        setConnectionError('La verificación tardó demasiado y fue cancelada. Intente de nuevo.');
      } else {
        setConnectionError('Error en la verificación. Revise su conexión y vuelva a intentar.');
      }
      setConnectionStatus('error');
      setStepsActive([0]);
    } finally {
      clearTimeout(timeout);
      setIsCheckingDbStatus(false);
    }
  };

  // Cuando selecciona tablas, habilita el siguiente paso
  const handleTableToggle = (tableKey: string) => {
    setSelectedTables((prev) => {
      const newTables = prev.includes(tableKey)
        ? prev.filter((t) => t !== tableKey)
        : [...prev, tableKey];
      // Activa conexión, tablas y mapeo si hay tablas seleccionadas
      if (newTables.length > 0) setStepsActive([0, 1, 2]);
      else setStepsActive([0, 1]);
      return newTables;
    });
  };

  // Cuando agrega un mapeo, habilita el siguiente paso
  const handleAddFieldMapping = () => {
    if (!selectedTableForMapping) return;
    setTableMappings((prev) => {
      const updated = {
        ...prev,
        [selectedTableForMapping]: [
          ...(prev[selectedTableForMapping] || []),
          { originalField: '', alias: '' },
        ],
      };
      // Si hay al menos un mapeo en cualquier tabla, activa hasta sync
      const hasAnyMapping = Object.values(updated).some((arr) => arr.length > 0);
      if (hasAnyMapping) setStepsActive([0, 1, 2, 3]);
      return updated;
    });
  };

  const handleRemoveFieldMapping = (index: number) => {
    if (!selectedTableForMapping) return;
    setTableMappings((prev) => {
      const updated = {
        ...prev,
        [selectedTableForMapping]: prev[selectedTableForMapping].filter((_, i) => i !== index),
      };
      // Si ya no hay mapeos, desactiva sync
      const hasAnyMapping = Object.values(updated).some((arr) => arr.length > 0);
      if (!hasAnyMapping) setStepsActive([0, 1, 2]);
      return updated;
    });
  };

  const handleFieldMappingChange = (
    index: number,
    field: 'originalField' | 'alias',
    value: string
  ) => {
    if (!selectedTableForMapping) return;
    const updated = [...(tableMappings[selectedTableForMapping] || [])];
    updated[index][field] = value;
    setTableMappings((prev) => {
      const newMappings = {
        ...prev,
        [selectedTableForMapping]: updated,
      };
      // Si hay al menos un mapeo, activa hasta sync
      const hasAnyMapping = Object.values(newMappings).some((arr) => arr.length > 0);
      if (hasAnyMapping) setStepsActive([0, 1, 2, 3]);
      return newMappings;
    });
  };

  // Cuando cambia la configuración de sincronización, habilita el log
  const handleSyncConfigChange = (
    field: 'syncType' | 'syncFrequency' | 'syncTime',
    value: string
  ) => {
    if (field === 'syncType') setSyncType(value);
    if (field === 'syncFrequency') setSyncFrequency(value);
    if (field === 'syncTime') setSyncTime(value);
    // Activa todos los pasos
    setStepsActive([0, 1, 2, 3, 4]);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto overflow-x-hidden w-[95vw] sm:w-full">
        <div className="w-full overflow-x-hidden">
          <DialogHeader>
            <DialogTitle className="sr-only">Integración de Bases de Datos Externas</DialogTitle>
            <SeccionTitleGroup
              title="Integración de Bases de Datos Externas"
              description="Vincula una conexión a una base de datos externa para sincronizar información automáticamente"
            />
          </DialogHeader>

          <div className="flex flex-col gap-4">
            <Card
              className={`flex flex-col gap-4 p-4 mt-4 relative transition-opacity duration-[375ms] ease ${
                !stepActive[0] ? 'opacity-50 pointer-events-none' : ''
              }`}
              aria-disabled={!stepActive[0]}
              tabIndex={stepActive[0] ? 0 : -1}
            >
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
                      connectionStatus === 'inactive'
                        ? undefined
                        : statusConfig[connectionStatus]?.label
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
                <Select
                  value={selectedProvider}
                  onValueChange={(v) => {
                    setSelectedProvider(v);
                    if (providerError) setProviderError(null);
                  }}
                >
                  <SelectTrigger
                    className={`h-9 !w-full${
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
                    onChange={(e) => {
                      setConnectionName(e.target.value);
                      if (connectionError) setConnectionError(null);
                    }}
                    className={`flex-1 ${
                      connectionError
                        ? 'border-[var(--color-error)] focus-visible:ring-[var(--color-error)]'
                        : ''
                    }`}
                  />
                  <Button
                    variant="outline"
                    className="whitespace-nowrap"
                    onClick={handleVerifyDb}
                    type="button"
                  >
                    Verificar
                  </Button>
                </div>
                {connectionError && (
                  <p className="text-xs mt-1" style={{ color: 'var(--color-error)' }}>
                    {connectionError}
                  </p>
                )}
              </div>
            </Card>

            <Card
              className={`flex flex-col gap-4 p-4 transition-opacity duration-[375ms] ease ${
                !stepActive[1] ? 'opacity-50 pointer-events-none' : ''
              }`}
              aria-disabled={!stepActive[1]}
              tabIndex={stepActive[1] ? 0 : -1}
            >
              <SubseccionTitleGroup
                title="Selección de Tablas a Cargar"
                description="Seleccione las tablas que desea sincronizar desde su base de datos"
                ordinal={2}
              />
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {tables.map((table) => {
                  const isSelected = selectedTables.includes(table.key);
                  return (
                    <Button
                      key={table.key}
                      type="button"
                      variant="outline"
                      onClick={() => handleTableToggle(table.key)}
                      className={`justify-start gap-2 h-auto py-2 bg-white hover:bg-[#4e6181]/10 hover:border-[#4e6181]/30 font-normal text-sm ${
                        isSelected ? 'border-[#4e6181]' : ''
                      }`}
                    >
                      <div className="w-5 h-5 flex-shrink-0 flex items-center justify-center">
                        <div
                          className={`w-3.5 h-3.5 rounded-full transition-all ${
                            isSelected
                              ? 'bg-[#4e6181] border-2 border-[#4e6181] scale-100'
                              : 'border-2 border-gray-300 bg-white scale-90'
                          }`}
                        />
                      </div>
                      <span className="text-left flex-1">{table.label}</span>
                    </Button>
                  );
                })}
              </div>
            </Card>

            <Card
              className={`flex flex-col gap-4 p-4 transition-opacity duration-[375ms] ease ${
                !stepActive[2] ? 'opacity-50 pointer-events-none' : ''
              }`}
              aria-disabled={!stepActive[2]}
              tabIndex={stepActive[2] ? 0 : -1}
            >
              <SubseccionTitleGroup
                title="Mapeo de Campos"
                description="Personalice los nombres de los campos según sus necesidades"
                ordinal={3}
              />

              <div className="space-y-2">
                <Label className="text-sm font-medium">Seleccionar Tabla</Label>
                <Select
                  value={selectedTableForMapping}
                  onValueChange={setSelectedTableForMapping}
                  disabled={selectedTables.length === 0}
                >
                  <SelectTrigger className="h-9 !w-full">
                    <SelectValue
                      placeholder={
                        selectedTables.length === 0
                          ? 'Primero seleccione tablas en la sección anterior'
                          : 'Seleccionar tabla...'
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {selectedTables.map((tableKey) => {
                      const table = tables.find((t) => t.key === tableKey);
                      return (
                        <SelectItem key={tableKey} value={tableKey}>
                          {table?.label}
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              </div>

              {selectedTableForMapping && (
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <Label className="text-sm font-medium">Mapeos de Campos</Label>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleAddFieldMapping}
                      className="h-8 text-sm gap-2 font-normal"
                    >
                      <ArrowRightLeft className="h-4 w-4" />
                      Agregar
                    </Button>
                  </div>

                  {fieldMappings.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-6 border rounded-md bg-muted/30">
                      No hay mapeos configurados. Haga clic en "Agregar Mapeo" para comenzar.
                    </p>
                  ) : (
                    <div className="flex flex-col gap-3">
                      <div className="hidden sm:grid grid-cols-[1fr_1fr_auto] gap-3 pb-2 border-b">
                        <Label className="text-sm font-normal">Campo Original</Label>
                        <Label className="text-sm font-normal">Alias</Label>
                        <div className="w-9"></div>
                      </div>

                      {fieldMappings.map((mapping, index) => (
                        <div
                          key={index}
                          className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-3 items-start sm:items-center pb-3 sm:pb-0 border-b sm:border-b-0 last:border-b-0"
                        >
                          <div className="space-y-1 sm:space-y-0">
                            <div className="flex items-center justify-between sm:block">
                              <Label className="text-sm font-normal sm:hidden">
                                Campo Original
                              </Label>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => handleRemoveFieldMapping(index)}
                                className="h-8 w-8 p-0 text-destructive hover:text-destructive hover:bg-destructive/10 sm:hidden"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                            <Select
                              value={mapping.originalField}
                              onValueChange={(value) =>
                                handleFieldMappingChange(index, 'originalField', value)
                              }
                            >
                              <SelectTrigger className="h-9 !w-full">
                                <SelectValue placeholder="Seleccionar..." />
                              </SelectTrigger>
                              <SelectContent>
                                {sampleFields[selectedTableForMapping]?.map((field) => (
                                  <SelectItem key={field} value={field}>
                                    {field}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-1 sm:space-y-0">
                            <Label className="text-sm font-normal sm:hidden">Alias</Label>
                            <Input
                              value={mapping.alias}
                              onChange={(e) =>
                                handleFieldMappingChange(index, 'alias', e.target.value)
                              }
                              placeholder="Nombre a mostrar..."
                              className="h-9"
                            />
                          </div>
                          <div className="flex sm:block justify-end">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => handleRemoveFieldMapping(index)}
                              className="hidden sm:flex h-9 w-9 p-0 text-destructive hover:text-destructive hover:bg-destructive/10"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </Card>

            <Card
              className={`flex flex-col gap-4 p-4 transition-opacity duration-[375ms] ease ${
                !stepActive[3] ? 'opacity-50 pointer-events-none' : ''
              }`}
              aria-disabled={!stepActive[3]}
              tabIndex={stepActive[3] ? 0 : -1}
            >
              <SubseccionTitleGroup
                title="Configuración de Sincronización"
                description="Defina cómo y cuándo se actualizarán los datos"
                ordinal={4}
              />

              <div className="space-y-2">
                <Label className="text-sm font-medium">Modo de Actualización</Label>
                <Select
                  value={syncType}
                  onValueChange={(v) => handleSyncConfigChange('syncType', v)}
                >
                  <SelectTrigger className="h-9 !w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="manual">Manual</SelectItem>
                    <SelectItem value="automatic">Automática</SelectItem>
                    <SelectItem value="inactive">Inactiva</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {syncType === 'automatic' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-sm font-medium">Periodicidad</Label>
                    <Select
                      value={syncFrequency}
                      onValueChange={(v) => handleSyncConfigChange('syncFrequency', v)}
                    >
                      <SelectTrigger className="h-9 !w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="daily">Cada día</SelectItem>
                        <SelectItem value="weekly">Cada semana</SelectItem>
                        <SelectItem value="monthly">Cada mes</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-sm font-medium">Hora del día</Label>
                    <Input
                      type="time"
                      value={syncTime}
                      onChange={(e) => handleSyncConfigChange('syncTime', e.target.value)}
                      className="h-9"
                    />
                  </div>
                </div>
              )}
            </Card>

            <Card
              className={`flex flex-col gap-4 p-4 transition-opacity duration-[375ms] ease ${
                !stepActive[4] ? 'opacity-50 pointer-events-none' : ''
              }`}
              aria-disabled={!stepActive[4]}
              tabIndex={stepActive[4] ? 0 : -1}
            >
              <SubseccionTitleGroup
                title="Log de Sincronización"
                description="Historial de sincronizaciones realizadas"
                ordinal={5}
              />
              <div className="border rounded-md p-6 bg-muted/30 min-h-[100px] flex flex-col items-center justify-center gap-2">
                {syncLog.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No hay registros de sincronización aún
                  </p>
                ) : (
                  <ul className="w-full text-xs text-left space-y-1">
                    {syncLog.map((log, idx) => (
                      <li key={idx} className="break-all">
                        {log}
                      </li>
                    ))}
                  </ul>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-2"
                  onClick={() =>
                    setSyncLog((prev) => [
                      ...prev,
                      `Sincronización realizada el ${new Date().toLocaleString()}`,
                    ])
                  }
                  disabled={!stepActive[4]}
                >
                  Simular sincronización
                </Button>
              </div>
            </Card>
          </div>

          <DialogFooter className="gap-2 pt-4">
            <Button variant="outline" onClick={() => handleOpenChange(false)}>
              {common.cancel}
            </Button>
            <Button onClick={handleVerifyDb} className="btn-primary">
              {common.save}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
export default AddDataSourceModal;
