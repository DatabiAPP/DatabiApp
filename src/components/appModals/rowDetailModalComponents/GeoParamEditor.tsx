'use client';

import { useEffect, useMemo, useState } from 'react';
import { useAppDispatch, useAppSelector } from '@/hooks/useStore';
import { useGeoData } from '@/hooks/useGeoData';
import {
  selectProvincias,
  selectCantones,
  selectDistritos,
  selectDistritoAncestryMap,
  selectLoadingAncestryFor,
  fetchDistritoAncestry,
  fetchCantonsByProvincia,
  fetchDistritosByCanton,
} from '@/store/geoSlice';
import { SelectOptions } from '@/components/SelectOptions';
import { getLocaleTexts } from '@/i18n';

interface Props {
  /** Valor inicial de la fila: puede ser el código numérico de distrito, o un texto
   * ya resuelto (ej. "Provincia - Cantón - Distrito") si la fuente lo devuelve así. */
  value?: unknown;
  onChange: (districtId: number | undefined) => void;
  disabled?: boolean;
  error?: string;
}

/**
 * Selector en cascada Provincia → Cantón → Distrito para params de tipo geolocation.
 * Resuelve la provincia/cantón del valor actual (por código vía lookup inverso, o por
 * nombre si el valor ya viene como texto resuelto) para preseleccionar la cascada.
 */
export function GeoParamEditor({ value, onChange, disabled, error }: Props) {
  const locale = getLocaleTexts();
  const ui = locale.pages.dataViewer.editParams;
  const dispatch = useAppDispatch();

  const [province, setProvince] = useState('');
  const [canton, setCanton] = useState('');
  const numericValue = typeof value === 'number' ? value : undefined;
  const resolvedLabel = typeof value === 'string' && value.trim() !== '' ? value : undefined;
  const [selectedDistrictId, setSelectedDistrictId] = useState<number | undefined>(numericValue);
  const [labelResolveFailed, setLabelResolveFailed] = useState(false);

  const provincias = useAppSelector(selectProvincias);
  const cantones = useAppSelector(selectCantones);
  const distritos = useAppSelector(selectDistritos);
  const ancestryMap = useAppSelector(selectDistritoAncestryMap);
  const loadingAncestryFor = useAppSelector(selectLoadingAncestryFor);
  useGeoData({ province, canton });

  const ancestry = numericValue !== undefined ? ancestryMap[numericValue] : undefined;
  const resolvingAncestry =
    numericValue !== undefined && !ancestry && !!loadingAncestryFor[numericValue];

  // Caso 1: valor numérico -> lookup inverso (ancestry) para nombre y preselección.
  useEffect(() => {
    if (
      numericValue !== undefined &&
      !ancestryMap[numericValue] &&
      !loadingAncestryFor[numericValue]
    ) {
      dispatch(fetchDistritoAncestry(numericValue));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [numericValue]);

  useEffect(() => {
    if (numericValue === undefined || !ancestry) return;
    setProvince(String(ancestry.provincia.idProvincia));
    setCanton(String(ancestry.canton.idCanton));
  }, [ancestry, numericValue]);

  // Caso 2: valor como texto "Provincia - Cantón - Distrito" -> resolver por nombre
  // contra el mismo dataset de /geo para preseleccionar la cascada.
  useEffect(() => {
    if (!resolvedLabel || provincias.length === 0) return;

    const parts = resolvedLabel
      .split('-')
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length < 3) {
      setLabelResolveFailed(true);
      return;
    }
    const [provName, cantName, distName] = parts;
    const provinciaMatch = provincias.find(
      (p) => p.nombre.toLowerCase() === provName.toLowerCase()
    );
    if (!provinciaMatch) {
      setLabelResolveFailed(true);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const cantonesResult = await dispatch(
          fetchCantonsByProvincia(provinciaMatch.idProvincia)
        ).unwrap();
        const cantonMatch = cantonesResult.find(
          (c) => c.nombre.toLowerCase() === cantName.toLowerCase()
        );
        if (!cantonMatch) throw new Error('canton not found');

        const distritosResult = await dispatch(
          fetchDistritosByCanton(cantonMatch.idCanton)
        ).unwrap();
        const distritoMatch = distritosResult.find(
          (d) => d.nombre.toLowerCase() === distName.toLowerCase()
        );
        if (!distritoMatch) throw new Error('distrito not found');

        if (cancelled) return;
        setProvince(String(provinciaMatch.idProvincia));
        setCanton(String(cantonMatch.idCanton));
        setSelectedDistrictId(distritoMatch.idDistrito);
      } catch {
        if (!cancelled) setLabelResolveFailed(true);
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolvedLabel, provincias]);

  const provinceMap = useMemo(
    () => new Map(provincias.map((p) => [p.idProvincia, p.nombre])),
    [provincias]
  );
  const cantonMap = useMemo(() => new Map(cantones.map((c) => [c.idCanton, c.nombre])), [cantones]);
  const districtMap = useMemo(
    () => new Map(distritos.map((d) => [d.idDistrito, d.nombre])),
    [distritos]
  );

  const currentValueText = useMemo(() => {
    if (resolvedLabel)
      return labelResolveFailed ? `${resolvedLabel} (${ui.geoUnresolvedValue})` : resolvedLabel;
    if (numericValue === undefined) return ui.geoNoValue;
    if (ancestry) {
      return ui.geoCurrentValueResolved
        .replace('{provincia}', ancestry.provincia.nombre)
        .replace('{canton}', ancestry.canton.nombre)
        .replace('{distrito}', ancestry.distrito.nombre);
    }
    if (resolvingAncestry) return ui.geoResolvingValue;
    return ui.geoUnresolvedValue;
  }, [resolvedLabel, labelResolveFailed, numericValue, ancestry, resolvingAncestry, ui]);

  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs text-muted-foreground">{currentValueText}</p>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <SelectOptions
          options={provinceMap}
          value={province ? Number(province) : undefined}
          onChange={(v) => {
            setProvince(v !== undefined ? String(v) : '');
            setCanton('');
          }}
          disabled={disabled}
          placeholder={ui.provincePlaceholder}
        />
        <SelectOptions
          options={cantonMap}
          value={canton ? Number(canton) : undefined}
          onChange={(v) => setCanton(v !== undefined ? String(v) : '')}
          disabled={disabled || !province}
          placeholder={ui.cantonPlaceholder}
        />
        <SelectOptions
          options={districtMap}
          value={selectedDistrictId}
          onChange={(v) => {
            setSelectedDistrictId(v);
            onChange(v);
          }}
          disabled={disabled || !canton}
          placeholder={ui.districtPlaceholder}
        />
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

export default GeoParamEditor;
