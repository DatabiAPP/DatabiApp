'use client';

import { useEffect, useMemo, useState } from 'react';
import { useAppSelector } from '@/hooks/useStore';
import { useGeoData } from '@/hooks/useGeoData';
import { useResolvedGeoLocation } from '@/hooks/useResolvedGeoLocation';
import {
  selectProvincias,
  selectCantonsByProvincia,
  selectDistritosByCanton,
} from '@/store/geoSlice';
import { SelectOptions } from '@/components/SelectOptions';
import { getLocaleTexts } from '@/i18n';
import type { IGeoAncestry } from '@/api/geoService';

interface Props {
  /** Valor inicial de la fila: hoy el backend siempre entrega el objeto ya resuelto
   * `{ provincia, canton, distrito }`; se soporta código numérico o texto legado por
   * compatibilidad, resolviéndolos del lado del cliente vía `useResolvedGeoLocation`. */
  value?: unknown;
  onChange: (districtId: number | undefined) => void;
  /** Se dispara con el objeto ancestry completo cuando el usuario elige un distrito nuevo,
   * para que el padre pueda reflejarlo de inmediato (ej. en "Información General") sin
   * esperar a que el backend vuelva a resolverlo. */
  onResolvedChange?: (ancestry: IGeoAncestry | undefined) => void;
  compact?: boolean;
  disabled?: boolean;
  error?: string;
}

function isGeoAncestry(value: unknown): value is IGeoAncestry {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.provincia === 'object' &&
    v.provincia !== null &&
    typeof v.canton === 'object' &&
    v.canton !== null &&
    typeof v.distrito === 'object' &&
    v.distrito !== null
  );
}

/**
 * Selector en cascada Provincia → Cantón → Distrito para params de tipo geolocation.
 * Si el valor ya viene resuelto (forma habitual hoy), se usa directo sin llamadas;
 * si viene como código/texto legado, se resuelve con `useResolvedGeoLocation`.
 */
export function GeoParamEditor({ value, onChange, onResolvedChange, compact = false, disabled, error }: Props) {
  const locale = getLocaleTexts();
  const ui = locale.pages.dataViewer.editParams;

  const ancestryValue = isGeoAncestry(value) ? value : undefined;
  const legacyResolved = useResolvedGeoLocation(ancestryValue ? undefined : value);
  const resolved = ancestryValue
    ? { ...ancestryValue, resolving: false, failed: false }
    : legacyResolved;

  const [province, setProvince] = useState('');
  const [canton, setCanton] = useState('');
  const [selectedDistrictId, setSelectedDistrictId] = useState<number | undefined>(
    ancestryValue
      ? ancestryValue.distrito.idDistrito
      : typeof value === 'number'
        ? value
        : undefined
  );

  const provincias = useAppSelector(selectProvincias);
  const cantonsByProvincia = useAppSelector(selectCantonsByProvincia);
  const distritosByCanton = useAppSelector(selectDistritosByCanton);
  useGeoData({ province, canton });

  // Preselecciona la cascada apenas se resuelve la ubicación actual del valor inicial.
  useEffect(() => {
    if (!resolved.provincia || !resolved.canton) return;
    const nextProvince = String(resolved.provincia.idProvincia);
    const nextCanton = String(resolved.canton.idCanton);
    setProvince((current) => current === nextProvince ? current : nextProvince);
    setCanton((current) => current === nextCanton ? current : nextCanton);
    if (resolved.distrito) {
      const nextDistrict = resolved.distrito.idDistrito;
      setSelectedDistrictId((current) => current === nextDistrict ? current : nextDistrict);
    }
  }, [resolved.provincia, resolved.canton, resolved.distrito]);

  const provinceMap = useMemo(
    () => new Map(provincias.map((p) => [p.idProvincia, p.nombre])),
    [provincias]
  );
  const cantonMap = useMemo(
    () =>
      new Map(
        (province ? (cantonsByProvincia[Number(province)] ?? []) : []).map((c) => [
          c.idCanton,
          c.nombre,
        ])
      ),
    [province, cantonsByProvincia]
  );
  const districtMap = useMemo(
    () =>
      new Map(
        (canton ? (distritosByCanton[Number(canton)] ?? []) : []).map((d) => [
          d.idDistrito,
          d.nombre,
        ])
      ),
    [canton, distritosByCanton]
  );

  const selectSize = compact ? 'xs' : 'default';

  return (
    <div className="flex flex-col gap-2">
      <div className={compact ? 'grid grid-cols-3 gap-1' : 'grid grid-cols-1 sm:grid-cols-3 gap-2'}>
        <SelectOptions
          options={provinceMap}
          value={province ? Number(province) : undefined}
          onChange={(v) => {
            setProvince(v !== undefined ? String(v) : '');
            setCanton('');
            setSelectedDistrictId(undefined);
            onChange(undefined);
            onResolvedChange?.(undefined);
          }}
          disabled={disabled}
          size={selectSize}
          placeholder={ui.provincePlaceholder}
        />
        <SelectOptions
          options={cantonMap}
          value={canton ? Number(canton) : undefined}
          onChange={(v) => {
            setCanton(v !== undefined ? String(v) : '');
            setSelectedDistrictId(undefined);
            onChange(undefined);
            onResolvedChange?.(undefined);
          }}
          disabled={disabled || !province}
          size={selectSize}
          placeholder={ui.cantonPlaceholder}
        />
        <SelectOptions
          options={districtMap}
          value={selectedDistrictId}
          onChange={(v) => {
            setSelectedDistrictId(v);
            onChange(v);

            if (v === undefined) {
              onResolvedChange?.(undefined);
              return;
            }
            const provinciaName = provinceMap.get(Number(province));
            const cantonName = cantonMap.get(Number(canton));
            const distritoName = districtMap.get(v);
            if (provinciaName && cantonName && distritoName) {
              onResolvedChange?.({
                provincia: { idProvincia: Number(province), nombre: provinciaName },
                canton: {
                  idCanton: Number(canton),
                  idProvincia: Number(province),
                  nombre: cantonName,
                },
                distrito: { idDistrito: v, idCanton: Number(canton), nombre: distritoName },
              });
            }
          }}
          disabled={disabled || !canton}
          size={selectSize}
          placeholder={ui.districtPlaceholder}
        />
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

export default GeoParamEditor;
