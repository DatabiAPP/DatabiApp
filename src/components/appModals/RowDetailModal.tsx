'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { FileText, Info, Sliders } from 'lucide-react';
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
import { getGeneralInfoSchema, getTableAliasEntry } from '@ikxvxn/databi-sharedtypes';
import { getFieldAliasForSource, getParamAliasForSource } from '@/i18n/sourceAliases';
import {
  getLogicalExpressionsByName,
  localizeLogicalExpression as getLocalizedLogicalExpression,
} from '@/lib/utils';
import { resolveOriginKey } from '@/config/visibleSchema';
import type { IGeoAncestry } from '@/api/geoService';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

type Tab = 'general' | 'params';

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

function needsFullWidth(parameter: VirtualParam): boolean {
  const name = parameter.name.toLowerCase();
  return parameter.parameterType === 'geolocation' || name === 'observations' || name === 'contact';
}

/**
 * Conserva la relación visual entre parámetros que forman una pareja.
 * Si uno de los dos necesita espacio adicional, ambos ocupan la fila completa.
 */
function getParameterGridClass(parameters: VirtualParam[], index: number): string {
  const pairStart = index - (index % 2);
  const pair = parameters.slice(pairStart, pairStart + 2);
  const isLastUnpaired = pair.length === 1;
  return isLastUnpaired || pair.some(needsFullWidth) ? 'sm:col-span-2' : '';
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
  // Ancestry completo (provincia/cantón/distrito) de los params geolocation recién elegidos
  // en la cascada, para reflejarlos de inmediato en "Información General" tras guardar sin
  // esperar a que el backend los vuelva a resolver.
  const [resolvedGeoByParam, setResolvedGeoByParam] = useState<Record<string, IGeoAncestry>>({});
  const savedParamValuesRef = useRef<Record<string, unknown>>({});

  useEffect(() => {
    if (!open) setActiveTab('general');
  }, [open]);

  // Curación de "Información General" para esta tabla (si existe); si no, se usa el
  // fallback genérico con todas las columnas visibles del schema.
  const origin = useMemo(() => resolveOriginKey(sourceKey), [sourceKey]);
  const generalSpec = useMemo(() => getGeneralInfoSchema(origin, tableName), [origin, tableName]);
  const aliasEntry = useMemo(() => getTableAliasEntry(origin, tableName), [origin, tableName]);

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
    savedParamValuesRef.current = initial;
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
  const logicalExpressionsByName = useMemo(
    () => getLogicalExpressionsByName(origin, tableName, virtualParams),
    [origin, tableName, virtualParams]
  );
  const generalItems = useMemo(() => {
    if (!generalSpec) return undefined;

    const items = [...generalSpec];
    const includedParams = new Set(
      items.filter((item) => item.kind === 'param').map((item) => item.name)
    );
    for (const name of logicalExpressionsByName.keys()) {
      if (!includedParams.has(name)) items.push({ kind: 'param', name });
    }
    return items;
  }, [generalSpec, logicalExpressionsByName]);
  const editableVirtualParams = virtualParams.filter(
    (param) => param.populationMethod !== 'logical_rule'
  );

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
          : { updated: [], errors: [], values: {} };

      if (result.updated.length > 0) {
        const savedValues = Object.fromEntries(
          result.updated.map((name) => [name, resolvedGeoByParam[name] ?? result.values[name]])
        );
        const allSavedValues = { ...result.values, ...savedValues };
        setParamValues((prev) => ({ ...prev, ...allSavedValues }));
        setTouchedParams((prev) => {
          const next = new Set(prev);
          result.updated.forEach((name) => next.delete(name));
          return next;
        });
        result.updated.forEach((name) => {
          savedParamValuesRef.current[name] = paramValues[name];
        });
        onSaved?.(allSavedValues);
      }

      if (result.errors.length > 0) {
        setParamValues((prev) => {
          const next = { ...prev };
          result.errors.forEach(({ paramName }) => {
            next[paramName] = savedParamValuesRef.current[paramName];
          });
          return next;
        });
        setTouchedParams((prev) => {
          const next = new Set(prev);
          result.errors.forEach(({ paramName }) => next.delete(paramName));
          return next;
        });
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
      setParamValues((prev) => ({ ...prev, ...savedParamValuesRef.current }));
      setTouchedParams(new Set());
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
            <SeccionTitleGroup title={pageTexts.detailModalTitle} Icon={FileText} />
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
                {generalItems
                  ? generalItems.map((item) => {
                      const value =
                        item.kind === 'field'
                          ? formatValue(row?.[item.key])
                          : item.kind === 'param'
                            ? formatValue(paramValues[item.name])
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
                          <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                            {label}
                            {item.kind === 'param' && logicalExpressionsByName.has(item.name) && (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <span
                                    className="inline-flex text-muted-foreground"
                                    aria-label="Regla lógica"
                                  >
                                    <Info className="size-3.5" aria-hidden="true" />
                                  </span>
                                </TooltipTrigger>
                                <TooltipContent side="top">
                                  {getLocalizedLogicalExpression(
                                    logicalExpressionsByName.get(item.name)!,
                                    sourceKey,
                                    tableName
                                  )}
                                </TooltipContent>
                              </Tooltip>
                            )}
                          </p>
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
                {!generalItems && visibleColumns.length === 0 && (
                  <p className="col-span-2 text-sm text-muted-foreground">
                    {pageTexts.noAdditionalFields}
                  </p>
                )}
              </div>
            )}

            {/* Tab: Parámetros (editable) */}
            {activeTab === 'params' && (
              <div className="flex flex-col flex-1 min-h-0">
                {editableVirtualParams.length === 0 ? (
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
                    <div className="grid grid-cols-1 content-start sm:grid-cols-2 gap-4 overflow-y-auto p-1 min-h-0 flex-1">
                      {editableVirtualParams.map((vp, index) => {
                        return (
                          // key incluye rowKey para remontar los editores y resetear su estado
                          // interno de cascada geo al cambiar de fila.
                          <div
                            key={`${rowKey ?? 'pending'}-${vp.id}`}
                            className={`flex flex-col gap-1.5 ${getParameterGridClass(editableVirtualParams, index)}`}
                          >
                            <Label className="flex items-center gap-1.5">
                              {paramLabel(vp.name)}
                            </Label>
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
                                onChange={(v) => handleParamChange(vp.name, v)}
                                disabled={saving || !rowKey}
                                error={fieldErrors[vp.name]}
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {editableVirtualParams.length > 0 && (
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
                    )}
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
