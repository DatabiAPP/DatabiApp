import { useEffect } from 'react';
import {
  fetchCountries,
  selectCountries,
  selectCountriesError,
  selectCountriesLoaded,
  selectCountriesLoading,
} from '@/store/countrySlice';
import { useAppDispatch, useAppSelector } from './useStore';

export function useCountries(options?: { enabled?: boolean }) {
  const enabled = options?.enabled ?? true;
  const dispatch = useAppDispatch();
  const countries = useAppSelector(selectCountries);
  const loading = useAppSelector(selectCountriesLoading);
  const loaded = useAppSelector(selectCountriesLoaded);
  const error = useAppSelector(selectCountriesError);

  useEffect(() => {
    if (enabled && !loaded && !loading && !error) void dispatch(fetchCountries());
  }, [dispatch, enabled, error, loaded, loading]);

  return { countries, loading, loaded, error };
}
