import { useCallback } from 'react';
import { MAX_FILE_SIZE_BYTES, VALID_FILE_TYPES } from '@/config/api';
import { getLocaleTexts } from '@/i18n';
import { toast } from 'sonner';

export function useExcelUploadValidation() {
  const locale = getLocaleTexts();
  const modal = locale.pages.parameters.modal;

  const validateExcelFile = useCallback(
    (file: File): boolean => {
      // Validar tipo de archivo
      if (!VALID_FILE_TYPES.includes(file.type)) {
        toast.error(modal.ui.invalidFileType);
        return false;
      }

      // Validar tamaño
      if (file.size > MAX_FILE_SIZE_BYTES) {
        toast.error(modal.ui.fileTooLarge);
        return false;
      }

      return true;
    },
    [modal.ui.invalidFileType, modal.ui.fileTooLarge]
  );

  return { validateExcelFile };
}
