import { useState, useCallback, useRef, useEffect } from 'react';
import { DataSourceStatusEnum, TypeOfOriginEnum } from '@ikxvxn/databi-sharedtypes';
import { pingExternalDb } from '@/api/externalDbService';
import { getLocaleTexts } from '@/i18n';
import { toEnumKey } from '@/lib/utils';
import { TIMING } from '@/config/timing';
import { useAppSelector } from '@/hooks/useStore';
import { selectCurrentCompanyId } from '@/store/authSlice';

type OnStatus = (s: DataSourceStatusEnum) => void;

const TIMEOUT_MS = TIMING.CONNECTION_TIMEOUT_MS;
const MIN_SPINNER_MS = TIMING.MIN_SPINNER_MS;

export function useConnectionVerify(onStatusChange?: OnStatus) {
  const companyId = useAppSelector(selectCurrentCompanyId);
  const [isChecking, setIsChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const abortedRef = useRef(false);
  const timeoutRef = useRef<number | null>(null);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      abortedRef.current = true;
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    };
  }, []);

  const verify = useCallback(
    async (connectionUrl: string, selectedProvider?: number) => {
      const locale = getLocaleTexts();
      const texts = locale.pages?.dataSources?.modal?.verifyErrors;
      if (!companyId) {
        setError(locale.pages.authorizationAdmin.companyRequired);
        setIsChecking(false);
        onStatusChange?.(DataSourceStatusEnum.error);
        return;
      }

      // Reset state
      abortedRef.current = false;
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }

      setError(null);
      setIsChecking(true);

      // Setup timeout
      timeoutRef.current = window.setTimeout(() => {
        abortedRef.current = true;
        setError(texts?.aborted ?? 'Timeout');
        setIsChecking(false);
        onStatusChange?.(DataSourceStatusEnum.error);
      }, TIMEOUT_MS);

      try {
        // Convert provider enum to string using toEnumKey
        const providerString =
          selectedProvider != null
            ? (toEnumKey(TypeOfOriginEnum, selectedProvider) ?? String(selectedProvider))
            : '';

        // Minimum delay for UX
        const minDelay = new Promise((res) => setTimeout(res, MIN_SPINNER_MS));
        const fetchPromise = pingExternalDb(connectionUrl, providerString, companyId);
        const [data] = await Promise.all([fetchPromise, minDelay]);

        // Check if aborted during request
        if (abortedRef.current) return;

        if (data?.ok === true) {
          onStatusChange?.(DataSourceStatusEnum.incomplete);
          setError(null);
        } else {
          onStatusChange?.(DataSourceStatusEnum.error);
          setError(texts?.cannotVerify ?? 'Cannot verify');
        }
      } catch (err: unknown) {
        if (abortedRef.current) return;

        const isAbort = err instanceof Error && err.name === 'AbortError';
        setError(isAbort ? texts?.aborted : (texts?.general ?? 'Error'));
        onStatusChange?.(DataSourceStatusEnum.error);
      } finally {
        if (timeoutRef.current) {
          clearTimeout(timeoutRef.current);
          timeoutRef.current = null;
        }
        if (!abortedRef.current) {
          setIsChecking(false);
        }
      }
    },
    [companyId, onStatusChange]
  );

  const cancel = useCallback(() => {
    abortedRef.current = true;
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    setIsChecking(false);
  }, []);

  return { isChecking, error, verify, cancel } as const;
}
