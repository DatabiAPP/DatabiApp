'use client';

import { useState, useEffect, useRef } from 'react';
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
import { Check, X, Trash2, SatelliteDish } from 'lucide-react';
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
    // Si el estado de conexión es 'inactive', 'error' u 'unknown', forzamos que
    // sólo el paso de conexión (índice 0) permanezca activo.
    if (
      connectionStatus === 'error' ||
      connectionStatus === 'unknown' ||
      connectionStatus === 'inactive'
    ) {
      setStepActive([true, false, false, false, false]);
      return;
    }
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
  const [tableSelectionError, setTableSelectionError] = useState<string | null>(null);
  const [mappingError, setMappingError] = useState<string | null>(null);
  const [selectedProvider, setSelectedProvider] = useState('');
  const [selectedTableForMapping, setSelectedTableForMapping] = useState('');
  const [tableMappings, setTableMappings] = useState<
    Record<string, { originalField: string; alias: string; enabled?: boolean }[]>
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
      setTableSelectionError(null);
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

  // Seleccionar todas las tablas por defecto cuando se carguen (solo si
  // no hay selección previa). Activar pasos hasta mapeo si corresponde.
  const autoSelectedRef = useRef(false);

  useEffect(() => {
    // Sólo realizar la selección automática la primera vez que se cargan tablas
    // para evitar re-seleccionar cuando el usuario desmarca manualmente todas.
    if (tables.length > 0 && selectedTables.length === 0 && !autoSelectedRef.current) {
      const allKeys = tables.map((t) => t.key);
      setSelectedTables(allKeys);
      // La activación de pasos la controla el efecto centralizado que escucha
      // `connectionStatus` y `selectedTables`, por lo que no forzamos aquí.
      autoSelectedRef.current = true;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tables]);

  // Resetear la bandera de selección automática cuando cambia el provider
  // o la conexión vuelve a 'inactive', para permitir auto-selección en nuevos providers.
  useEffect(() => {
    if (!selectedProvider || connectionStatus === 'inactive') {
      autoSelectedRef.current = false;
    }
  }, [selectedProvider, connectionStatus]);

  // Mantener el paso 3 (índice 2) activo siempre que haya al menos una tabla seleccionada.
  // Preservar el resto del estado de pasos para no desactivar progresos existentes.
  useEffect(() => {
    // Si el estado de conexión es 'inactive', 'error' u 'unknown', desactivar todos los
    // pasos excepto el de conexión (índice 0).
    if (
      connectionStatus === 'error' ||
      connectionStatus === 'unknown' ||
      connectionStatus === 'inactive'
    ) {
      setStepActive([true, false, false, false, false]);
      return;
    }

    // Control centralizado de pasos según estado de conexión y selección de tablas
    // cuando la conexión está en un estado válido (no inactive/error/unknown).
    setStepActive((prev) =>
      prev.map((_, idx) => {
        if (idx === 0) return true; // conexión siempre
        if (idx === 1) return true; // tablas activas cuando la conexión es válida
        if (idx === 2) return selectedTables.length > 0; // mapeo requiere tablas seleccionadas
        if (idx === 3) return selectedTables.length > 0; // sync requiere tablas seleccionadas
        return prev[idx];
      })
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTables, connectionStatus]);

  // Mostrar mensaje de error en la sección de tablas únicamente cuando
  // hay tablas disponibles (tables.length > 0) y no se ha seleccionado ninguna.
  useEffect(() => {
    if (tables.length > 0 && selectedTables.length === 0) {
      setTableSelectionError('Debe seleccionar al menos una tabla para continuar');
    } else {
      setTableSelectionError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tables, selectedTables]);

  // Cuando se selecciona una tabla para mapeo por primera vez, poblar sus campos
  // por defecto con todos los campos disponibles (si aún no existe una entrada
  // para esa tabla en `tableMappings`). No re-poblar si el usuario ya creó o
  // vació manualmente la lista (preservar intención del usuario).
  useEffect(() => {
    if (!selectedTableForMapping) return;
    // sólo si no existe la clave en tableMappings
    if (Object.prototype.hasOwnProperty.call(tableMappings, selectedTableForMapping)) return;

    const fields = sampleFields[selectedTableForMapping] || [];
    const defaultMappings = fields.map((name) => ({
      originalField: name,
      alias: name,
      enabled: true,
    }));
    setTableMappings((prev) => ({ ...prev, [selectedTableForMapping]: defaultMappings }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTableForMapping]);

  // Validaciones para el paso 3 (Mapeo de Campos) — se aplican sobre la tabla seleccionada
  useEffect(() => {
    if (!selectedTableForMapping) {
      setMappingError(null);
      return;
    }

    const mappings = tableMappings[selectedTableForMapping] || [];

    // 1) Si no hay mapeos configurados
    if (mappings.length === 0) {
      setMappingError('Debe configurar al menos un campo para esta tabla');
      return;
    }

    // 2) Todos los campos deseleccionados (enabled === false) -> mayor prioridad
    const allDisabled = mappings.every((m) => m.enabled === false);
    if (allDisabled) {
      setMappingError('Debe activar al menos un campo en la tabla seleccionada.');
      return;
    }

    // 3) Alias vacíos
    const hasEmptyAlias = mappings.some((m) => !m.alias || m.alias.toString().trim() === '');
    if (hasEmptyAlias) {
      setMappingError('Hay alias vacíos. Complete todos los alias.');
      return;
    }

    // 4) Alias duplicados dentro de la misma tabla (case-insensitive)
    const aliases = mappings.map((m) => (m.alias || '').toString().trim().toLowerCase());
    const seen = new Set<string>();
    const hasDuplicates = aliases.some((a) => {
      if (seen.has(a)) return true;
      seen.add(a);
      return false;
    });
    if (hasDuplicates) {
      setMappingError('Existen alias duplicados en esta tabla. Use alias únicos.');
      return;
    }

    setMappingError(null);
  }, [tableMappings, selectedTableForMapping]);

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
        // activar pasos: conexión y tablas. El paso 3 (mapeo) se controla por el efecto
        // que escucha `selectedTables` y activa/desactiva el índice 2 según corresponda.
        setTableSelectionError(null);
        // step activation handled by effect
      } else {
        setConnectionStatus('error');
        setConnectionError('No se pudo verificar la conexión. Revise la URL y el tipo de origen.');
        // Mantener sólo el paso 0 activo
        // step activation handled by effect
      }
    } catch (err: any) {
      if (err.name === 'AbortError') {
        setConnectionError('La verificación tardó demasiado y fue cancelada. Intente de nuevo.');
      } else {
        setConnectionError('Error en la verificación. Revise su conexión y vuelva a intentar.');
      }
      setConnectionStatus('error');
      // step activation handled by effect
    } finally {
      clearTimeout(timeout);
      setIsCheckingDbStatus(false);
    }
  };

  // Cuando selecciona tablas, habilita el siguiente paso
  const handleTableToggle = (tableKey: string) => {
    setSelectedTables((prev) => {
      const isRemoving = prev.includes(tableKey);
      const newTables = isRemoving ? prev.filter((t) => t !== tableKey) : [...prev, tableKey];

      // Si estamos removiendo una tabla, limpiar sus mappings y resetear el selector
      if (isRemoving) {
        setTableMappings((prevMap) => {
          const copy = { ...prevMap } as typeof prevMap;
          delete copy[tableKey];
          return copy;
        });
        if (selectedTableForMapping === tableKey) {
          setSelectedTableForMapping('');
        }
      }

      // Si ahora hay tablas seleccionadas, limpiar el error de selección
      if (newTables.length > 0) {
        setTableSelectionError(null);
      }

      // La activación de pasos se controla por el efecto centralizado

      return newTables;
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
      return updated;
    });
  };

  // Toggle enabled/disabled for a field mapping (no lo borra)
  const handleDeselectFieldMapping = (index: number) => {
    if (!selectedTableForMapping) return;
    setTableMappings((prev) => {
      const arr = prev[selectedTableForMapping] || [];
      const updated = arr.map((m, i) => (i === index ? { ...m, enabled: !m.enabled } : m));
      return { ...prev, [selectedTableForMapping]: updated };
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
      // La activación de pasos la gestiona el efecto centralizado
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
                    className={`whitespace-nowrap cursor-pointer bg-white gap-2 hover:bg-[#4e6181]/10 hover:border-[#4e6181]/30 ${
                      isCheckingDbStatus ? 'opacity-60 pointer-events-none' : ''
                    }`}
                    onClick={handleVerifyDb}
                    type="button"
                    disabled={isCheckingDbStatus}
                    aria-disabled={isCheckingDbStatus}
                  >
                    <SatelliteDish
                      className="icon-sm text-[var(--databi-primary)]"
                      aria-hidden="true"
                    />
                    <span className="text-[var(--databi-primary)]">Verificar</span>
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
              <div className="space-y-2">
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {tables.map((table) => {
                    const isSelected = selectedTables.includes(table.key);
                    return (
                      <Button
                        key={table.key}
                        type="button"
                        variant="outline"
                        onClick={() => handleTableToggle(table.key)}
                        className={`cursor-pointer justify-start gap-2 h-auto py-2 bg-white hover:bg-[#4e6181]/10 hover:border-[#4e6181]/30 font-normal text-sm ${
                          isSelected ? 'border-[#4e6181]' : ''
                        }`}
                      >
                        <div className="w-5 h-5 flex-shrink-0 flex items-center justify-center">
                          <div
                            className={`w-4 h-4 flex items-center justify-center transition-all ${
                              isSelected
                                ? 'bg-[#4e6181] border-2 border-[#4e6181] text-white'
                                : 'border-2 border-gray-300 bg-white'
                            } rounded-sm`}
                          ></div>
                        </div>
                        <span className="text-left flex-1">{table.label}</span>
                      </Button>
                    );
                  })}
                </div>

                {tableSelectionError && (
                  <p className="text-xs mt-1" style={{ color: 'var(--color-error)' }}>
                    {tableSelectionError}
                  </p>
                )}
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
                  <SelectTrigger className="h-9 !w-full cursor-pointer">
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
                  </div>

                  {fieldMappings.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-6 border rounded-md bg-muted/30">
                      No hay mapeos configurados. Haga clic en "Agregar Mapeo" para comenzar.
                    </p>
                  ) : (
                    <div className="flex flex-col gap-3">
                      <div className="hidden sm:grid grid-cols-[1fr_1fr_auto] gap-3 pb-2 border-b">
                        <Label className="text-sm font-normal italic">Campo Original</Label>
                        <Label className="text-sm font-normal italic">Alias</Label>
                        <div className="w-9"></div>
                      </div>

                      {fieldMappings.map((mapping, index) => (
                        <div
                          key={index}
                          className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-3 items-start sm:items-center pb-3 sm:pb-0 border-b sm:border-b-0 last:border-b-0"
                        >
                          <div
                            className={`space-y-1 sm:space-y-0 ${
                              !mapping.enabled ? 'opacity-60' : ''
                            }`}
                          >
                            <div className="flex items-center justify-between sm:block">
                              <Label className="text-sm font-normal sm:hidden italic">
                                Campo Original
                              </Label>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => handleDeselectFieldMapping(index)}
                                className={`h-8 w-8 p-0 sm:hidden hover:bg-muted/10 ${
                                  mapping.enabled ? 'text-red-600' : 'text-muted-foreground'
                                }`}
                                aria-label={
                                  mapping.enabled ? 'Desactivar campo' : 'Reactivar campo'
                                }
                              >
                                {mapping.enabled ? (
                                  <X className="h-4 w-4" />
                                ) : (
                                  <Check className="h-4 w-4" />
                                )}
                              </Button>
                            </div>
                            <div className="h-9 flex items-center">
                              <span
                                className={`text-sm flex-1 ${
                                  !mapping.enabled ? 'text-muted-foreground' : ''
                                }`}
                              >
                                {mapping.originalField}
                              </span>
                            </div>
                          </div>
                          <div className="space-y-1 sm:space-y-0">
                            <Label
                              className={`text-sm font-normal sm:hidden italic ${
                                !mapping.enabled ? 'text-muted-foreground' : ''
                              }`}
                            >
                              Alias
                            </Label>
                            <Input
                              value={mapping.alias}
                              onChange={(e) =>
                                handleFieldMappingChange(index, 'alias', e.target.value)
                              }
                              placeholder="Nombre a mostrar..."
                              className={`h-9 ${
                                !mapping.enabled ? 'pointer-events-none opacity-60 bg-muted/10' : ''
                              }`}
                              disabled={!mapping.enabled}
                              readOnly={!mapping.enabled}
                              tabIndex={mapping.enabled ? 0 : -1}
                              aria-disabled={!mapping.enabled}
                            />
                          </div>
                          <div className="flex sm:block justify-end">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => handleDeselectFieldMapping(index)}
                              className={`hidden sm:flex h-9 w-9 p-0 hover:bg-muted/10 ${
                                mapping.enabled ? 'text-red-600' : 'text-muted-foreground'
                              }`}
                              aria-label={mapping.enabled ? 'Desactivar campo' : 'Reactivar campo'}
                            >
                              {mapping.enabled ? (
                                <X className="h-4 w-4" />
                              ) : (
                                <Check className="h-4 w-4" />
                              )}
                            </Button>
                          </div>
                        </div>
                      ))}

                      {mappingError && (
                        <p className="text-xs mt-1" style={{ color: 'var(--color-error)' }}>
                          {mappingError}
                        </p>
                      )}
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
                  <SelectTrigger className="h-9 !w-full cursor-pointer">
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
                <div className="grid grid-cols-1 gap-4">
                  <div className="space-y-2">
                    <Label className="text-sm font-medium">Periodicidad</Label>
                    <Select
                      value={syncFrequency}
                      onValueChange={(v) => handleSyncConfigChange('syncFrequency', v)}
                    >
                      <SelectTrigger className="h-9 !w-full cursor-pointer">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="daily">Cada día</SelectItem>
                        <SelectItem value="weekly">Cada semana</SelectItem>
                        <SelectItem value="monthly">Cada mes</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}
            </Card>

            {/*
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
            */}
          </div>

          <DialogFooter className="gap-2 pt-4">
            <Button
              variant="outline"
              onClick={() => handleOpenChange(false)}
              type="button"
              className={`whitespace-nowrap cursor-pointer bg-white gap-2 text-[var(--color-error)] hover:bg-[var(--color-error)]/5 hover:border-[var(--color-error)]/50`}
            >
              <span className="text-[var(--color-error)]">{common.cancel}</span>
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
