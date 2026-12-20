import { useState, useCallback } from 'react';
import { toast } from 'sonner';
import { getLocaleTexts } from '@/i18n';
import { downloadBlobAsFile } from '@/lib/downloadFile';

interface UseDownloadFileOptions {
  defaultErrorMessage?: string;
  title?: string;
  successMessage?: string;
  successCallback?: () => void;
}

/**
 * Hook reutilizable para descargar archivos (Excel, CSV, etc.) desde una URL.
 * Maneja errores y muestra toasts de éxito/error.
 */
export function useDownloadFile(url: string, fileName: string, options?: UseDownloadFileOptions) {
  const [isDownloading, setIsDownloading] = useState(false);
  const locale = getLocaleTexts();
  const parameterModalTexts = locale.pages.parameters.modal.ui;

  const download = useCallback(async () => {
    setIsDownloading(true);

    try {
      const response = await fetch(url, { credentials: 'include' });

      if (!response.ok) {
        throw new Error(
          options?.defaultErrorMessage ??
            parameterModalTexts.downloadTemplateError ??
            'Error al descargar el archivo'
        );
      }

      const blob = await response.blob();
      downloadBlobAsFile(blob, fileName);

      if (options?.successCallback) {
        options.successCallback();
      }

      toast.success(
        options?.title ?? parameterModalTexts.downloadExcelButton ?? 'Descarga completada',
        {
          description: options?.successMessage ?? `${fileName} ha sido descargado correctamente.`,
        }
      );
    } catch (error) {
      const errorMessage =
        error instanceof Error
          ? error.message
          : (options?.defaultErrorMessage ??
            parameterModalTexts.downloadTemplateError ??
            'Error al descargar el archivo');

      toast.error(parameterModalTexts.downloadTemplateError ?? 'Error en la descarga', {
        description: errorMessage,
      });
    } finally {
      setIsDownloading(false);
    }
  }, [url, fileName, options, parameterModalTexts]);

  return { download, isDownloading };
}
