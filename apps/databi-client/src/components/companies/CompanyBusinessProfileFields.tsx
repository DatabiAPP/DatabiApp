'use client';

import { useId } from 'react';
import {
  hasCostaRicanIdNumberFormat,
  type CompanyBusinessProfileInput,
} from '@ikxvxn/databi-sharedtypes';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import NumericInput from '@/components/login/NumericInput';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useAppSelector } from '@/hooks/useStore';
import { getLocaleTexts } from '@/i18n';
import { useGeoData } from '@/hooks/useGeoData';
import {
  selectCantones,
  selectDistritos,
  selectGeoError,
  selectGeoErrorPointer,
  selectLoadingProvincias,
  selectProvincias,
} from '@/store/geoSlice';

export interface CompanyBusinessProfileValues {
  name: string;
  companyType: '' | 'fisica' | 'juridica';
  phone: string;
  idNumber: string;
  economicActivity: string;
  provinceId: string;
  cantonId: string;
  districtId: string;
}

export const EMPTY_COMPANY_BUSINESS_PROFILE: CompanyBusinessProfileValues = {
  name: '',
  companyType: '',
  phone: '',
  idNumber: '',
  economicActivity: '',
  provinceId: '',
  cantonId: '',
  districtId: '',
};

export type CompanyBusinessProfileFieldErrors =
  Partial<Record<keyof CompanyBusinessProfileValues, string>>;

export interface CompanyBusinessProfileValidationMessages {
  companyNameRequired: string;
  companyNameTooLong: string;
  companyTypeRequired: string;
  phoneRequired: string;
  phoneInvalid: string;
  idNumberRequired: string;
  idNumberInvalid: string;
  economicActivityRequired: string;
  provinceRequired: string;
  cantonRequired: string;
  districtRequired: string;
}

export function validateCompanyBusinessProfile(
  value: CompanyBusinessProfileValues,
  text: CompanyBusinessProfileValidationMessages
): CompanyBusinessProfileFieldErrors {
  const errors: CompanyBusinessProfileFieldErrors = {};
  const name = value.name.trim();
  const phone = value.phone.trim();
  const idNumber = value.idNumber.trim();
  const provinceId = Number(value.provinceId);
  const cantonId = Number(value.cantonId);
  const districtId = Number(value.districtId);

  if (!name) errors.name = text.companyNameRequired;
  else if (name.length > 200) errors.name = text.companyNameTooLong;

  if (value.companyType !== 'fisica' && value.companyType !== 'juridica') {
    errors.companyType = text.companyTypeRequired;
  }

  if (!phone) errors.phone = text.phoneRequired;
  else if (!/^\d{8}$/.test(phone)) errors.phone = text.phoneInvalid;

  if (!idNumber) errors.idNumber = text.idNumberRequired;
  else if (!hasCostaRicanIdNumberFormat(idNumber)) errors.idNumber = text.idNumberInvalid;

  if (!value.economicActivity.trim()) {
    errors.economicActivity = text.economicActivityRequired;
  }
  if (!Number.isInteger(provinceId) || provinceId <= 0) {
    errors.provinceId = text.provinceRequired;
  }
  if (!Number.isInteger(cantonId) || cantonId <= 0) {
    errors.cantonId = text.cantonRequired;
  }
  if (!Number.isInteger(districtId) || districtId <= 0) {
    errors.districtId = text.districtRequired;
  }

  return errors;
}

export function toCompanyBusinessProfileInput(
  value: CompanyBusinessProfileValues
): CompanyBusinessProfileInput | null {
  const provinceId = Number(value.provinceId);
  const cantonId = Number(value.cantonId);
  const districtId = Number(value.districtId);
  if (
    !value.name.trim() ||
    (value.companyType !== 'fisica' && value.companyType !== 'juridica') ||
    !/^\d{8}$/.test(value.phone) ||
    !hasCostaRicanIdNumberFormat(value.idNumber) ||
    !value.economicActivity.trim() ||
    !Number.isInteger(provinceId) ||
    provinceId <= 0 ||
    !Number.isInteger(cantonId) ||
    cantonId <= 0 ||
    !Number.isInteger(districtId) ||
    districtId <= 0
  ) return null;

  return {
    name: value.name.trim(),
    companyType: value.companyType,
    phone: value.phone,
    idNumber: value.idNumber,
    economicActivity: value.economicActivity.trim(),
    geo: { provinceId, cantonId, districtId },
  };
}

interface Props {
  value: CompanyBusinessProfileValues;
  onChange: (value: CompanyBusinessProfileValues) => void;
  onFieldBlur?: (field: keyof CompanyBusinessProfileValues) => void;
  errors?: CompanyBusinessProfileFieldErrors;
  disabled?: boolean;
}

