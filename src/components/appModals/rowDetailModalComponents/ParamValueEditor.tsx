'use client';

import type React from 'react';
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

interface Props {
  vp: VirtualParam;
  value: unknown;
  onChange: (value: unknown) => void;
  disabled?: boolean;
  error?: string;
}

function isCountryParam(name: string): boolean {
  return name.trim().toLowerCase() === CUSTOMER_COUNTRY_PARAM.toLowerCase();
}

function isClientTypeParam(name: string): boolean {
  const normalizedName = name.trim().toLowerCase();
  return normalizedName === 'clienttype' || normalizedName === 'customertype';
}

/** Control de edición para params de tipo text/numeric_continuous/numeric_discrete/category. */
export function ParamValueEditor({ vp, value, onChange, disabled, error }: Props) {
  const locale = getLocaleTexts();
  const ui = locale.pages.dataViewer.editParams;
  const { countries, error: countriesError, loading: countriesLoading } = useCountries();

  let control: React.ReactNode;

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
          <Input
            type="text"
            value={(value as string | undefined) ?? ''}
            placeholder={ui.textPlaceholder}
            onChange={(e) => onChange(e.target.value)}
            disabled={disabled}
          />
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
      const isCountry = isCountryParam(vp.name);
      const isClientType = isClientTypeParam(vp.name);
      const countryLabels = new Map(countries.map((country) => [country.code, country.name]));
      const options = isClientType ? [...CUSTOMER_TYPE_CATEGORIES] : (vp.categories ?? []);
      const displayedOptions =
        isCountry && countries.length > 0 ? countries.map((country) => country.code) : options;
      const countryCatalogUnavailable =
        isCountry && (countriesLoading || Boolean(countriesError) || countries.length === 0);

      control = (
        <div className="flex flex-col gap-2">
          <div className="flex gap-2">
            <Select
              value={(value as string | undefined) ?? ''}
              onValueChange={(v) => onChange(v === '' ? undefined : v)}
              disabled={disabled || countryCatalogUnavailable}
            >
              <SelectTrigger className="flex-1">
                <SelectValue placeholder={ui.categoryPlaceholder} />
              </SelectTrigger>
              <SelectContent>
                {displayedOptions.map((cat) => (
                  <SelectItem key={cat} value={cat}>
                    {isCountry ? (countryLabels.get(cat) ?? cat) : cat}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {isCountry && countriesLoading && (
            <p className="text-xs text-muted-foreground">{ui.countriesLoading}</p>
          )}
          {isCountry && countriesError && (
            <p className="text-xs text-destructive">{ui.countriesLoadError}</p>
          )}
          {isCountry && !countriesLoading && !countriesError && countries.length === 0 && (
            <p className="text-xs text-destructive">{ui.countriesEmpty}</p>
          )}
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
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

export default ParamValueEditor;
