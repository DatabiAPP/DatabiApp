import { useState, useCallback, useRef, useEffect } from 'react';
import { DataSourceStatusEnum, TypeOfOriginEnum, TypeOfOrigin } from '@ikxvxn/databi-sharedtypes';
import { apiFetch } from '@/api/apiClient';
import { getLocaleTexts } from '@/i18n';

type OnStatus = (s: DataSourceStatusEnum) => void;

const TIMEOUT_MS = 10000;
const MIN_SPINNER_MS = 1500;

export function useConnectionVerify(onStatusChange?: OnStatus) {
  const [isChecking, setIsChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const controllerRef = useRef<AbortController | null>(null);
  const timeoutRef = useRef<number | null>(null);

  // cleanup on unmount
  useEffect(() => {
    return () => {
      controllerRef.current?.abort();
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    };
  }, []);

  const verify = useCallback(
    async (connectionName: string, selectedProvider?: number | string) => {
      const locale = getLocaleTexts();
      const texts = locale.pages?.dataSources?.modal?.verifyErrors;

      // abort previous pending call (if any)
      try {
        if (controllerRef.current) {
          controllerRef.current.abort();
          controllerRef.current = null;
        }
        if (timeoutRef.current) {
          clearTimeout(timeoutRef.current);
          timeoutRef.current = null;
        }
      } catch (e) {
        // ignore
      }

      setError(null);
      const controller = new AbortController();
      controllerRef.current = controller;
      timeoutRef.current = window.setTimeout(() => controller.abort(), TIMEOUT_MS);
      setIsChecking(true);

      try {
        const providerString = (() => {
          if (selectedProvider == null) return '';
          if (typeof selectedProvider === 'string') return selectedProvider;
          // numeric enum -> get the key name (reverse mapping exists for numeric enums)
          const key = (TypeOfOriginEnum as unknown as TypeOfOrigin)[selectedProvider];
          return key ?? String(selectedProvider);
        })();

        const endpoint = `/external-dbs/pingByDbURL?endpointUrl=${encodeURIComponent(
          connectionName
        )}&typeOfOrigin=${encodeURIComponent(providerString)}`;

        const minDelay = new Promise((res) => setTimeout(res, MIN_SPINNER_MS));
        const fetchPromise = apiFetch(endpoint, { method: 'GET', signal: controller.signal });
        const [data] = await Promise.all([fetchPromise, minDelay]);

        if (data && (data as { ok?: boolean }).ok === true) {
          Promise.resolve().then(() => onStatusChange?.(DataSourceStatusEnum.incomplete));
          setError(null);
        } else {
          Promise.resolve().then(() => onStatusChange?.(DataSourceStatusEnum.error));
          setError(texts!.cannotVerify);
        }
      } catch (err: unknown) {
        const name = (err as any)?.name;
        if (name === 'AbortError') {
          setError(texts!.aborted);
        } else {
          setError(texts!.general);
        }
        Promise.resolve().then(() => onStatusChange?.(DataSourceStatusEnum.error));
      } finally {
        if (timeoutRef.current) {
          clearTimeout(timeoutRef.current);
          timeoutRef.current = null;
        }
        controllerRef.current = null;
        setIsChecking(false);
      }
    },
    [onStatusChange]
  );

  const cancel = useCallback(() => {
    if (controllerRef.current) {
      controllerRef.current.abort();
      controllerRef.current = null;
    }
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    setIsChecking(false);
  }, []);

  return { isChecking, error, verify, cancel } as const;
}
