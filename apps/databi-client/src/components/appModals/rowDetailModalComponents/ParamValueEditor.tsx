'use client';

import { useId, useState, type ReactNode } from 'react';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { getLocaleTexts } from '@/i18n';
import {
  CUSTOMER_COUNTRY_PARAM,
  CUSTOMER_TYPE_CATEGORIES,
  type VirtualParam,
} from '@ikxvxn/databi-sharedtypes';
import { useCountries } from '@/hooks/useCountries';
import { useParamSuggestions } from '@/hooks/useParamSuggestions';

interface Props {
  vp: VirtualParam;
  value: unknown;
  onChange: (value: unknown) => void;
  externalDbId?: string;
  tableName?: string;
  disabled?: boolean;
  error?: string;
}

const CONSOLIDATED_CUSTOMER_PARAM = 'consolidatedCustomer';

function isCountryParam(name: string): boolean {
  return name.trim().toLowerCase() === CUSTOMER_COUNTRY_PARAM.toLowerCase();
}

function isClientTypeParam(name: string): boolean {
  return name.trim().toLowerCase() === 'clienttype';
}

function CountryCategorySelect({
  value,
  onChange,
  disabled,
  placeholder,
}: {
  value: unknown;
  onChange: (value: unknown) => void;
  disabled?: boolean;
  placeholder: string;
}) {
  const ui = getLocaleTexts().pages.dataViewer.editParams;
  const { countries, error: countriesError, loading: countriesLoading } = useCountries();
  const countryLabels = new Map(countries.map((country) => [country.code, country.name]));
  const countryCatalogUnavailable =
    countriesLoading || Boolean(countriesError) || countries.length === 0;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <Select
          value={(value as string | undefined) ?? ''}
          onValueChange={(v) => onChange(v === '' ? undefined : v)}
          disabled={disabled || countryCatalogUnavailable}
        >
          <SelectTrigger className="flex-1">
            <SelectValue placeholder={placeholder} />
          </SelectTrigger>
          <SelectContent>
            {countries.map((country) => (
              <SelectItem key={country.code} value={country.code}>
                {countryLabels.get(country.code) ?? country.code}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {countriesLoading && (
        <p className="text-xs text-muted-foreground">{ui.countriesLoading}</p>
      )}
      {countriesError && (
        <p className="text-xs text-destructive">{ui.countriesLoadError}</p>
      )}
      {!countriesLoading && !countriesError && countries.length === 0 && (
        <p className="text-xs text-destructive">{ui.countriesEmpty}</p>
      )}
    </div>
  );
}

/** Control de edición para params de tipo text/numeric_continuous/numeric_discrete/category. */
export function ParamValueEditor({
  vp,
  value,
  onChange,
  externalDbId,
  tableName,
  disabled,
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
            value={(value as string | undefined) ?? ''}
            placeholder={ui.textPlaceholder}
            rows={5}
            className="min-h-32 resize-y"
            onChange={(e) => onChange(e.target.value)}
            disabled={disabled}
          />
        ) : (
          <>
            <Input
              type="text"
              value={(value as string | undefined) ?? ''}
              placeholder={ui.textPlaceholder}
              onFocus={() => setSuggestionsFocused(true)}
              onChange={(e) => onChange(e.target.value)}
              disabled={disabled}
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

    case 'numeric_continuous':
      control = (
        <Input
          type="number"
          step="any"
          value={(value as number | string | undefined) ?? ''}
          placeholder={ui.numContinuousPlaceholder}
          onChange={(e) => onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))}
          disabled={disabled}
        />
      );
      break;

    case 'numeric_discrete':
      control = (
        <Input
          type="number"
          min={0}
          max={vp.discreteCount}
          value={(value as number | string | undefined) ?? ''}
          placeholder={ui.numDiscretePlaceholder.replace('{max}', String(vp.discreteCount ?? ''))}
          onChange={(e) =>
            onChange(e.target.value === '' ? undefined : parseInt(e.target.value, 10))
          }
          disabled={disabled}
        />
      );
      break;

    case 'category': {
      if (isCountryParam(vp.name)) {
        control = (
          <CountryCategorySelect
            value={value}
            onChange={onChange}
            disabled={disabled}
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
        <div className="flex flex-col gap-2">
          <div className="flex gap-2">
            <Select
              value={(value as string | undefined) ?? ''}
              onValueChange={(v) => onChange(v === '' ? undefined : v)}
              disabled={disabled}
            >
              <SelectTrigger className="flex-1">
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

export default ParamValueEditor;
