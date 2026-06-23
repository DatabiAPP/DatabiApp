'use client';

import React, { useRef } from 'react';
import StepWrapper from '@/components/appModals/StepWrapper';
import { SubseccionTitleGroup } from '@/components/seccionTitleGroups';
import { Label } from '@/components/ui/label';
import { ActionButton } from '@/components/ui/action-button';
import { getLocaleTexts } from '@/i18n';
import { VirtualParameterTypeEnum, VirtualPopulationMethodEnum } from '@ikxvxn/databi-sharedtypes';
import type { VirtualParameterStatus } from '@ikxvxn/databi-sharedtypes';
import { SelectOptions } from '@/components/SelectOptions';
import { createEnumMap } from '@/lib/utils';
import { MAX_FILE_SIZE_BYTES, VALID_FILE_TYPES } from '@/config/api';
import { Download, Upload } from 'lucide-react';

interface Props {
  isActive?: boolean;
  parameterType: VirtualParameterTypeEnum | undefined;
  populationMethod: VirtualPopulationMethodEnum | undefined;
  categories: string[];
  discreteCount: number | undefined;
  onPopulationMethodChange: (method: VirtualPopulationMethodEnum) => void;
  onDownloadTemplate: () => void;
  onUploadExcel: (file: File) => Promise<void>;
  isDownloading?: boolean;
  isUploading?: boolean;
  currentStatus?: VirtualParameterStatus;
  selectedFile?: File | null;
  readOnly?: boolean;
}

const StepMethodOptions = ({
  isActive = true,
  parameterType,
  populationMethod,
  categories,
  discreteCount,
  onPopulationMethodChange,
  onDownloadTemplate,
  onUploadExcel,
  isDownloading = false,
  isUploading = false,
  selectedFile,
  readOnly = false,
}: Props) => {
  const locale = getLocaleTexts();
  const modal = locale.pages.parameters.modal;
  const ui = modal.ui;
  const fileInputRef = useRef<HTMLInputElement>(null);

  const downloadButtonText = isDownloading ? ui.downloadingExcelButton : ui.downloadExcelButton;
  const uploadButtonText = isUploading ? ui.uploadingExcelButton : ui.uploadExcelButton;

  const populationMap = React.useMemo(
    () => createEnumMap(VirtualPopulationMethodEnum, modal.populationMethods),
    [modal.populationMethods]
  );

  const showCategories =
    populationMethod !== undefined &&
    populationMethod !== VirtualPopulationMethodEnum.excel &&
    parameterType === VirtualParameterTypeEnum.category &&
    categories.length > 0;

  const showDiscreteValues =
    populationMethod !== undefined &&
    populationMethod !== VirtualPopulationMethodEnum.excel &&
    parameterType === VirtualParameterTypeEnum.numeric_discrete &&
    discreteCount !== undefined;

  const handleUploadClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!VALID_FILE_TYPES.includes(file.type)) {
      alert(ui.invalidFileType);
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      alert(ui.fileTooLarge);
      return;
    }

    try {
      await onUploadExcel(file);
    } catch (error) {
      console.error('Error uploading file:', error);
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  return (
    <StepWrapper active={isActive}>
      <SubseccionTitleGroup
        title={ui.methodsTitle}
        description={ui.methodsDescription}
        ordinal={3}
      />

      <div className="flex flex-col gap-4">
        {/* Selector de método de populación */}
        <div className="flex flex-col gap-1.5">
          <Label>{ui.populationMethodLabel}</Label>
          <SelectOptions
            options={populationMap}
            value={populationMethod}
            onChange={(v) => {
              if (v !== undefined) onPopulationMethodChange(v as VirtualPopulationMethodEnum);
            }}
            disabled={!isActive || readOnly}
            placeholder={ui.populationMethodPlaceholder}
            className="!w-full"
          />
        </div>

        {/* Excel: descargar plantilla y subir completado */}
        {populationMethod === VirtualPopulationMethodEnum.excel && !readOnly && (
          <div className="flex flex-col gap-1.5">
            <Label>{ui.ExcelSyncMethodLabel}</Label>
            <div className="flex flex-col sm:flex-row gap-4">
              <ActionButton
                type="button"
                variant="outline"
                color="primary"
                icon={<Download />}
                className="flex-1 sm:py-2 py-3"
                onClick={onDownloadTemplate}
                disabled={isDownloading || isUploading}
                loading={isDownloading}
              >
                {downloadButtonText}
              </ActionButton>

              <ActionButton
                type="button"
                variant="outline"
                color="primary"
                icon={<Upload />}
                className="flex-1 sm:py-2 py-3"
                onClick={handleUploadClick}
                disabled={isDownloading || isUploading}
                loading={isUploading}
              >
                {uploadButtonText}
              </ActionButton>

              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleFileSelect}
                className="hidden"
                disabled={isDownloading || isUploading}
              />
            </div>
            {/* Indicador de archivo seleccionado */}
            {selectedFile && (
              <div className="flex items-center gap-3 p-4 bg-amber-50 border border-amber-200 rounded-md text-sm text-amber-800 mt-3">
                <Upload className="w-5 h-5 flex-shrink-0" />
                <span>
                  <strong>Archivo seleccionado:</strong> {selectedFile.name} (
                  {(selectedFile.size / 1024).toFixed(2)} KB)
                </span>
              </div>
            )}{' '}
          </div>
        )}

        {/* Categorías definidas en step 2 */}
        {showCategories && (
          <div className="flex flex-col gap-2 border rounded-md p-4 bg-muted/20">
            <Label>{ui.availableCategoriesTitle}</Label>
            <div className="flex flex-wrap gap-2">
              {categories.map((cat, i) => (
                <span
                  key={i}
                  className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-[var(--databi-primary)]/10 text-[var(--databi-primary)] border border-[var(--databi-primary)]/20"
                >
                  {cat}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Valores discretos definidos en step 2 */}
        {showDiscreteValues && (
          <div className="flex flex-col gap-2 border rounded-md p-4 bg-muted/20">
            <Label>{ui.availableDiscreteTitle}</Label>
            <div className="flex flex-wrap gap-2">
              {Array.from({ length: discreteCount! }, (_, i) => i + 1).map((v) => (
                <span
                  key={v}
                  className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-[var(--databi-primary)]/10 text-[var(--databi-primary)] border border-[var(--databi-primary)]/20"
                >
                  {v}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </StepWrapper>
  );
};

export default StepMethodOptions;
