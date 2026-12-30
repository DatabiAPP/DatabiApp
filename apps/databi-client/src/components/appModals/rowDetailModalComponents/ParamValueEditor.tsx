'use client';

import { memo, useId, useMemo, useState, type ReactElement, type ReactNode } from 'react';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { getLocaleTexts } from '@/i18n';
import { isPricingPercentage } from '@/utils/pricingPercentage';
import {
  CUSTOMER_COUNTRY_PARAM,
  CUSTOMER_TYPE_CATEGORIES,
  type Country,
  type VirtualParam,
} from '@ikxvxn/databi-sharedtypes';
import { useCountries } from '@/hooks/useCountries';
import { useParamSuggestions } from '@/hooks/useParamSuggestions';
import { GeoParamEditor } from './GeoParamEditor';

interface Props {
  id?: string;
  ariaLabel?: string;
  vp: VirtualParam;
  value: unknown;
  onChange: (value: unknown) => void;
  externalDbId?: string;
  tableName?: string;
  disabled?: boolean;
  compact?: boolean;
  error?: string;
}

const CONSOLIDATED_CUSTOMER_PARAM = 'consolidatedCustomer';
const EMPTY_COUNTRIES: Country[] = [];

interface CountryOptionCacheEntry {
  items: ReactElement[];
  itemByCode: Map<string, ReactElement>;
  nameByCode: Map<string, string>;
}

const countryOptionCache = new WeakMap<Country[], CountryOptionCacheEntry>();

function getCountryOptionCache(countries: Country[]): CountryOptionCacheEntry {
  const cached = countryOptionCache.get(countries);
  if (cached) return cached;

  const itemByCode = new Map<string, ReactElement>();
  const nameByCode = new Map<string, string>();
  const items = countries.map((country) => {
    const label = country.name || country.code;
    const item = (
      <SelectItem key={country.code} value={country.code}>
        {label}
      </SelectItem>
    );
    itemByCode.set(country.code, item);
    nameByCode.set(country.code, label);
    return item;
  });

  const entry = { items, itemByCode, nameByCode };
  countryOptionCache.set(countries, entry);
  return entry;
}

function isCountryParam(name: string): boolean {
  return name.trim().toLowerCase() === CUSTOMER_COUNTRY_PARAM.toLowerCase();
}

function isClientTypeParam(name: string): boolean {
  return name.trim().toLowerCase() === 'clienttype';
}

const CountryCategorySelect = memo(function CountryCategorySelect({
  id,
  ariaLabel,
  value,
  onChange,
  disabled,
  compact,
  placeholder,
}: {
  id?: string;
  ariaLabel?: string;
  value: unknown;
  onChange: (value: unknown) => void;
  disabled?: boolean;
  compact?: boolean;
  placeholder: string;
}) {
  const ui = getLocaleTexts().pages.dataViewer.editParams;
  const { countries, error: countriesError, loading: countriesLoading } = useCountries();
  const [menuOpen, setMenuOpen] = useState(false);

  const cachedOptions = useMemo(
    () => getCountryOptionCache(countries.length > 0 ? countries : EMPTY_COUNTRIES),
    [countries]
  );

  const countryCatalogUnavailable =
    countriesLoading || Boolean(countriesError) || countries.length === 0;

  if (compact && countriesLoading) {
    return (
      <Skeleton
        className="h-7 w-full rounded-md"
        aria-label={ui.countriesLoading}
      />
    );
  }

  const currentCode = typeof value === 'string' ? value : '';
  const selectedLabel = currentCode ? cachedOptions.nameByCode.get(currentCode) ?? currentCode : undefined;
  const closedContent = currentCode
    ? (cachedOptions.itemByCode.get(currentCode) ?? cachedOptions.items[0] ?? null)
    : (cachedOptions.items[0] ?? null);

  return (
    <div className="flex w-full min-w-0 flex-col gap-1.5">
      <Select
        value={currentCode}
        open={menuOpen}
        onOpenChange={setMenuOpen}
        onValueChange={(v) => onChange(v === '' ? undefined : v)}
        disabled={disabled || countryCatalogUnavailable}
      >
        <SelectTrigger
          id={id}
          aria-label={ariaLabel}
          size={compact ? 'xs' : 'default'}
          className={compact ? 'h-7 w-full min-w-0 px-2 text-xs' : 'w-full min-w-0'}
        >
          <SelectValue
            placeholder={
              compact && countriesError
                ? ui.countriesLoadError
                : compact && !countriesLoading && countries.length === 0
                  ? ui.countriesEmpty
                  : placeholder
            }
          >
            {selectedLabel}
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          {menuOpen ? cachedOptions.items : closedContent}
        </SelectContent>
      </Select>
      {!compact && countriesLoading && (
        <p className="text-xs text-muted-foreground">{ui.countriesLoading}</p>
      )}
      {!compact && countriesError && (
        <p className="text-xs text-destructive">{ui.countriesLoadError}</p>
      )}
      {!compact && !countriesLoading && !countriesError && countries.length === 0 && (
        <p className="text-xs text-destructive">{ui.countriesEmpty}</p>
      )}
    </div>
  );
});

