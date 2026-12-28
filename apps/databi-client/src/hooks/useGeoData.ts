import { useEffect } from 'react';
import { useAppDispatch, useAppSelector } from '@/hooks/useStore';
import {
  fetchProvinciasList,
  fetchCantonsByProvincia,
  fetchDistritosByCanton,
  setSelectedProvincia,
  setSelectedCanton,
  selectLoadingProvincias,
  selectLoadingCantones,
  selectLoadingDistritos,
  selectGeoErrorPointer,
  selectProvincias,
  selectSelectedProvincia,
  selectSelectedCanton,
} from '@/store/geoSlice';

const RETRY_PROVINCIAS_INTERVAL_MS = 10_000;

interface UseGeoDataParams {
  province: string;
  canton: string;
  skipInitialFetch?: boolean;
}

/**
 * Hook que maneja la carga en cascada de datos geográficos con caché de forma granular
 * y expone `geoReady` para revelar Provincia/Cantón/Distrito de forma atómica.
 */
export function useGeoData({ province, canton, skipInitialFetch = false }: UseGeoDataParams) {
  const dispatch = useAppDispatch();
  const loadingProvincias = useAppSelector(selectLoadingProvincias);
  const loadingCantones = useAppSelector(selectLoadingCantones);
  const loadingDistritos = useAppSelector(selectLoadingDistritos);
  const errorPointer = useAppSelector(selectGeoErrorPointer);
  const provincias = useAppSelector(selectProvincias);
  const selectedProvincia = useAppSelector(selectSelectedProvincia);
  const selectedCanton = useAppSelector(selectSelectedCanton);
  const cantonsByProvincia = useAppSelector((state) => state.geo.cantonsByProvincia);
  const distritosByCanton = useAppSelector((state) => state.geo.distritosByCanton);

  // Cargar provincias al montar el componente (solo si no están en caché)
  useEffect(() => {
    if (!skipInitialFetch && provincias.length === 0 && !loadingProvincias && errorPointer !== 1) {
      void dispatch(fetchProvinciasList());
    }
  }, [dispatch, errorPointer, loadingProvincias, provincias.length, skipInitialFetch]);

  // Retry periódico si provincias fallaron (errorPointer === 1)
  useEffect(() => {
    if (errorPointer !== 1) return;
    const interval = setInterval(() => {
      void dispatch(fetchProvinciasList());
    }, RETRY_PROVINCIAS_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [errorPointer, dispatch]);

  // Cargar cantones cuando cambia la provincia (sin resetear distritos si ya está seleccionada)
  useEffect(() => {
    if (!province) return;
    const provinciaNum = parseInt(province, 10);
    if (isNaN(provinciaNum)) return;

    if (selectedProvincia !== provinciaNum) {
      dispatch(setSelectedProvincia(provinciaNum));
    }
    if (!cantonsByProvincia[provinciaNum]) {
      void dispatch(fetchCantonsByProvincia(provinciaNum));
    }
  }, [province, dispatch, selectedProvincia, cantonsByProvincia]);

  // Cargar distritos cuando cambia el cantón
  useEffect(() => {
    if (!canton) return;
    const cantonNum = parseInt(canton, 10);
    if (isNaN(cantonNum)) return;

    if (selectedCanton !== cantonNum) {
      dispatch(setSelectedCanton(cantonNum));
    }
    if (!distritosByCanton[cantonNum]) {
      void dispatch(fetchDistritosByCanton(cantonNum));
    }
  }, [canton, dispatch, selectedCanton, distritosByCanton]);

  const provinciaNum = province ? parseInt(province, 10) : NaN;
  const cantonNum = canton ? parseInt(canton, 10) : NaN;
  const provincesReady = provincias.length > 0 && !loadingProvincias;
  const cantonsReady =
    !province ||
    isNaN(provinciaNum) ||
    errorPointer === 2 ||
    (Boolean(cantonsByProvincia[provinciaNum]) && !loadingCantones);
  const districtsReady =
    !canton ||
    isNaN(cantonNum) ||
    errorPointer === 3 ||
    (Boolean(distritosByCanton[cantonNum]) && !loadingDistritos);

  const geoReady = (provincesReady || errorPointer === 1) && cantonsReady && districtsReady;

  return { loadingCantones, loadingDistritos, geoReady };
}
