import { useEffect } from 'react';
import { useAppDispatch, useAppSelector } from '@/hooks/useStore';
import {
  fetchProvinciasList,
  fetchCantonsByProvincia,
  fetchDistritosByCanton,
  setSelectedProvincia,
  setSelectedCanton,
  selectLoadingCantones,
  selectLoadingDistritos,
  selectGeoErrorPointer,
} from '@/store/geoSlice';

const RETRY_PROVINCIAS_INTERVAL_MS = 10_000;

interface UseGeoDataParams {
  province: string;
  canton: string;
}

/**
 * Hook que maneja la carga en cascada de datos geográficos con caché de forma granular.
 */
export function useGeoData({ province, canton }: UseGeoDataParams) {
  const dispatch = useAppDispatch();
  const loadingCantones = useAppSelector(selectLoadingCantones);
  const loadingDistritos = useAppSelector(selectLoadingDistritos);
  const errorPointer = useAppSelector(selectGeoErrorPointer);
  const cantonsByProvincia = useAppSelector((state) => state.geo.cantonsByProvincia);
  const distritosByCanton = useAppSelector((state) => state.geo.distritosByCanton);

  // Cargar provincias al montar el componente
  useEffect(() => {
    dispatch(fetchProvinciasList() as any);
  }, [dispatch]);

  // Retry periódico si provincias fallaron (errorPointer === 1)
  useEffect(() => {
    if (errorPointer !== 1) return;
    const interval = setInterval(() => {
      dispatch(fetchProvinciasList() as any);
    }, RETRY_PROVINCIAS_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [errorPointer, dispatch]);

  // Cargar cantones cuando cambia la provincia (solo si no está en caché)
  useEffect(() => {
    if (province) {
      const provinciaNum = parseInt(province, 10);
      if (!isNaN(provinciaNum)) {
        dispatch(setSelectedProvincia(provinciaNum));
        if (!cantonsByProvincia[provinciaNum]) {
          dispatch(fetchCantonsByProvincia(provinciaNum) as any);
        }
      }
    }
  }, [province, dispatch, cantonsByProvincia]);

  // Cargar distritos cuando cambia el cantón (solo si no está en caché)
  useEffect(() => {
    if (canton) {
      const cantonNum = parseInt(canton, 10);
      if (!isNaN(cantonNum)) {
        dispatch(setSelectedCanton(cantonNum));
        if (!distritosByCanton[cantonNum]) {
          dispatch(fetchDistritosByCanton(cantonNum) as any);
        }
      }
    }
  }, [canton, dispatch, distritosByCanton]);

  return { loadingCantones, loadingDistritos };
}