function describedBy(...ids: Array<string | undefined>) {
  return ids.filter((id): id is string => Boolean(id)).join(' ') || undefined;
}

function FieldError({ id, message }: { id: string; message?: string | null }) {
  return message ? (
    <span id={id} role="alert" className="block text-sm text-destructive">{message}</span>
  ) : null;
}

export default function CompanyBusinessProfileFields({
  value,
  onChange,
  onFieldBlur,
  errors = {},
  disabled = false,
}: Props) {
  const text = getLocaleTexts().pages.companyManagement;
  const idPrefix = useId().replace(/:/g, '');
  const provinces = useAppSelector(selectProvincias);
  const cantons = useAppSelector(selectCantones);
  const districts = useAppSelector(selectDistritos);
  const geoError = useAppSelector(selectGeoError);
  const geoErrorPointer = useAppSelector(selectGeoErrorPointer);
  const loadingProvincias = useAppSelector(selectLoadingProvincias);
  const { geoReady } = useGeoData({
    province: value.provinceId,
    canton: value.cantonId,
  });
  const provinceLoadError = geoErrorPointer === 1 ? geoError : null;
  const cantonLoadError = geoErrorPointer === 2 ? geoError : null;
  const districtLoadError = geoErrorPointer === 3 ? geoError : null;
  const geoSkeletonActive = !geoReady || loadingProvincias;

  return (
    <div className="grid min-w-0 gap-4">
      <div className="grid min-w-0 gap-4 md:grid-cols-2">
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor={`${idPrefix}-name`}>{text.businessName}</Label>
          <Input
            id={`${idPrefix}-name`}
            name="businessName"
            autoComplete="organization"
            placeholder={text.businessNamePlaceholder}
            value={value.name}
            onChange={event => onChange({ ...value, name: event.target.value })}
            onBlur={() => onFieldBlur?.('name')}
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? `${idPrefix}-name-error` : undefined}
            disabled={disabled}
          />
          <FieldError id={`${idPrefix}-name-error`} message={errors.name} />
        </div>
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor={`${idPrefix}-company-type`}>{text.companyType}</Label>
          <Select
            value={value.companyType}
            onValueChange={companyType => {
              if (companyType === 'fisica' || companyType === 'juridica') {
                onChange({ ...value, companyType });
              }
            }}
            disabled={disabled}
          >
            <SelectTrigger
              id={`${idPrefix}-company-type`}
              onBlur={() => onFieldBlur?.('companyType')}
              aria-invalid={Boolean(errors.companyType)}
              aria-describedby={errors.companyType ? `${idPrefix}-company-type-error` : undefined}
            >
              <SelectValue placeholder={text.selectCompanyType} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="fisica">{text.physicalPerson}</SelectItem>
              <SelectItem value="juridica">{text.legalPerson}</SelectItem>
            </SelectContent>
          </Select>
          <FieldError id={`${idPrefix}-company-type-error`} message={errors.companyType} />
        </div>
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor={`${idPrefix}-phone`}>{text.phone}</Label>
          <NumericInput
            id={`${idPrefix}-phone`}
            name="phone"
            autoComplete="tel"
            placeholder={text.phonePlaceholder}
            value={value.phone}
            onValueChange={(_, next) => onChange({ ...value, phone: next })}
            onBlur={() => onFieldBlur?.('phone')}
            aria-invalid={Boolean(errors.phone)}
            aria-describedby={errors.phone ? `${idPrefix}-phone-error` : undefined}
            disabled={disabled}
          />
          <FieldError id={`${idPrefix}-phone-error`} message={errors.phone} />
        </div>
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor={`${idPrefix}-id-number`}>{text.idNumber}</Label>
          <NumericInput
            id={`${idPrefix}-id-number`}
            name="idNumber"
            autoComplete="off"
            spellCheck={false}
            placeholder={text.idNumberPlaceholder}
            value={value.idNumber}
            onValueChange={(_, next) => onChange({ ...value, idNumber: next })}
            onBlur={() => onFieldBlur?.('idNumber')}
            aria-invalid={Boolean(errors.idNumber)}
            aria-describedby={errors.idNumber ? `${idPrefix}-id-number-error` : undefined}
            disabled={disabled}
          />
          <FieldError id={`${idPrefix}-id-number-error`} message={errors.idNumber} />
        </div>
      </div>

      <div className="grid min-w-0 gap-4 md:grid-cols-3">
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor={`${idPrefix}-province`}>{text.province}</Label>
          {geoSkeletonActive ? (
            <>
              <Skeleton className="h-9 w-full" aria-hidden="true" />
              <span role="status" className="sr-only">{text.loadingProvinces}</span>
            </>
          ) : (
            <Select
              value={value.provinceId}
              onValueChange={provinceId => onChange({
                ...value,
                provinceId,
                cantonId: '',
                districtId: '',
              })}
              disabled={disabled}
            >
              <SelectTrigger
                id={`${idPrefix}-province`}
                className="databi-reveal"
                onBlur={() => onFieldBlur?.('provinceId')}
                aria-invalid={Boolean(errors.provinceId)}
                aria-describedby={describedBy(
                  errors.provinceId ? `${idPrefix}-province-error` : undefined,
                  provinceLoadError ? `${idPrefix}-province-load-error` : undefined
                )}
              >
                <SelectValue placeholder={text.selectProvince} />
              </SelectTrigger>
              <SelectContent>
                {provinces.map(province => (
                  <SelectItem key={province.idProvincia} value={String(province.idProvincia)}>
                    {province.nombre}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <FieldError id={`${idPrefix}-province-error`} message={errors.provinceId} />
          {provinceLoadError ? (
            <span id={`${idPrefix}-province-load-error`} role="alert" className="block text-sm text-destructive">
              {provinceLoadError}
            </span>
          ) : null}
        </div>
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor={`${idPrefix}-canton`}>{text.canton}</Label>
          {geoSkeletonActive ? (
            <>
              <Skeleton className="h-9 w-full" aria-hidden="true" />
              <span role="status" className="sr-only">{text.loadingCanton}</span>
            </>
          ) : (
            <Select
              value={value.cantonId}
              onValueChange={cantonId => onChange({ ...value, cantonId, districtId: '' })}
              disabled={disabled || !value.provinceId}
            >
              <SelectTrigger
                id={`${idPrefix}-canton`}
                className="databi-reveal"
                onBlur={() => onFieldBlur?.('cantonId')}
                aria-invalid={Boolean(errors.cantonId)}
                aria-describedby={describedBy(
                  errors.cantonId ? `${idPrefix}-canton-error` : undefined,
                  cantonLoadError ? `${idPrefix}-canton-load-error` : undefined
                )}
              >
                <SelectValue placeholder={text.selectCanton} />
              </SelectTrigger>
              <SelectContent>
                {cantons.map(canton => (
                  <SelectItem key={canton.idCanton} value={String(canton.idCanton)}>
                    {canton.nombre}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <FieldError id={`${idPrefix}-canton-error`} message={errors.cantonId} />
          {cantonLoadError ? (
            <span id={`${idPrefix}-canton-load-error`} role="alert" className="block text-sm text-destructive">
              {cantonLoadError}
            </span>
          ) : null}
        </div>
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor={`${idPrefix}-district`}>{text.district}</Label>
          {geoSkeletonActive ? (
            <>
              <Skeleton className="h-9 w-full" aria-hidden="true" />
              <span role="status" className="sr-only">{text.loadingDistrict}</span>
            </>
          ) : (
            <Select
              value={value.districtId}
              onValueChange={districtId => onChange({ ...value, districtId })}
              disabled={disabled || !value.cantonId}
            >
              <SelectTrigger
                id={`${idPrefix}-district`}
                className="databi-reveal"
                onBlur={() => onFieldBlur?.('districtId')}
                aria-invalid={Boolean(errors.districtId)}
                aria-describedby={describedBy(
                  errors.districtId ? `${idPrefix}-district-error` : undefined,
                  districtLoadError ? `${idPrefix}-district-load-error` : undefined
                )}
              >
                <SelectValue placeholder={text.selectDistrict} />
              </SelectTrigger>
              <SelectContent>
                {districts.map(district => (
                  <SelectItem key={district.idDistrito} value={String(district.idDistrito)}>
                    {district.nombre}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <FieldError id={`${idPrefix}-district-error`} message={errors.districtId} />
          {districtLoadError ? (
            <span id={`${idPrefix}-district-load-error`} role="alert" className="block text-sm text-destructive">
              {districtLoadError}
            </span>
          ) : null}
        </div>
      </div>

      <div className="grid min-w-0 gap-1.5">
        <Label htmlFor={`${idPrefix}-economic-activity`}>{text.economicActivity}</Label>
        <Textarea
          id={`${idPrefix}-economic-activity`}
          name="economicActivity"
          placeholder={text.economicActivityPlaceholder}
          value={value.economicActivity}
          onChange={event => onChange({ ...value, economicActivity: event.target.value })}
          onBlur={() => onFieldBlur?.('economicActivity')}
          aria-invalid={Boolean(errors.economicActivity)}
          aria-describedby={errors.economicActivity ? `${idPrefix}-economic-activity-error` : undefined}
          disabled={disabled}
        />
        <FieldError
          id={`${idPrefix}-economic-activity-error`}
          message={errors.economicActivity}
        />
      </div>
    </div>
  );
}
