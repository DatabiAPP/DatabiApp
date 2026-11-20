import { useEffect } from 'react';
import {
  fetchCountries,
  selectCountries,
  selectCountriesError,
  selectCountriesLoaded,
  selectCountriesLoading,
} from '@/store/countrySlice';
import { useAppDispatch, useAppSelector } from './useStore';

export function useCountries() {
  const dispatch = useAppDispatch();
  const countries = useAppSelector(selectCountries);
  const loading = useAppSelector(selectCountriesLoading);
  const loaded = useAppSelector(selectCountriesLoaded);
  const error = useAppSelector(selectCountriesError);

  useEffect(() => {
    if (!loaded && !loading) void dispatch(fetchCountries());
  }, [dispatch, loaded, loading]);

  return { countries, loading, loaded, error };
}