/** Control de edición para params de tipo text/numeric_continuous/numeric_discrete/category. */
export function ParamValueEditor({
  id,
  ariaLabel,
  vp,
  value,
  onChange,
  externalDbId,
  tableName,
  disabled,
  compact = false,
  error,
}: Props) {
  const locale = getLocaleTexts();
  const ui = locale.pages.dataViewer.editParams;
  const [suggestionsFocused, setSuggestionsFocused] = useState(false);
  const suggestionsListId = useId();
  const isConsolidatedCustomer =
    vp.name.trim().toLowerCase() === CONSOLIDATED_CUSTOMER_PARAM.toLowerCase();
  const { suggestions, error: suggestionsError } = useParamSuggestions({
    externalDbId,
    tableName,
    paramName: vp.name,
    search: typeof value === 'string' ? value : '',
    enabled: isConsolidatedCustomer && suggestionsFocused && !disabled,
  });

  let control: ReactNode;

  switch (vp.parameterType) {
    case 'text':
      control =
        vp.name === 'observations' ? (
          <Textarea
            id={id}
            aria-label={ariaLabel}
            value={(value as string | undefined) ?? ''}
            placeholder={ui.textPlaceholder}
            rows={compact ? 1 : 5}
            className={compact ? 'h-7 min-h-7 w-full min-w-0 resize-none py-1 text-xs' : 'min-h-32 resize-y'}
            onChange={(e) => onChange(e.target.value)}
            disabled={disabled}
          />
        ) : (
          <>
            <Input
              id={id}
              aria-label={ariaLabel}
              type="text"
              value={(value as string | undefined) ?? ''}
              placeholder={ui.textPlaceholder}
              onFocus={() => setSuggestionsFocused(true)}
              onChange={(e) => onChange(e.target.value)}
              disabled={disabled}
              className={compact ? 'h-7 px-2 py-0 text-xs' : undefined}
              list={isConsolidatedCustomer ? suggestionsListId : undefined}
              aria-autocomplete={isConsolidatedCustomer ? 'list' : undefined}
            />
            {isConsolidatedCustomer && (
              <datalist id={suggestionsListId}>
                {suggestions.map((suggestion) => (
                  <option key={suggestion} value={suggestion} />
                ))}
              </datalist>
            )}
          </>
        );
      break;

    case 'numeric_continuous': {
      const percentage = isPricingPercentage(vp.name);
      control = (
        <Input
          id={id}
          aria-label={percentage ? `${ariaLabel ?? vp.name} (%)` : ariaLabel}
          type="number"
          step="any"
          value={(value as number | string | undefined) ?? ''}
          placeholder={percentage ? `${ui.numContinuousPlaceholder} (%)` : ui.numContinuousPlaceholder}
          onChange={(e) => onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))}
          disabled={disabled}
          className={compact ? `h-7 px-2 py-0 text-xs${percentage ? ' pr-7' : ''}` : percentage ? 'pr-8' : undefined}
        />
      );
      if (percentage) {
        control = (
          <div className="relative min-w-0">
            {control}
            <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-2.5 inline-flex items-center text-xs text-muted-foreground">%</span>
          </div>
        );
      }
      break;
    }

    case 'numeric_discrete':
      control = (
        <Input
          id={id}
          aria-label={ariaLabel}
          type="number"
          min={0}
          max={vp.discreteCount}
          value={(value as number | string | undefined) ?? ''}
          placeholder={ui.numDiscretePlaceholder.replace('{max}', String(vp.discreteCount ?? ''))}
          onChange={(e) =>
            onChange(e.target.value === '' ? undefined : parseInt(e.target.value, 10))
          }
          disabled={disabled}
          className={compact ? 'h-7 px-2 py-0 text-xs' : undefined}
        />
      );
      break;

    case 'category': {
      if (isCountryParam(vp.name)) {
        control = (
          <CountryCategorySelect
            id={id}
            ariaLabel={ariaLabel}
            value={value}
            onChange={onChange}
            disabled={disabled}
            compact={compact}
            placeholder={ui.categoryPlaceholder}
          />
        );
        break;
      }
      const isClientType = isClientTypeParam(vp.name);
      const options = isClientType
        ? (vp.categories?.length ? vp.categories : [...CUSTOMER_TYPE_CATEGORIES])
        : (vp.categories ?? []);

      control = (
        <div className="flex w-full min-w-0 flex-col gap-1.5">
          <Select
            value={(value as string | undefined) ?? ''}
            onValueChange={(v) => onChange(v === '' ? undefined : v)}
            disabled={disabled}
          >
            <SelectTrigger
              id={id}
              aria-label={ariaLabel}
              size={compact ? 'xs' : 'default'}
              className={compact ? 'h-7 w-full min-w-0 px-2 text-xs' : 'w-full min-w-0'}
            >
              <SelectValue placeholder={ui.categoryPlaceholder} />
            </SelectTrigger>
            <SelectContent>
              {options.map((cat) => (
                <SelectItem key={cat} value={cat}>
                  {cat}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      );
      break;
    }

    default:
      return null;
  }

  return (
    <div className="flex flex-col gap-1">
      {control}
      {isConsolidatedCustomer && suggestionsError && (
        <p className="text-xs text-destructive">{ui.consolidatedSuggestionsError}</p>
      )}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

/** Control uniforme compartido entre Step (2) "Valor" y celdas editables de tabla (mismo control/Redux). */
export function ParameterFieldControl({
  id,
  ariaLabel,
  parameter,
  value,
  onChange,
  externalDbId,
  tableName,
  boolLabels,
  clearBooleanValue = undefined,
  disabled,
  compact = false,
}: {
  id?: string;
  ariaLabel?: string;
  parameter: {
    id: string;
    name: string;
    parameterType: string;
    categories?: string[];
    discreteCount?: number;
  };
  value: unknown;
  onChange: (value: unknown) => void;
  externalDbId?: string;
  tableName?: string;
  boolLabels: { true: string; false: string };
  clearBooleanValue?: null | undefined;
  disabled?: boolean;
  compact?: boolean;
}) {
  const type = parameter.parameterType.toLowerCase();

  if (type === 'boolean' || type === 'bool') {
    const selectValue = value === true ? 'true' : value === false ? 'false' : '__empty__';
    return (
      <Select
        value={selectValue}
        disabled={disabled}
        onValueChange={(val) => onChange(val === '__empty__' ? clearBooleanValue : val === 'true')}
      >
        <SelectTrigger
          id={id}
          aria-label={ariaLabel}
          size={compact ? 'xs' : 'default'}
          className={compact ? 'h-7 w-full min-w-0 px-2 text-xs' : 'h-9 w-full'}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="__empty__">-</SelectItem>
          <SelectItem value="true">{boolLabels.true}</SelectItem>
          <SelectItem value="false">{boolLabels.false}</SelectItem>
        </SelectContent>
      </Select>
    );
  }

  if (type === 'date') {
    return (
      <DatePicker
        id={id}
        value={typeof value === 'string' ? value : ''}
        onChange={(iso) => onChange(iso || undefined)}
        clearable
        disabled={disabled}
        className={compact ? '!h-7 w-full min-w-0 !py-0 text-xs' : 'w-full'}
      />
    );
  }

  if (type === 'geolocation') {
    return (
      <GeoParamEditor
        value={value}
        onChange={(districtId) => onChange(districtId)}
        compact={compact}
        disabled={disabled}
      />
    );
  }

  return (
    <ParamValueEditor
      id={id}
      ariaLabel={ariaLabel}
      vp={{
        id: parameter.id,
        name: parameter.name,
        parameterType: parameter.parameterType,
        categories: parameter.categories,
        discreteCount: parameter.discreteCount,
      } as VirtualParam}
      value={value}
      onChange={onChange}
      externalDbId={externalDbId}
      tableName={tableName}
      disabled={disabled}
      compact={compact}
    />
  );
}

export default ParamValueEditor;
