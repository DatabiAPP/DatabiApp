'use client';

import { useId } from 'react';
import { LoaderCircle } from 'lucide-react';
import {
  hasCostaRicanIdNumberFormat,
  type CompanyBusinessProfileInput,
} from '@ikxvxn/databi-sharedtypes';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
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
  errors?: CompanyBusinessProfileFieldErrors;
  disabled?: boolean;
}

function describedBy(...ids: Array<string | undefined>) {
  return ids.filter((id): id is string => Boolean(id)).join(' ') || undefined;
}

function FieldError({ id, message }: { id: string; message?: string | null }) {
  return message ? (
    <span id={id} className="block text-sm text-destructive">{message}</span>
  ) : null;
}

export default function CompanyBusinessProfileFields({
  value,
  onChange,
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
  const { loadingCantones, loadingDistritos } = useGeoData({
    province: value.provinceId,
    canton: value.cantonId,
  });
  const provinceLoadError = geoErrorPointer === 1 ? geoError : null;
  const cantonLoadError = geoErrorPointer === 2 ? geoError : null;
  const districtLoadError = geoErrorPointer === 3 ? geoError : null;

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <label className="grid gap-2 text-sm font-medium">
        {text.businessName}
        <Input
          id={`${idPrefix}-name`}
          value={value.name}
          onChange={event => onChange({ ...value, name: event.target.value })}
          aria-invalid={Boolean(errors.name)}
          aria-describedby={errors.name ? `${idPrefix}-name-error` : undefined}
          disabled={disabled}
        />
        <FieldError id={`${idPrefix}-name-error`} message={errors.name} />
      </label>
      <label className="grid gap-2 text-sm font-medium">
        {text.companyType}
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
      </label>
      <label className="grid gap-2 text-sm font-medium">
        {text.phone}
        <Input
          id={`${idPrefix}-phone`}
          type="tel"
          inputMode="numeric"
          value={value.phone}
          onChange={event => onChange({
            ...value,
            phone: event.target.value.replace(/\D/g, ''),
          })}
          aria-invalid={Boolean(errors.phone)}
          aria-describedby={errors.phone ? `${idPrefix}-phone-error` : undefined}
          disabled={disabled}
        />
        <FieldError id={`${idPrefix}-phone-error`} message={errors.phone} />
      </label>
      <label className="grid gap-2 text-sm font-medium">
        {text.idNumber}
        <Input
          id={`${idPrefix}-id-number`}
          type="tel"
          inputMode="numeric"
          value={value.idNumber}
          onChange={event => onChange({
            ...value,
            idNumber: event.target.value.replace(/\D/g, ''),
          })}
          aria-invalid={Boolean(errors.idNumber)}
          aria-describedby={errors.idNumber ? `${idPrefix}-id-number-error` : undefined}
          disabled={disabled}
        />
        <FieldError id={`${idPrefix}-id-number-error`} message={errors.idNumber} />
      </label>
      <label className="grid gap-2 text-sm font-medium">
        {text.province}
        <Select
          value={value.provinceId}
          onValueChange={provinceId => onChange({
            ...value,
            provinceId,
            cantonId: '',
            districtId: '',
          })}
          disabled={disabled || loadingProvincias}
        >
          <SelectTrigger
            id={`${idPrefix}-province`}
            aria-invalid={Boolean(errors.provinceId)}
            aria-describedby={describedBy(
              errors.provinceId ? `${idPrefix}-province-error` : undefined,
              provinceLoadError ? `${idPrefix}-province-load-error` : undefined
            )}
            aria-busy={loadingProvincias}
          >
            <SelectValue placeholder={text.selectProvince} />
            {loadingProvincias ? (
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
            ) : null}
          </SelectTrigger>
          <SelectContent>
            {provinces.map(province => (
              <SelectItem key={province.idProvincia} value={String(province.idProvincia)}>
                {province.nombre}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {loadingProvincias ? (
          <span role="status" className="sr-only">{text.loadingProvinces}</span>
        ) : null}
        <FieldError id={`${idPrefix}-province-error`} message={errors.provinceId} />
        {provinceLoadError ? (
          <span id={`${idPrefix}-province-load-error`} role="alert" className="block text-sm text-destructive">
            {provinceLoadError}
          </span>
        ) : null}
      </label>
      <label className="grid gap-2 text-sm font-medium">
        {text.canton}
        <Select
          value={value.cantonId}
          onValueChange={cantonId => onChange({ ...value, cantonId, districtId: '' })}
          disabled={disabled || !value.provinceId || loadingCantones}
        >
          <SelectTrigger
            id={`${idPrefix}-canton`}
            aria-invalid={Boolean(errors.cantonId)}
            aria-describedby={describedBy(
              errors.cantonId ? `${idPrefix}-canton-error` : undefined,
              cantonLoadError ? `${idPrefix}-canton-load-error` : undefined
            )}
            aria-busy={loadingCantones}
          >
            <SelectValue placeholder={text.selectCanton} />
            {loadingCantones ? (
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
            ) : null}
          </SelectTrigger>
          <SelectContent>
            {cantons.map(canton => (
              <SelectItem key={canton.idCanton} value={String(canton.idCanton)}>
                {canton.nombre}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {loadingCantones ? (
          <span role="status" className="sr-only">{text.loadingCanton}</span>
        ) : null}
        <FieldError id={`${idPrefix}-canton-error`} message={errors.cantonId} />
        {cantonLoadError ? (
          <span id={`${idPrefix}-canton-load-error`} role="alert" className="block text-sm text-destructive">
            {cantonLoadError}
          </span>
        ) : null}
      </label>
      <label className="grid gap-2 text-sm font-medium">
        {text.district}
        <Select
          value={value.districtId}
          onValueChange={districtId => onChange({ ...value, districtId })}
          disabled={disabled || !value.cantonId || loadingDistritos}
        >
          <SelectTrigger
            id={`${idPrefix}-district`}
            aria-invalid={Boolean(errors.districtId)}
            aria-describedby={describedBy(
              errors.districtId ? `${idPrefix}-district-error` : undefined,
              districtLoadError ? `${idPrefix}-district-load-error` : undefined
            )}
            aria-busy={loadingDistritos}
          >
            <SelectValue placeholder={text.selectDistrict} />
            {loadingDistritos ? (
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
            ) : null}
          </SelectTrigger>
          <SelectContent>
            {districts.map(district => (
              <SelectItem key={district.idDistrito} value={String(district.idDistrito)}>
                {district.nombre}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {loadingDistritos ? (
          <span role="status" className="sr-only">{text.loadingDistrict}</span>
        ) : null}
        <FieldError id={`${idPrefix}-district-error`} message={errors.districtId} />
        {districtLoadError ? (
          <span id={`${idPrefix}-district-load-error`} role="alert" className="block text-sm text-destructive">
            {districtLoadError}
          </span>
        ) : null}
      </label>
      <label className="grid gap-2 text-sm font-medium md:col-span-2">
        {text.economicActivity}
        <Textarea
          id={`${idPrefix}-economic-activity`}
          value={value.economicActivity}
          onChange={event => onChange({ ...value, economicActivity: event.target.value })}
          aria-invalid={Boolean(errors.economicActivity)}
          aria-describedby={errors.economicActivity ? `${idPrefix}-economic-activity-error` : undefined}
          disabled={disabled}
        />
        <FieldError
          id={`${idPrefix}-economic-activity-error`}
          message={errors.economicActivity}
        />
      </label>
    </div>
  );
}
