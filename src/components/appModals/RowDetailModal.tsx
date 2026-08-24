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
import { updateVirtualParam } from '@/api/virtualParamService';
import { ParamValueEditor } from '@/components/appModals/rowDetailModalComponents/ParamValueEditor';
import { GeoParamEditor } from '@/components/appModals/rowDetailModalComponents/GeoParamEditor';
import type { TableColumn } from '@/types/tableViewer';
import type { VirtualParam, IGeneralInfoItem } from '@ikxvxn/databi-sharedtypes';
import { getGeneralInfoSchema, getTableAliasEntry } from '@ikxvxn/databi-sharedtypes';
import { getFieldAliasForSource, getParamAliasForSource } from '@/i18n/sourceAliases';
import { resolveOriginKey } from '@/config/visibleSchema';
import type { IGeoAncestry } from '@/api/geoService';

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
  /** Callback tras persistir cambios de configuración de un VirtualParam (p. ej. categorías nuevas),
   * para que el padre actualice su lista cacheada y no se pierda al reabrir el modal. */
  onParameterUpdated?: (parameter: VirtualParam) => void;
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

/** Nombres de VirtualParams cubiertos por la curación de "Información General" (se excluyen del tab "Parámetros"). */
function getMergedParamNames(spec: IGeneralInfoItem[]): Set<string> {
  const names = new Set<string>();
  for (const item of spec) {
    if (item.kind === 'param') names.add(item.name);
    if (item.kind === 'geoPart') names.add(item.paramName);
  }
  return names;
}

const GEO_PART_LABELS: Record<'provincia' | 'canton' | 'distrito', string> = {
  provincia: 'Provincia',
  canton: 'Cantón',
  distrito: 'Distrito',
};

/** Valor de un VirtualParam regular: prueba `row.virtualParams` (anidado) y cae al plano `row[name]`. */
function getParamValue(row: Record<string, unknown> | null, name: string): unknown {
  const params = row?.virtualParams as Record<string, unknown> | undefined;
  const nested = params?.[name];
  return nested !== undefined ? nested : row?.[name];
}

/** Parte (provincia/cantón/distrito) ya resuelta de un VirtualParam de tipo geolocation:
 * `row.virtualParams[paramName]` viene como `{ provincia, canton, distrito }` con `.nombre`. */
