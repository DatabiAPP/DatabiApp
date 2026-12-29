'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, CircleAlert, FileText, Info, Sliders } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import StandardModalContent from '@/components/appModals/StandardModalContent';
import { ExpandableListItem } from '@/components/expandableListItem';
import { StatItem } from '@/components/statItem';
import { EmptyState } from '@/components/emptyState';
import { Label } from '@/components/ui/label';
import { getLocaleTexts } from '@/i18n';
import { updateRowParams } from '@/api/tableDataService';
import { useHasChanges } from '@/hooks/useHasChanges';
import { formatDateDDMMYYYYInTimeZone } from '@/utils/dateFormatting';
import { isMissingParameterValue } from '@/utils/parameterValue';
import { formatPricingPercentage, formatPublicPriceFormula, isPricingPercentage } from '@/utils/pricingPercentage';
import { ParamValueEditor } from '@/components/appModals/rowDetailModalComponents/ParamValueEditor';
import { GeoParamEditor } from '@/components/appModals/rowDetailModalComponents/GeoParamEditor';
import type { TableColumn } from '@/types/tableViewer';
import {
  COSTA_RICA_COUNTRY_CODE,
  CUSTOMER_COUNTRY_PARAM,
  CUSTOMER_CONTACT_EMAIL_PARAM,
  CUSTOMER_LOCATION_PARAM,
  CUSTOMER_TYPE_PARAM,
  TypeOfOriginEnum,
  getGeneralInfoSchema,
  getSuggestedClientType,
  getTableAliasEntry,
  getTableValueAlias,
  hasEmailFormat,
  requiresEmailFormat,
  type VirtualParam,
} from '@ikxvxn/databi-sharedtypes';
import { getFieldAliasForSource, getParamAliasForSource } from '@/i18n/sourceAliases';
import { useCountries } from '@/hooks/useCountries';
import {
  getLogicalExpressionsByName,
  hasLogicalOperation,
  localizeLogicalExpression as getLocalizedLogicalExpression,
} from '@/lib/utils';
import { getTableInfo, resolveOriginKey } from '@/config/visibleSchema';
import type { IGeoAncestry } from '@/api/geoService';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import ModalFooter from './ModalFooter';
import DetailField from './DetailField';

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
  displayTimeZone?: string;
  canEditRows?: boolean;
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

function hasClientTypeValue(value: unknown): value is string {
  return typeof value === 'string' && hasValue(value);
}

function matchesParamName(actualName: string, expectedName: string): boolean {
  return actualName.trim().toLowerCase() === expectedName.toLowerCase();
}

function isClientTypeParamName(name: string): boolean {
  return matchesParamName(name, CUSTOMER_TYPE_PARAM) || matchesParamName(name, 'customerType');
}

function normalizeCountryCode(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.trim() === '') return undefined;
  return value.trim().toUpperCase();
}

const GEO_PART_LABELS: Record<'provincia' | 'canton' | 'distrito', string> = {
  provincia: 'Provincia',
  canton: 'Cantón',
  distrito: 'Distrito',
};

type GeneralInfoItem =
  | { kind: 'field'; key: string }
  | { kind: 'param'; name: string }
  | { kind: 'geoPart'; paramName: string; part: 'provincia' | 'canton' | 'distrito' };

type CustomerInfoSectionKey = 'identification' | 'contact' | 'financial' | 'commercial';
const CONSOLIDATED_CUSTOMER_PARAM = 'consolidatedCustomer';

function getCustomerInfoSection(item: GeneralInfoItem): CustomerInfoSectionKey {
  if (item.kind === 'geoPart') return 'contact';

  const key = item.kind === 'field' ? item.key : item.name;
  if (['Id', 'TimeCreated', 'Name', 'FullName', 'alias', 'economicGroup'].includes(key)) {
    return 'identification';
  }
  if (
    [
      'country',
      'location',
      'postalCode',
      'Phone',
      'Email',
      CUSTOMER_CONTACT_EMAIL_PARAM,
      'contact',
      'observations',
    ].includes(key)
  ) {
    return 'contact';
  }
  if (
    [
      'personalIdType',
      'personalId',
      'personalEmail',
      'clientType',
      'customerType',
      'consolidatedCustomer',
      'geoZone',
      'segment',
      'zone',
      'route',
      'category',
      'executive',
      'activeAnalysis',
      'IsActive',
      'Sublevel',
    ].includes(key)
  ) {
    return 'commercial';
  }
  return 'financial';
}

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

