'use client';

import { useEffect, useRef, useState } from 'react';
import { useAppDispatch, useAppSelector } from './useStore';
import { useGeoData } from './useGeoData';
import {
  selectProvincias,
  selectDistritoAncestryMap,
  selectLoadingAncestryFor,
  fetchDistritoAncestry,
  fetchCantonsByProvincia,
  fetchDistritosByCanton,
} from '@/store/geoSlice';
import type { IProvincia, ICanton, IDistrito } from '@ikxvxn/databi-sharedtypes';

export interface ResolvedGeoLocation {
  provincia?: IProvincia;
  canton?: ICanton;
  distrito?: IDistrito;
  resolving: boolean;
  /** true si no se pudo resolver el valor (código inexistente o texto sin match). */
  failed: boolean;
}

/**
 * Resuelve un valor de parámetro geolocation (código numérico de distrito, o texto
 * "Provincia - Cantón - Distrito") a sus objetos IProvincia/ICanton/IDistrito completos,
 * para mostrarlo en modo lectura. Reusa el mismo cache de /geo que el editor de cascada.
 */
export function useResolvedGeoLocation(value: unknown): ResolvedGeoLocation {
  const dispatch = useAppDispatch();
  const hasValueToResolve = value !== undefined && value !== null && String(value).trim() !== '';
  // Garantiza que la lista de provincias esté cargada cuando exista un valor por resolver.
  useGeoData({ province: '', canton: '', skipInitialFetch: !hasValueToResolve });

  const numericValue = typeof value === 'number' ? value : undefined;
  const rawLabel = typeof value === 'string' && value.trim() !== '' ? value : undefined;

  const provincias = useAppSelector(selectProvincias);
  const ancestryMap = useAppSelector(selectDistritoAncestryMap);
  const loadingAncestryFor = useAppSelector(selectLoadingAncestryFor);
  const cantonsByProvincia = useAppSelector((state) => state.geo.cantonsByProvincia);
  const distritosByCanton = useAppSelector((state) => state.geo.distritosByCanton);
  const cantonsByProvinciaRef = useRef(cantonsByProvincia);
  const distritosByCantonRef = useRef(distritosByCanton);
  cantonsByProvinciaRef.current = cantonsByProvincia;
  distritosByCantonRef.current = distritosByCanton;

  const [labelResolved, setLabelResolved] = useState<{
    provincia: IProvincia;
    canton: ICanton;
    distrito: IDistrito;
  } | null>(null);
  const [labelFailed, setLabelFailed] = useState(false);
  const [labelResolving, setLabelResolving] = useState(false);
  const [ancestryFailed, setAncestryFailed] = useState(false);

  const ancestry = numericValue !== undefined ? ancestryMap[numericValue] : undefined;
  const resolvingAncestry =
    numericValue !== undefined && !ancestry && !!loadingAncestryFor[numericValue];

  useEffect(() => {
    setAncestryFailed(false);
    if (
      numericValue === undefined ||
      ancestryMap[numericValue] ||
      loadingAncestryFor[numericValue]
    ) {
      return;
    }
    let cancelled = false;
    void dispatch(fetchDistritoAncestry(numericValue)).then((result) => {
      if (cancelled) return;
      if (fetchDistritoAncestry.rejected.match(result)) {
        if (result.error?.name !== 'ConditionError') setAncestryFailed(true);
      } else if (fetchDistritoAncestry.fulfilled.match(result) && !result.payload.ancestry) {
        setAncestryFailed(true);
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [numericValue]);

  useEffect(() => {
    setLabelResolved(null);
    setLabelFailed(false);
    if (!rawLabel || provincias.length === 0) return;

    const parts = rawLabel
      .split('-')
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length < 3) {
      setLabelFailed(true);
      return;
    }
    const [provName, cantName, distName] = parts;
    const provinciaMatch = provincias.find(
      (p) => p.nombre.toLowerCase() === provName.toLowerCase()
    );
    if (!provinciaMatch) {
      setLabelFailed(true);
      return;
    }

    let cancelled = false;
    setLabelResolving(true);
    (async () => {
      try {
        const cantonesResult =
          cantonsByProvinciaRef.current[provinciaMatch.idProvincia] ??
          (await dispatch(fetchCantonsByProvincia(provinciaMatch.idProvincia)).unwrap());
        const cantonMatch = cantonesResult.find(
          (c) => c.nombre.toLowerCase() === cantName.toLowerCase()
        );
        if (!cantonMatch) throw new Error('canton not found');

        const distritosResult =
          distritosByCantonRef.current[cantonMatch.idCanton] ??
          (await dispatch(fetchDistritosByCanton(cantonMatch.idCanton)).unwrap());
        const distritoMatch = distritosResult.find(
          (d) => d.nombre.toLowerCase() === distName.toLowerCase()
        );
        if (!distritoMatch) throw new Error('distrito not found');

        if (cancelled) return;
        setLabelResolved({
          provincia: provinciaMatch,
          canton: cantonMatch,
          distrito: distritoMatch,
        });
      } catch {
        if (!cancelled) setLabelFailed(true);
      } finally {
        if (!cancelled) setLabelResolving(false);
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rawLabel, provincias]);

  if (ancestry) {
    return {
      provincia: ancestry.provincia,
      canton: ancestry.canton,
      distrito: ancestry.distrito,
      resolving: false,
      failed: false,
    };
  }
  if (labelResolved) {
    return { ...labelResolved, resolving: false, failed: false };
  }
  return {
    resolving: resolvingAncestry || labelResolving,
    failed:
      numericValue !== undefined
        ? ancestryFailed
        : rawLabel !== undefined
          ? labelFailed
          : false,
  };
}
