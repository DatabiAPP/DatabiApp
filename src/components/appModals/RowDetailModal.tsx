'use client';

import { useEffect, useMemo, useState } from 'react';
import { Sliders } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { SeccionTitleGroup } from '@/components/seccionTitleGroups';
import { EmptyState } from '@/components/emptyState';
import { ActionButton } from '@/components/ui/action-button';
import { Label } from '@/components/ui/label';
import { getLocaleTexts } from '@/i18n';
import { updateRowParams } from '@/api/tableDataService';
import { ParamValueEditor } from '@/components/appModals/rowDetailModalComponents/ParamValueEditor';
import { GeoParamEditor } from '@/components/appModals/rowDetailModalComponents/GeoParamEditor';
import type { TableColumn } from '@/types/tableViewer';
import type { VirtualParam } from '@ikxvxn/databi-sharedtypes';
import { getFieldAliasForSource, getParamAliasForSource } from '@/i18n/sourceAliases';
import { resolveOriginKey } from '@/config/visibleSchema';
import { getGeneralInfoSpec, getMergedParamNames } from '@/config/rowDetailSchema';
import { useResolvedGeoLocation } from '@/hooks/useResolvedGeoLocation';

type Tab = 'general' | 'params' | 'configure';

export interface RowDetailModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  row: Record<string, unknown> | null;
  columns: TableColumn[];
  virtualParams: VirtualParam[];
  /** Id de la conexión (ExternalDb) actual, requerido para poder guardar cambios de params. */
  externalDbId: string;
  /** Nombre de la tabla actual, requerido para poder guardar cambios de params y resolver alias. */
  tableName: string;
  /** Origen de la fuente de datos, usado para resolver alias de campos/params por tabla. */
  sourceKey?: string | number;
  /** Valor de la clave única de la fila (campo isKey), o null si la tabla no tiene una definida. */
  rowKey: string | null;
  /** true mientras el schema de la tabla (y por lo tanto el campo isKey) todavía se está cargando. */
  rowKeyLoading?: boolean;
  /** Callback tras un guardado exitoso (parcial o total) con los valores que sí se guardaron. */
  onSaved?: (updatedValues: Record<string, unknown>) => void;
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
  externalDbId,
  tableName,
  sourceKey,
  rowKey,
  rowKeyLoading = false,
  onSaved,
}: RowDetailModalProps) {
  const [activeTab, setActiveTab] = useState<Tab>('general');
  const locale = getLocaleTexts();
  const pageTexts = locale.pages.dataViewer;
  const editUi = pageTexts.editParams;

  // Valores en edición por nombre de param, y cuáles fueron tocados por el usuario.
  const [paramValues, setParamValues] = useState<Record<string, unknown>>({});
  const [touchedParams, setTouchedParams] = useState<Set<string>>(new Set());
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) setActiveTab('general');
  }, [open]);

  // Curación de "Información General" para esta tabla (si existe); si no, se usa el
  // fallback genérico con todas las columnas visibles del schema.
  const origin = useMemo(() => resolveOriginKey(sourceKey), [sourceKey]);
  const generalSpec = useMemo(() => getGeneralInfoSpec(origin, tableName), [origin, tableName]);
  const mergedParamNames = useMemo(
    () => (generalSpec ? getMergedParamNames(generalSpec) : new Set<string>()),
    [generalSpec]
  );

  // VirtualParams que quedan en el tab de solo lectura "Parámetros": todos, salvo los ya
  // cubiertos por la curación de "Información General". La edición de TODOS los params
  // (incluidos los mostrados en Información General) vive en "Configuración de Parámetros".
  const remainingParams = useMemo(
    () =>
      mergedParamNames.size > 0
        ? virtualParams.filter((vp) => !mergedParamNames.has(vp.name))
        : virtualParams,
    [virtualParams, mergedParamNames]
  );

  // Reinicia el estado de edición al abrir una fila distinta, o cuando llega la lista
  // de virtualParams (puede resolver después de que el modal ya esté abierto).
  // `row` se excluye a propósito: tras guardar, el padre reemplaza `row` con una nueva
  // referencia que ya incluye los valores guardados, y no queremos pisar otras ediciones
  // en curso que el usuario no haya guardado todavía.
  useEffect(() => {
    const initial: Record<string, unknown> = {};
    for (const vp of virtualParams) {
      initial[vp.name] = row?.[vp.name];
    }
    setParamValues(initial);
    setTouchedParams(new Set());
    setFieldErrors({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rowKey, open, virtualParams]);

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

  const geoPartParamName = useMemo(
    () => generalSpec?.find((item) => item.kind === 'geoPart')?.paramName,
    [generalSpec]
  );
  const geoResolution = useResolvedGeoLocation(
    geoPartParamName ? row?.[geoPartParamName] : undefined
  );

  function geoPartValue(part: 'provincia' | 'canton' | 'distrito'): string {
    if (geoResolution.resolving) return '...';
    const entity = geoResolution[part];
    return entity?.nombre ?? '-';
  }

  const visibleColumns = columns.filter((col) => hasValue(row?.[col.key]));

  const hasPendingChanges = touchedParams.size > 0;

  const handleParamChange = (name: string, value: unknown) => {
    setParamValues((prev) => ({ ...prev, [name]: value }));
    setTouchedParams((prev) => new Set(prev).add(name));
    setFieldErrors((prev) => {
      if (!prev[name]) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
  };

  const canSave = useMemo(
    () => hasPendingChanges && !saving && !!externalDbId && !!tableName && !!rowKey,
    [hasPendingChanges, saving, externalDbId, tableName, rowKey]
  );

  const handleSave = async () => {
    if (!rowKey) return;

    const values = Object.fromEntries(
      Array.from(touchedParams).map((name) => [name, paramValues[name]])
    );

    setSaving(true);
    try {
      const result = await updateRowParams(externalDbId, tableName, rowKey, values);

      if (result.updated.length > 0) {
        const savedValues = Object.fromEntries(
          result.updated.map((name) => [name, paramValues[name]])
        );
        setTouchedParams((prev) => {
          const next = new Set(prev);
          result.updated.forEach((name) => next.delete(name));
          return next;
        });
        onSaved?.(savedValues);
      }

      if (result.errors.length > 0) {
        setFieldErrors((prev) => {
          const next = { ...prev };
          result.errors.forEach((e) => {
            next[e.paramName] = e.message;
          });
          return next;
        });
        toast.warning(
          editUi.savePartialError.replace(
            '{params}',
            result.errors.map((e) => e.paramName).join(', ')
          )
        );
      } else if (result.updated.length > 0) {
        toast.success(editUi.saveSuccess);
      }
    } catch {
      toast.error(editUi.saveError);
    } finally {
      setSaving(false);
    }
  };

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
              <button
                onClick={() => setActiveTab('configure')}
                className={`pb-2 text-sm font-medium transition-colors ${
                  activeTab === 'configure'
                    ? 'border-b-2 border-primary text-primary'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {pageTexts.configureParams}
              </button>
            </div>

            {/* Tab: Información General */}
            {activeTab === 'general' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 overflow-y-auto">
                {generalSpec
                  ? generalSpec.map((item) => {
                      const value =
                        item.kind === 'field'
                          ? formatValue(row?.[item.key])
                          : item.kind === 'param'
                            ? formatValue(row?.[item.name])
                            : geoPartValue(item.part);
                      const label =
                        item.kind === 'field'
                          ? fieldLabel(item.key, capitalize(item.key))
                          : item.kind === 'param'
                            ? paramLabel(item.name)
                            : item.label;
                      const itemKey =
                        item.kind === 'geoPart'
                          ? `${item.paramName}-${item.part}`
                          : item.kind === 'field'
                            ? item.key
                            : item.name;
                      return (
                        <div key={itemKey} className="flex flex-col gap-1">
                          <p className="text-xs text-muted-foreground">{label}</p>
                          <p className="text-sm font-medium">{value}</p>
                        </div>
                      );
                    })
                  : visibleColumns.map((col) => (
                      <div key={col.key} className="flex flex-col gap-1">
                        <p className="text-xs text-muted-foreground">
                          {fieldLabel(col.key, capitalize(col.label))}
                        </p>
                        <p className="text-sm font-medium">{formatValue(row?.[col.key])}</p>
                      </div>
                    ))}
                {!generalSpec && visibleColumns.length === 0 && (
                  <p className="col-span-2 text-sm text-muted-foreground">
                    {pageTexts.noAdditionalFields}
                  </p>
                )}
              </div>
            )}

            {/* Tab: Parámetros (solo lectura) */}
            {activeTab === 'params' && (
              <div className="flex flex-col flex-1 min-h-0">
                {remainingParams.length === 0 ? (
                  <div className="flex flex-col flex-1 items-center justify-center">
                    <EmptyState text={pageTexts.noConfiguredParams} icon={<Sliders />} />
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 overflow-y-auto">
                    {remainingParams.map((vp) => (
                      <div key={vp.id} className="flex flex-col gap-1">
                        <p className="text-xs text-muted-foreground">{paramLabel(vp.name)}</p>
                        <p className="text-sm font-medium">{formatValue(row?.[vp.name])}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Tab: Configuración de Parámetros (editable, incluye todos los VirtualParams) */}
            {activeTab === 'configure' && (
              <div className="flex flex-col flex-1 min-h-0">
                {virtualParams.length === 0 ? (
                  <div className="flex flex-col flex-1 items-center justify-center">
                    <EmptyState text={pageTexts.noConfiguredParams} icon={<Sliders />} />
                  </div>
                ) : (
                  <>
                    {!rowKey && (
                      <p
                        className={`text-xs mb-2 ${rowKeyLoading ? 'text-muted-foreground' : 'text-destructive'}`}
                      >
                        {rowKeyLoading ? editUi.loadingRowKey : editUi.noRowKey}
                      </p>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 overflow-y-auto">
                      {virtualParams.map((vp) => (
                        // key incluye rowKey para remontar los editores (y resetear su estado
                        // interno de cascada geo) al cambiar de fila.
                        <div
                          key={`${rowKey ?? 'pending'}-${vp.id}`}
                          className="flex flex-col gap-1.5"
                        >
                          <Label>{paramLabel(vp.name)}</Label>
                          {vp.parameterType === 'geolocation' ? (
                            <GeoParamEditor
                              value={paramValues[vp.name]}
                              onChange={(v) => handleParamChange(vp.name, v)}
                              disabled={saving || !rowKey}
                              error={fieldErrors[vp.name]}
                            />
                          ) : (
                            <ParamValueEditor
                              vp={vp}
                              value={paramValues[vp.name]}
                              onChange={(v) => handleParamChange(vp.name, v)}
                              disabled={saving || !rowKey}
                              error={fieldErrors[vp.name]}
                            />
                          )}
                        </div>
                      ))}
                    </div>

                    <div className="flex justify-end pt-4 mt-auto">
                      <ActionButton
                        variant="primary"
                        color="primary"
                        onClick={handleSave}
                        disabled={!canSave}
                        loading={saving}
                        type="button"
                      >
                        {saving ? editUi.savingButton : editUi.saveButton}
                      </ActionButton>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