function shouldKeepHalfWidth(parameter: VirtualParam): boolean {
  return isPricingPercentage(parameter.name);
}

/**
 * Conserva la relación visual entre parámetros que forman una pareja.
 * Si uno de los dos necesita espacio adicional, ambos ocupan la fila completa.
 */
function getParameterGridClass(parameters: VirtualParam[], index: number): string {
  const pairStart = index - (index % 2);
  const pair = parameters.slice(pairStart, pairStart + 2);
  const current = parameters[index];
  const isLastUnpaired = pair.length === 1 && !shouldKeepHalfWidth(current);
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
    Record<string, Record<string, { nombre?: string }>> | undefined;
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
  displayTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone,
  canEditRows = false,
  rowKey,
  rowKeyLoading = false,
  onSaved,
}: RowDetailModalProps) {
  const [activeTab, setActiveTab] = useState<Tab>('general');
  const locale = getLocaleTexts();
  const pageTexts = locale.pages.dataViewer;
  const editUi = pageTexts.editParams;
  const { countries } = useCountries();
  const isCustomerTable = tableName.trim().toLowerCase() === 'customer';
  const schemaTableName = isCustomerTable ? 'Customer' : tableName;
  const isQuickBooksSource = String(sourceKey) === String(TypeOfOriginEnum.quickbooks_desktop);
  const missingRequiredParameterNames = Array.isArray(row?.missingRequiredParameters)
    ? row.missingRequiredParameters.filter(
        (name): name is string => typeof name === 'string'
      )
    : [];

  // Valores en edición por nombre de param, línea base hidratada y estado de acordeón.
  const [paramValues, setParamValues] = useState<Record<string, unknown>>({});
  const [savedBaseline, setSavedBaseline] = useState<Record<string, unknown>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [pendingParamsExpanded, setPendingParamsExpanded] = useState(false);
  const { hasChanges, setOriginal, resetOriginal } = useHasChanges(paramValues);
  // Ancestry completo (provincia/cantón/distrito) de los params geolocation recién elegidos
  // en la cascada, para reflejarlos de inmediato en "Información General" tras guardar sin
  // esperar a que el backend los vuelva a resolver.
  const [resolvedGeoByParam, setResolvedGeoByParam] = useState<Record<string, IGeoAncestry>>({});
  const savedParamValuesRef = useRef<Record<string, unknown>>({});
  const autoSuggestedClientTypeRef = useRef<string | undefined>(undefined);
  const initializedParamsRef = useRef<string | null>(null);
  const detailContentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      setActiveTab('general');
      setIsEditing(false);
      setPendingParamsExpanded(false);
      resetOriginal();
    }
  }, [open, resetOriginal]);

  useEffect(() => {
    setPendingParamsExpanded(false);
  }, [rowKey]);

  useEffect(() => {
    if (!canEditRows) {
      setActiveTab('general');
      setIsEditing(false);
    }
  }, [canEditRows]);

  // Curación de "Información General" para esta tabla (si existe); si no, se usa el
  // fallback genérico con todas las columnas visibles del schema.
  const origin = useMemo(() => resolveOriginKey(sourceKey), [sourceKey]);
  const presentation = getTableInfo(origin, schemaTableName)?.detailPresentation;
  const generalSpec = useMemo(
    () => getGeneralInfoSchema(origin, schemaTableName),
    [origin, schemaTableName]
  );
  const aliasEntry = useMemo(
    () => getTableAliasEntry(origin, schemaTableName),
    [origin, schemaTableName]
  );

  // Reinicia el estado de edición al abrir una fila distinta, o cuando llega la lista
  // de virtualParams (puede resolver después de que el modal ya esté abierto).
  // `row` se excluye a propósito: tras guardar, el padre reemplaza `row` con una nueva
  // referencia que ya incluye los valores guardados, y no queremos pisar otras ediciones
  // en curso que el usuario no haya guardado todavía.
  useEffect(() => {
    if (!open) {
      initializedParamsRef.current = null;
      return;
    }
    const paramsSignature = `${rowKey ?? ''}:${virtualParams.map((param) => `${param.id}:${param.name}`).join('|')}`;
    if (initializedParamsRef.current === paramsSignature) return;
    initializedParamsRef.current = paramsSignature;

    const initial: Record<string, unknown> = {};
    for (const vp of virtualParams) {
      initial[vp.name] = getParamValue(row, vp.name);
    }
    setParamValues(initial);
    savedParamValuesRef.current = initial;
    setSavedBaseline(initial);
    setOriginal(initial);
    setFieldErrors({});
    setResolvedGeoByParam({});
    setIsEditing(false);
    autoSuggestedClientTypeRef.current = undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rowKey, open, virtualParams, setOriginal]);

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
    if (matchesParamName(name, CONSOLIDATED_CUSTOMER_PARAM)) {
      return editUi.consolidatedCustomerLabel;
    }
    const fallback = capitalize(name);
    const resolved = getParamAliasForSource(sourceKey, tableName, name, fallback);
    return resolved === name ? fallback : resolved;
  }

  function formatFieldValue(key: string): string {
    const value = row?.[key];
    const aliased = getTableValueAlias(aliasEntry?.valueAliases?.[key], value);
    if (aliased !== undefined) return aliased;
    if (
      typeof value === 'string' &&
      /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?$/.test(value.trim())
    ) {
      return formatDateDDMMYYYYInTimeZone(value, displayTimeZone, formatValue(value));
    }
    return formatValue(value);
  }

  function formatParamValue(name: string, value: unknown): string {
    if (isPricingPercentage(name)) return formatPricingPercentage(value) ?? formatValue(value);
    if (matchesParamName(name, CUSTOMER_COUNTRY_PARAM) && typeof value === 'string') {
      const countryCode = normalizeCountryCode(value);
      return countries.find((country) => country.code === countryCode)?.name ?? formatValue(value);
    }
    return formatValue(value);
  }

  const visibleColumns = columns.filter((col) => hasValue(row?.[col.key]));
  const logicalExpressionsByName = useMemo(
    () => getLogicalExpressionsByName(origin, tableName, virtualParams),
    [origin, tableName, virtualParams]
  );
  const generalItems = useMemo(() => {
    if (!generalSpec) return undefined;

    const hasCanonicalClientType = generalSpec.some(
      (item) => item.kind === 'param' && matchesParamName(item.name, CUSTOMER_TYPE_PARAM)
    );
    const items = generalSpec.filter(
      (item) =>
        !(
          hasCanonicalClientType &&
          item.kind === 'param' &&
          matchesParamName(item.name, 'customerType')
        )
    );
    if (
      isCustomerTable &&
      virtualParams.some((param) => matchesParamName(param.name, CONSOLIDATED_CUSTOMER_PARAM)) &&
      !items.some(
        (item) => item.kind === 'param' && matchesParamName(item.name, CONSOLIDATED_CUSTOMER_PARAM)
      )
    ) {
      const aliasIndex = items.findIndex(
        (item) => item.kind === 'param' && matchesParamName(item.name, 'alias')
      );
      items.splice(aliasIndex >= 0 ? aliasIndex + 1 : 0, 0, {
        kind: 'param',
        name: CONSOLIDATED_CUSTOMER_PARAM,
      });
    }
    const includedParams = new Set(
      items.filter((item) => item.kind === 'param').map((item) => item.name)
    );
    for (const name of logicalExpressionsByName.keys()) {
      if (!includedParams.has(name)) items.push({ kind: 'param', name });
    }
    return items;
  }, [generalSpec, isCustomerTable, logicalExpressionsByName, virtualParams]);
  const editableVirtualParams = useMemo(
    () => virtualParams.filter((param) => param.populationMethod !== 'logical_rule'),
    [virtualParams]
  );
  const countryParamName = useMemo(
    () => virtualParams.find((param) => matchesParamName(param.name, CUSTOMER_COUNTRY_PARAM))?.name,
    [virtualParams]
  );
  const clientTypeParamName = useMemo(
    () =>
      virtualParams.find((param) => matchesParamName(param.name, CUSTOMER_TYPE_PARAM))?.name ??
      virtualParams.find((param) => matchesParamName(param.name, 'customerType'))?.name,
    [virtualParams]
  );
  const locationParamName = useMemo(
    () =>
      virtualParams.find((param) => matchesParamName(param.name, CUSTOMER_LOCATION_PARAM))?.name,
    [virtualParams]
  );
  const resolveCountryCode = useCallback(
    (value: unknown): string | undefined => {
      const record = value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
      const nestedCountry =
        record?.country && typeof record.country === 'object'
          ? (record.country as Record<string, unknown>)
          : null;
      const rawValue =
        typeof value === 'string'
          ? value
          : [
              record?.code,
              record?.countryCode,
              record?.name,
              nestedCountry?.code,
              nestedCountry?.name,
            ].find((candidate): candidate is string => typeof candidate === 'string');
      if (!rawValue || rawValue.trim() === '') return undefined;
      const normalizedValue = rawValue.trim().toUpperCase();
      const countryByCode = countries.find(
        (country) => country.code.trim().toUpperCase() === normalizedValue
      );
      if (countryByCode) return countryByCode.code;

      const countryByName = countries.find(
        (country) => country.name.trim().toLowerCase() === rawValue.trim().toLowerCase()
      );
      if (countryByName) return countryByName.code;

      if (normalizedValue === 'COSTA RICA') return COSTA_RICA_COUNTRY_CODE;
      return /^[A-Z]{2}$/.test(normalizedValue) ? normalizedValue : undefined;
    },
    [countries]
  );
  const orderedEditableVirtualParams = useMemo(() => {
    if (!presentation?.trailingParameters?.length) return editableVirtualParams;

    const trailingNames = new Set(presentation.trailingParameters);
    const trailingParams = editableVirtualParams.filter((param) => trailingNames.has(param.name));
    const regularParams = editableVirtualParams.filter((param) => !trailingNames.has(param.name));
    const orderedTrailingParams = presentation.trailingParameters
      .map((name) => trailingParams.find((param) => param.name === name))
      .filter((param): param is VirtualParam => param !== undefined);

    return [...regularParams, ...orderedTrailingParams];
  }, [editableVirtualParams, presentation]);
  const firstTrailingIndex = useMemo(
    () =>
      orderedEditableVirtualParams.findIndex(param => presentation?.trailingParameters?.includes(param.name)),
    [orderedEditableVirtualParams, presentation]
  );
  const inlineEditEnabled =
    canEditRows && (isCustomerTable || presentation?.inlineEdit === true);
  const generalInfoSections = useMemo(() => {
    if (!generalItems) return undefined;
    const itemsForDisplay = isEditing
      ? generalItems.filter((item) => item.kind !== 'geoPart')
      : generalItems;
    if (!isCustomerTable) {
      return [{ key: 'general', title: '', items: itemsForDisplay }];
    }

    const sectionTitles = pageTexts.customerInfoSections;
    const sections: Array<{
      key: CustomerInfoSectionKey;
      title: string;
      items: GeneralInfoItem[];
    }> = [
      { key: 'identification', title: sectionTitles.identification, items: [] },
      { key: 'contact', title: sectionTitles.contact, items: [] },
      { key: 'financial', title: sectionTitles.financial, items: [] },
      { key: 'commercial', title: sectionTitles.commercial, items: [] },
    ];

    for (const item of itemsForDisplay) {
      sections.find((section) => section.key === getCustomerInfoSection(item))?.items.push(item);
    }

    return sections.filter((section) => section.items.length > 0);
  }, [generalItems, isCustomerTable, isEditing, pageTexts.customerInfoSections]);

  const dirtyParamNames = useMemo(
    () =>
      Object.keys({ ...savedBaseline, ...paramValues }).filter(
        (name) => !Object.is(savedBaseline[name], paramValues[name]) &&
          JSON.stringify(savedBaseline[name]) !== JSON.stringify(paramValues[name])
      ),
    [paramValues, savedBaseline]
  );

  const handleParamChange = (name: string, value: unknown) => {
    if (isClientTypeParamName(name)) {
      autoSuggestedClientTypeRef.current = undefined;
    }
    setParamValues((prev) => ({ ...prev, [name]: value }));
    setFieldErrors((prev) => {
      if (!prev[name]) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
  };

  const handleCountryChange = (value: unknown) => {
    if (!countryParamName) return;
    const countryCode = resolveCountryCode(value);
    if (!countryCode) return;
    handleParamChange(countryParamName, countryCode);

    if (!clientTypeParamName) return;

    const currentClientType = paramValues[clientTypeParamName];
    const autoSuggested = autoSuggestedClientTypeRef.current;
    const canSuggest =
      !hasClientTypeValue(currentClientType) ||
      (typeof currentClientType === 'string' && currentClientType === autoSuggested);
    const suggestion = getSuggestedClientType(countryCode);

    if (canSuggest && suggestion) {
      autoSuggestedClientTypeRef.current = suggestion;
      setParamValues((prev) => ({ ...prev, [clientTypeParamName]: suggestion }));
    }
  };

  const canSave = useMemo(
    () => hasChanges && dirtyParamNames.length > 0 && !saving && !!externalDbId && !!tableName && !!rowKey,
    [hasChanges, dirtyParamNames.length, saving, externalDbId, tableName, rowKey]
  );
  const editableParamsByName = useMemo(() => {
    const paramsByName = new Map<string, VirtualParam>();
    for (const param of orderedEditableVirtualParams) {
      if (!isClientTypeParamName(param.name)) {
        paramsByName.set(param.name.trim().toLowerCase(), param);
      }
    }

    const clientTypeParam = orderedEditableVirtualParams.find(
      (param) => param.name === clientTypeParamName
    );
    if (clientTypeParam) {
      paramsByName.set(CUSTOMER_TYPE_PARAM, clientTypeParam);
    }

    return paramsByName;
  }, [clientTypeParamName, orderedEditableVirtualParams]);

  const getEditingParamValue = (name: string): unknown => {
    const actualParam = isClientTypeParamName(name)
      ? virtualParams.find((param) => param.name === clientTypeParamName)
      : virtualParams.find((param) => matchesParamName(param.name, name));
    return paramValues[actualParam?.name ?? name];
  };

  useEffect(() => {
    if (!countryParamName || !clientTypeParamName) return;

    const currentCountry = paramValues[countryParamName];
    const countryCode = resolveCountryCode(currentCountry);
    const currentClientType = paramValues[clientTypeParamName];
    const suggestion = getSuggestedClientType(countryCode);
    if (!countryCode || !suggestion || hasClientTypeValue(currentClientType)) {
      return;
    }

    const countryNeedsNormalization = currentCountry !== countryCode;
    autoSuggestedClientTypeRef.current = suggestion;
    setParamValues((prev) => {
      const needsCountryUpdate =
        countryNeedsNormalization && prev[countryParamName] !== countryCode;
      const needsClientTypeUpdate = prev[clientTypeParamName] !== suggestion;
      if (!needsCountryUpdate && !needsClientTypeUpdate) return prev;
      return {
        ...prev,
        ...(needsCountryUpdate ? { [countryParamName]: countryCode } : {}),
        ...(needsClientTypeUpdate ? { [clientTypeParamName]: suggestion } : {}),
      };
    });
  }, [clientTypeParamName, countryParamName, paramValues, resolveCountryCode]);

  const handleStartEditing = () => {
    setIsEditing(true);
    requestAnimationFrame(() => {
      const firstControl = detailContentRef.current?.querySelector<HTMLElement>(
        'input, textarea, button[role="combobox"]'
      );
      firstControl?.focus();
    });
  };

  const handleCancelEditing = () => {
    setParamValues({ ...savedBaseline });
    setOriginal(savedBaseline);
    setFieldErrors({});
    setResolvedGeoByParam({});
    setIsEditing(false);
  };

  const renderEditableParam = (param: VirtualParam) => (
    <div className="flex flex-col gap-1.5">
      {param.parameterType === 'geolocation' ? (
        <GeoParamEditor
          value={paramValues[param.name]}
          onChange={(value) => handleParamChange(param.name, value)}
          onResolvedChange={(ancestry) =>
            setResolvedGeoByParam((prev) => {
              if (!ancestry) {
                const next = { ...prev };
                delete next[param.name];
                return next;
              }
              return { ...prev, [param.name]: ancestry };
            })
          }
          disabled={
            saving ||
            !rowKey ||
            (locationParamName === param.name &&
              resolveCountryCode(paramValues[countryParamName ?? CUSTOMER_COUNTRY_PARAM]) !==
                COSTA_RICA_COUNTRY_CODE)
          }
          error={fieldErrors[param.name]}
        />
      ) : (
        <ParamValueEditor
          vp={param}
          externalDbId={externalDbId}
          tableName={tableName}
          value={
            isClientTypeParamName(param.name) && !hasClientTypeValue(paramValues[param.name])
              ? (getSuggestedClientType(
                  resolveCountryCode(paramValues[countryParamName ?? CUSTOMER_COUNTRY_PARAM])
                ) ?? paramValues[param.name])
              : paramValues[param.name]
          }
          onChange={(value) =>
            matchesParamName(param.name, CUSTOMER_COUNTRY_PARAM)
              ? handleCountryChange(value)
              : handleParamChange(param.name, value)
          }
          disabled={saving || !rowKey}
          error={fieldErrors[param.name]}
        />
      )}
    </div>
  );

  const renderGeneralItem = (item: GeneralInfoItem) => {
    const expression = item.kind === 'param' ? logicalExpressionsByName.get(item.name) : undefined;
    const isPublicPrice = item.kind === 'param' && item.name === 'publicPrice' &&
      origin === TypeOfOriginEnum.quickbooks_desktop && tableName === 'Items';
    const value =
      item.kind === 'field'
        ? formatFieldValue(item.key)
        : item.kind === 'param'
          ? formatParamValue(item.name, getEditingParamValue(item.name))
          : formatValue(getGeoPartValue(row, item.paramName, item.part));
    const label =
      item.kind === 'field'
        ? (aliasEntry?.fields?.[item.key] ?? capitalize(item.key))
        : item.kind === 'param'
          ? paramLabel(item.name)
          : GEO_PART_LABELS[item.part];
    const itemKey =
      item.kind === 'geoPart'
        ? `${item.paramName}-${item.part}`
        : item.kind === 'field'
          ? item.key
          : item.name;

    const editableParam =
      item.kind === 'param' && inlineEditEnabled
        ? editableParamsByName.get(
            isClientTypeParamName(item.name) ? CUSTOMER_TYPE_PARAM : item.name.trim().toLowerCase()
          )
        : undefined;

    return (
      <DetailField
        key={itemKey}
        value={isEditing && editableParam ? renderEditableParam(editableParam) : value}
        label={
          <>
            {label}
            {item.kind === 'param' && matchesParamName(item.name, CUSTOMER_LOCATION_PARAM) && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <span
                    className="inline-flex cursor-help text-muted-foreground"
                    aria-label={editUi.locationDisabledByCountry}
                  >
                    <Info className="size-3.5" aria-hidden="true" />
                  </span>
                </TooltipTrigger>
                <TooltipContent>{editUi.locationDisabledByCountry}</TooltipContent>
              </Tooltip>
            )}
            {expression && (isPublicPrice || hasLogicalOperation(expression)) && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span tabIndex={isPublicPrice ? 0 : undefined} className="inline-flex rounded-sm text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring" aria-label={label}>
                      <Info className="size-3.5" aria-hidden="true" />
                    </span>
                  </TooltipTrigger>
                  <TooltipContent side="top" className="max-w-sm whitespace-normal">
                    {isPublicPrice
                      ? formatPublicPriceFormula(expression)
                      : getLocalizedLogicalExpression(expression, sourceKey, tableName)}
                  </TooltipContent>
                </Tooltip>
              )}
          </>
        }
      />
    );
  };

  const handleSave = async () => {
    if (!rowKey || !hasChanges || dirtyParamNames.length === 0 || saving) return;

    const emailErrors = Object.fromEntries(
      dirtyParamNames
        .filter((name) => {
          const value = paramValues[name];
          return (
            requiresEmailFormat(schemaTableName, name) &&
            typeof value === 'string' &&
            value.trim() !== '' &&
            !hasEmailFormat(value.trim())
          );
        })
        .map((name) => [name, editUi.emailInvalid])
    );
    if (Object.keys(emailErrors).length > 0) {
      setFieldErrors((prev) => ({ ...prev, ...emailErrors }));
      return;
    }

    setSaving(true);
    try {
      const values = Object.fromEntries(
        dirtyParamNames
          .map((name) => {
            const nextValue = paramValues[name];
            if (nextValue === undefined && !isMissingParameterValue(savedBaseline[name])) {
              return [name, null] as const;
            }
            return [name, nextValue] as const;
          })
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
        const nextBaseline = { ...savedBaseline, ...allSavedValues };
        savedParamValuesRef.current = nextBaseline;
        setSavedBaseline(nextBaseline);
        setOriginal(nextBaseline);
        setParamValues((prev) => ({ ...prev, ...allSavedValues }));
        onSaved?.(allSavedValues);
      }

      if (result.errors.length > 0) {
        setParamValues((prev) => {
          const next = { ...prev };
          result.errors.forEach(({ paramName }) => {
            next[paramName] = savedBaseline[paramName];
          });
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
        if (inlineEditEnabled) setIsEditing(false);
      }
    } catch {
      setParamValues({ ...savedBaseline });
      setOriginal(savedBaseline);
      toast.error(editUi.saveError);
    } finally {
      setSaving(false);
    }
  };

  const formattedImportDate = formatDateDDMMYYYYInTimeZone(
    row?.importedAt,
    displayTimeZone,
    pageTexts.importDateUnknown
  );

  const modalFooter = inlineEditEnabled ? (
    isEditing ? (
      <ModalFooter
        primaryText={saving ? editUi.savingButton : editUi.saveButton}
        secondaryText={locale.common.cancel}
        onPrimary={() => void handleSave()}
        onSecondary={handleCancelEditing}
        secondaryDisabled={saving}
        primaryDisabled={!canSave}
        primaryLoading={saving}
      />
    ) : (
      <ModalFooter
        primaryText={pageTexts.editButton}
        onPrimary={handleStartEditing}
        primaryDisabled={!rowKey}
      />
    )
  ) : canEditRows && activeTab === 'params' && orderedEditableVirtualParams.length > 0 ? (
    <ModalFooter
      primaryText={saving ? editUi.savingButton : editUi.saveButton}
      onPrimary={() => void handleSave()}
      primaryDisabled={!canSave}
      primaryLoading={saving}
    />
  ) : (
    <ModalFooter
      primaryText={locale.common.close}
      onPrimary={() => onOpenChange(false)}
    />
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <StandardModalContent
        title={pageTexts.detailModalTitle}
        icon={FileText}
        className="h-[90vh] max-h-[90vh]"
        bodyClassName="overflow-hidden"
        description={
          isQuickBooksSource ? (
            <StatItem inline icon={Calendar} iconTooltip={pageTexts.importDate}>
              <span>{formattedImportDate}</span>
            </StatItem>
          ) : undefined
        }
        footer={modalFooter}
      >
        <div
          ref={detailContentRef}
          className="flex min-h-0 flex-1 flex-col overflow-x-hidden"
        >
          <Tabs
            value={activeTab}
            onValueChange={(value) => setActiveTab(value as Tab)}
            className="flex min-h-0 flex-1 flex-col gap-4"
          >
            {/* Tabs */}
            {canEditRows && !inlineEditEnabled && (
              <TabsList aria-label={pageTexts.detailModalTitle} className="w-fit shrink-0">
                <TabsTrigger value="general">{pageTexts.generalInfo}</TabsTrigger>
                <TabsTrigger value="params">{pageTexts.parameters}</TabsTrigger>
              </TabsList>
            )}

            {/* Tab: Información General */}
            <TabsContent value="general" className="mt-0 min-h-0 flex-1 overflow-y-auto overscroll-contain">
                {missingRequiredParameterNames.length > 0 && (
                  <div className="mb-4 shrink-0">
                    <ExpandableListItem
                      id="row-detail-pending-required-params"
                      expanded={pendingParamsExpanded}
                      onExpandedChange={setPendingParamsExpanded}
                      icon={
                        <CircleAlert
                          className="size-4 shrink-0 text-[var(--color-warning)]"
                          aria-hidden="true"
                        />
                      }
                      title={
                        <h3 className="text-sm font-medium text-foreground">
                          {pageTexts.incompleteRequiredParametersTitle}
                        </h3>
                      }
                      description={
                        <StatItem
                          inline
                          icon={Sliders}
                          iconTooltip={pageTexts.incompleteRequiredParametersCountTooltip}
                        >
                          {missingRequiredParameterNames.length}
                        </StatItem>
                      }
                    >
                      <div className="grid gap-3">
                        <ul className="grid grid-cols-1 gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
                          {missingRequiredParameterNames.map((name) => (
                            <li key={name} className="flex min-w-0 items-center gap-2 text-foreground">
                              <span
                                className="size-1.5 shrink-0 rounded-full bg-[var(--color-warning)]"
                                aria-hidden="true"
                              />
                              <span className="truncate">{paramLabel(name)}</span>
                            </li>
                          ))}
                        </ul>
                        {!canEditRows && (
                          <p className="text-xs text-muted-foreground">
                            {pageTexts.incompleteRequiredParametersReadOnlyHint}
                          </p>
                        )}
                      </div>
                    </ExpandableListItem>
                  </div>
                )}
                {inlineEditEnabled && !rowKey && (
                  <p
                    className={`mb-3 text-xs ${
                      rowKeyLoading ? 'text-muted-foreground' : 'text-destructive'
                    }`}
                  >
                    {rowKeyLoading ? editUi.loadingRowKey : editUi.noRowKey}
                  </p>
                )}
                {generalInfoSections ? (
                  <div className="flex flex-col gap-6">
                    {generalInfoSections.map((section) => (
                      <section key={section.key} className="space-y-3">
                        {section.title && (
                          <h3 className="border-b pb-2 text-sm font-semibold text-foreground">
                            {section.title}
                          </h3>
                        )}
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          {section.items.map(renderGeneralItem)}
                        </div>
                      </section>
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {visibleColumns.map((col) => (
                      <DetailField
                        key={col.key}
                        label={fieldLabel(col.key, capitalize(col.label))}
                        value={formatFieldValue(col.key)}
                      />
                    ))}
                    {visibleColumns.length === 0 && (
                      <p className="col-span-2 text-sm text-muted-foreground">
                        {pageTexts.noAdditionalFields}
                      </p>
                    )}
                  </div>
                )}
            </TabsContent>

            {/* Tab: Parámetros (editable) */}
            {canEditRows && !inlineEditEnabled && (
              <TabsContent value="params" className="mt-0 flex min-h-0 flex-1 flex-col">
                {orderedEditableVirtualParams.length === 0 ? (
                  <div className="flex flex-col flex-1 items-center justify-center">
                    <EmptyState text={pageTexts.noConfiguredParams} icon={<Sliders />} />
                  </div>
                ) : (
                  <>
                    {!rowKey && (
                      <p
                        className={`text-xs mb-2 ${
                          rowKeyLoading ? 'text-muted-foreground' : 'text-destructive'
                        }`}
                      >
                        {rowKeyLoading ? editUi.loadingRowKey : editUi.noRowKey}
                      </p>
                    )}
                    <div className="grid grid-cols-1 content-start sm:grid-cols-2 gap-4 overflow-y-auto p-1 min-h-0 flex-1">
                      {orderedEditableVirtualParams.map((vp, index) => {
                        const startsFinalRow =
                          firstTrailingIndex >= 0 && index === firstTrailingIndex;
                        return (
                          // key incluye rowKey para remontar los editores y resetear su estado
                          // interno de cascada geo al cambiar de fila.
                          <div
                            key={`${rowKey ?? 'pending'}-${vp.id}`}
                            className={`flex flex-col gap-1.5 ${getParameterGridClass(
                              orderedEditableVirtualParams,
                              index
                            )} ${startsFinalRow ? 'sm:col-start-1' : ''}`}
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
                                externalDbId={externalDbId}
                                tableName={tableName}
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
                  </>
                )}
              </TabsContent>
            )}
          </Tabs>
        </div>
      </StandardModalContent>
    </Dialog>
  );
}