function getGeoPartValue(
  row: Record<string, unknown> | null,
  paramName: string,
  part: 'provincia' | 'canton' | 'distrito'
): string | undefined {
  const params = row?.virtualParams as
    | Record<string, Record<string, { nombre?: string }>>
    | undefined;
  return params?.[paramName]?.[part]?.nombre;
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
  onParameterUpdated,
}: RowDetailModalProps) {
  const [activeTab, setActiveTab] = useState<Tab>('general');
  const locale = getLocaleTexts();
  const pageTexts = locale.pages.dataViewer;
  const editUi = pageTexts.editParams;

  // Valores en edición por nombre de param, y cuáles fueron tocados por el usuario.
  const [paramValues, setParamValues] = useState<Record<string, unknown>>({});
  const [categoryValues, setCategoryValues] = useState<Record<string, string[]>>({});
  const [touchedParams, setTouchedParams] = useState<Set<string>>(new Set());
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  // Ancestry completo (provincia/cantón/distrito) de los params geolocation recién elegidos
  // en la cascada, para reflejarlos de inmediato en "Información General" tras guardar sin
  // esperar a que el backend los vuelva a resolver.
  const [resolvedGeoByParam, setResolvedGeoByParam] = useState<Record<string, IGeoAncestry>>({});

  useEffect(() => {
    if (!open) setActiveTab('general');
  }, [open]);

  // Curación de "Información General" para esta tabla (si existe); si no, se usa el
  // fallback genérico con todas las columnas visibles del schema.
  const origin = useMemo(() => resolveOriginKey(sourceKey), [sourceKey]);
  const generalSpec = useMemo(() => getGeneralInfoSchema(origin, tableName), [origin, tableName]);
  const aliasEntry = useMemo(() => getTableAliasEntry(origin, tableName), [origin, tableName]);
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
      initial[vp.name] = getParamValue(row, vp.name);
    }
    setParamValues(initial);
    setCategoryValues(
      Object.fromEntries(virtualParams.map((vp) => [vp.name, vp.categories ?? []]))
    );
    setTouchedParams(new Set());
    setFieldErrors({});
    setResolvedGeoByParam({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rowKey, open, virtualParams]);

  /** Formatea el valor de una celda. */
  function formatValue(value: unknown): string {
    if (value === null || value === undefined) return '-';
    if (typeof value === 'boolean') return value ? 'Sí' : 'No';
    if (typeof value === 'object') {
      const geo = value as {
        provincia?: { nombre?: string };
        canton?: { nombre?: string };
        distrito?: { nombre?: string };
      };
      if (geo.provincia?.nombre && geo.canton?.nombre && geo.distrito?.nombre) {
        return `${geo.provincia.nombre} > ${geo.canton.nombre} > ${geo.distrito.nombre}`;
      }
      return JSON.stringify(value);
    }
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
  const calculatedColumns = columns.filter((col) => col.computed === true);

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

  // Persiste la categoría nueva de inmediato (PUT), separado del guardado de valores de fila
  // (PATCH). El backend solo aplica cambios de `categories` cuando el VirtualParam está en
  // estado 'configuring' o 'error'; si está 'running', primero hay que transicionarlo a
  // 'configuring' (el propio `status` sí es editable en cualquier estado) y luego actualizar
  // las categorías. Al guardar el próximo valor de fila, el backend regresa el status a 'running'.
  const handleCategoriesChange = async (name: string, categories: string[]) => {
    const parameter = virtualParams.find((vp) => vp.name === name);
    if (!parameter) return;

    if (parameter.status === 'initializing' || parameter.status === 'deleting') {
      toast.error(editUi.categoriesLocked);
      throw new Error('category_update_locked');
    }

    try {
      const target =
        parameter.status === 'running'
          ? await updateVirtualParam(parameter.id, { status: 'configuring' })
          : parameter;

      const updated = await updateVirtualParam(target.id, { categories });

      if ((updated.categories ?? []).length !== categories.length) {
        toast.error(editUi.categoriesLocked);
        throw new Error('category_update_locked');
      }

      setCategoryValues((prev) => ({ ...prev, [name]: updated.categories ?? categories }));
      onParameterUpdated?.(updated);
      toast.success(editUi.saveSuccess);
    } catch (err) {
      if (!(err instanceof Error) || err.message !== 'category_update_locked') {
        toast.error(editUi.saveError);
      }
      throw err;
    }
  };

  const canSave = useMemo(
    () => hasPendingChanges && !saving && !!externalDbId && !!tableName && !!rowKey,
    [hasPendingChanges, saving, externalDbId, tableName, rowKey]
  );

  const handleSave = async () => {
    if (!rowKey) return;

    setSaving(true);
    try {
      const values = Object.fromEntries(
        Array.from(touchedParams)
          .map((name) => [name, paramValues[name]] as const)
          .filter(([, value]) => value !== undefined)
      );
      const result =
        Object.keys(values).length > 0
          ? await updateRowParams(externalDbId, tableName, rowKey, values)
          : { updated: [], errors: [] };

      if (result.updated.length > 0) {
        const savedValues = Object.fromEntries(
          result.updated.map((name) => [name, resolvedGeoByParam[name] ?? paramValues[name]])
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
                            ? formatValue(getParamValue(row, item.name))
                            : formatValue(getGeoPartValue(row, item.paramName, item.part));
                      const label =
                        item.kind === 'field'
                          ? (aliasEntry?.fields?.[item.key] ?? capitalize(item.key))
                          : item.kind === 'param'
                            ? (aliasEntry?.paramAliases?.[item.name] ?? capitalize(item.name))
                            : GEO_PART_LABELS[item.part];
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
                {generalSpec &&
                  calculatedColumns.map((col) => (
                    <div key={col.key} className="flex flex-col gap-1">
                      <p className="text-xs text-muted-foreground">{col.label}</p>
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
                        <p className="text-sm font-medium">
                          {formatValue(getParamValue(row, vp.name))}
                        </p>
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
                              onResolvedChange={(ancestry) =>
                                setResolvedGeoByParam((prev) => {
                                  if (!ancestry) {
                                    const next = { ...prev };
                                    delete next[vp.name];
                                    return next;
                                  }
                                  return { ...prev, [vp.name]: ancestry };
                                })
                              }
                              disabled={saving || !rowKey}
                              error={fieldErrors[vp.name]}
                            />
                          ) : (
                            <ParamValueEditor
                              vp={vp}
                              value={paramValues[vp.name]}
                              categories={categoryValues[vp.name] ?? vp.categories ?? []}
                              onChange={(v) => handleParamChange(vp.name, v)}
                              onCategoriesChange={(categories) =>
                                handleCategoriesChange(vp.name, categories)
                              }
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
