'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import { Sliders } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { SeccionTitleGroup } from '@/components/seccionTitleGroups';
import StepDataAndTable from '@/components/appModals/parameterModalComponents/StepDataAndTable';
import StepParameterType from '@/components/appModals/parameterModalComponents/StepParameterType';
import StepMethodOptions from '@/components/appModals/parameterModalComponents/StepMethodOptions';
import StepSyncMethod from '@/components/appModals/parameterModalComponents/StepSyncMethod';
import ModalFooter from '@/components/appModals/ModalFooter';
import { getLocaleTexts } from '@/i18n';
import { useParameterFormState } from '@/hooks/useParameterFormState';
import { useParameterStepActivation } from '@/hooks/useParameterStepActivation';
import { useExcelUploadValidation } from '@/hooks/useExcelUploadValidation';
import { useAppDispatch, useAppSelector } from '@/hooks/useStore';
import { useCompanyPermissions } from '@/hooks/useCompanyPermissions';
import { addParameter, updateParameter } from '@/store/parameterSlice';
import { downloadTemplateFileForParamters } from '@/api/tableDataService';
import { createVirtualParam, uploadVirtualParamExcel } from '@/api/virtualParamService';
import { buildDefaultValueValidator } from '@/app/validators/defaultValueValidation';
import { buildDuplicateNameValidator } from '@/app/validators/parameterValidation';
import {
  VirtualParameterTypeEnum,
  VirtualPopulationMethodEnum,
  VirtualSyncMethodEnum,
} from '@ikxvxn/databi-sharedtypes';
import type {
  VirtualParameterType,
  VirtualPopulationMethod,
  VirtualSyncMethod,
} from '@ikxvxn/databi-sharedtypes';
import { toEnumKey } from '@/lib/utils';
import { getValidSyncMethods } from '@/lib/virtualParamEditorRules';
import { toast } from 'sonner';

interface ParameterModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function ParameterModal({ open, onOpenChange }: ParameterModalProps) {
  const locale = getLocaleTexts();
  const common = locale.common;
  const modal = locale.pages.parameters.modal;
  const dispatch = useAppDispatch();
  const { status: permissionsStatus, hasPermission } = useCompanyPermissions();
  const permissionsReady = permissionsStatus === 'ready';
  const canCreateParameter = permissionsReady && hasPermission('virtual_parameter', 'create');
  const canDownloadTemplate =
    permissionsReady &&
    hasPermission('data_viewer', 'download') &&
    hasPermission('data_viewer', 'read') &&
    hasPermission('virtual_parameter', 'read');
  const canUploadExcel =
    permissionsReady &&
    hasPermission('data_viewer', 'update') &&
    hasPermission('virtual_parameter', 'update');

  const [isDownloading, setIsDownloading] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [defaultValue, setDefaultValue] = useState<unknown>(undefined);
  const [createdParameterId, setCreatedParameterId] = useState<string>();

  const formState = useParameterFormState();
  const {
    dataSourceId,
    tableName,
    parameterName,
    parameterType,
    populationMethod,
    syncMethod,
    discreteCount,
    categories,
    setDataSourceId,
    setTableName,
    setParameterName,
    setParameterType,
    setPopulationMethod,
    setSyncMethod,
    setDiscreteCount,
    setCategories,
    resetFormState,
  } = formState;

  const { isActive } = useParameterStepActivation(
    dataSourceId,
    tableName,
    parameterType,
    parameterName,
    categories,
    discreteCount,
    populationMethod
  );

  const [, step1IsActive, step2IsActive, step3IsActive] = isActive;
  const isCreated = createdParameterId !== undefined;

  const canSave = useMemo(
    () =>
      isCreated
        ? canUploadExcel && populationMethod === VirtualPopulationMethodEnum.excel && selectedFile !== null
        : canCreateParameter && step3IsActive && syncMethod !== undefined,
    [canCreateParameter, canUploadExcel, isCreated, populationMethod, selectedFile, step3IsActive, syncMethod]
  );

  // Cerrar y limpiar
  useEffect(() => {
    if (!open) return;

    resetFormState();
    setSelectedFile(null);
    setDefaultValue(undefined);
    setValidationErrors([]);
    setCreatedParameterId(undefined);
  }, [open, resetFormState]);

  const handleClose = useCallback(() => {
    resetFormState();
    setSelectedFile(null);
    setDefaultValue(undefined);
    setValidationErrors([]);
    setCreatedParameterId(undefined);

    onOpenChange(false);
  }, [onOpenChange, resetFormState]);

  // Leer todos los parámetros del estado
  const allParameters = useAppSelector((state) => state.parameter.items);

  const handleSave = useCallback(async () => {
    if (!canSave) return;

    setValidationErrors([]);

    if (createdParameterId) {
      if (!selectedFile) return;

      setIsSaving(true);
      setIsUploading(true);
      try {
        const updatedParam = await uploadVirtualParamExcel(
          createdParameterId,
          await selectedFile.arrayBuffer()
        );
        dispatch(updateParameter(updatedParam));
        setSelectedFile(null);
        if (updatedParam.status === 'error') {
          toast.error(updatedParam.errorMessage ?? modal.errors.uploadExcel);
        } else {
          toast.success(modal.success.uploadExcel);
        }
      } catch (error) {
        toast.error(error instanceof Error ? error.message : modal.errors.uploadExcel);
      } finally {
        setIsUploading(false);
        setIsSaving(false);
      }
      return;
    }

    if (parameterType === undefined || populationMethod === undefined || syncMethod === undefined) {
      return;
    }

    const { validate: validateDuplicateName } = buildDuplicateNameValidator(locale);
    const duplicateCheck = validateDuplicateName({
      dataSourceId,
      tableName,
      parameterName,
      allParameters,
    });
    if (!duplicateCheck.success) {
      setValidationErrors([duplicateCheck.error ?? modal.errors.selectSource]);
      return;
    }

    // Validar defaultValue si syncMethod es default_value
    if (syncMethod === VirtualSyncMethodEnum.default_value) {
      const { validate } = buildDefaultValueValidator(locale, {
        parameterType,
        categories,
        discreteCount,
      });
      const result = validate(defaultValue);
      if (!result.success) {
        setValidationErrors([result.error ?? modal.errors.defaultValueRequired]);
        return;
      }
    }

    const parameterTypeKey = toEnumKey(
      VirtualParameterTypeEnum,
      parameterType
    )! as VirtualParameterType;
    const populationMethodKey = toEnumKey(
      VirtualPopulationMethodEnum,
      populationMethod
    )! as VirtualPopulationMethod;
    const syncMethodKey = toEnumKey(VirtualSyncMethodEnum, syncMethod)! as VirtualSyncMethod;

    setIsSaving(true);
    try {
      const vp = await createVirtualParam({
        externalDbId: dataSourceId,
        tableName,
        name: parameterName.trim(),
        parameterType: parameterTypeKey,
        populationMethod: populationMethodKey,
        syncMethod: syncMethodKey,
        discreteCount:
          parameterType === VirtualParameterTypeEnum.numeric_discrete ? discreteCount : undefined,
        categories: parameterType === VirtualParameterTypeEnum.category ? categories : undefined,
        ...(defaultValue !== undefined && { defaultValue }),
      });
      dispatch(addParameter(vp));
      setCreatedParameterId(vp.id);

      if (selectedFile && populationMethod === VirtualPopulationMethodEnum.excel && vp.id) {
        setIsUploading(true);
        try {
          const arrayBuffer = await selectedFile.arrayBuffer();
          const updatedParam = await uploadVirtualParamExcel(vp.id, arrayBuffer);
          dispatch(updateParameter(updatedParam));
          setSelectedFile(null);
          if (updatedParam.status === 'error') {
            toast.error(updatedParam.errorMessage ?? modal.errors.uploadExcel);
          } else {
            toast.success(modal.success.uploadExcel);
          }
        } catch (error) {
          toast.error(error instanceof Error ? error.message : modal.errors.uploadExcel);
        } finally {
          setIsUploading(false);
        }
      } else {
        toast.success(modal.success.created);
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : modal.errors.selectSource;
      setValidationErrors([message]);
    } finally {
      setIsSaving(false);
    }
  }, [
    canSave,
    createdParameterId,
    parameterName,
    dataSourceId,
    tableName,
    parameterType,
    populationMethod,
    syncMethod,
    discreteCount,
    categories,
    selectedFile,
    defaultValue,
    dispatch,
    modal,
    locale,
    allParameters,
  ]);

  const handleDownloadTemplate = useCallback(async () => {
    if (!canDownloadTemplate) return;
    const snapshot = {
      dataSourceId,
      tableName,
      parameterName: parameterName.trim(),
      parameterType,
      categories,
      discreteCount,
    };

    if (
      !snapshot.dataSourceId ||
      !snapshot.tableName ||
      !snapshot.parameterName ||
      snapshot.parameterType === undefined
    )
      return;

    setIsDownloading(true);

    try {
      await downloadTemplateFileForParamters({
        externalDbId: snapshot.dataSourceId,
        tableName: snapshot.tableName,
        parameterName: snapshot.parameterName,
        parameterType: toEnumKey(VirtualParameterTypeEnum, snapshot.parameterType)!,
        categories:
          snapshot.parameterType === VirtualParameterTypeEnum.category
            ? snapshot.categories
            : undefined,
        discreteCount:
          snapshot.parameterType === VirtualParameterTypeEnum.numeric_discrete
            ? snapshot.discreteCount
            : undefined,
      });
    } finally {
      setIsDownloading(false);
    }
  }, [canDownloadTemplate, dataSourceId, tableName, parameterName, parameterType, categories, discreteCount]);

  const { validateExcelFile } = useExcelUploadValidation();

  const handleUploadExcel = useCallback(
    async (file: File): Promise<void> => {
      if (!canUploadExcel) return;
      // Validar archivo usando el hook
      if (!validateExcelFile(file)) {
        return;
      }

      // Guardar archivo localmente
      setSelectedFile(file);
    },
    [canUploadExcel, validateExcelFile]
  );

  // Al cambiar tipo, resetear datos específicos del tipo anterior
  const handleTypeChange = useCallback(
    (type: VirtualParameterTypeEnum) => {
      if (type !== parameterType) {
        setDiscreteCount(undefined);
        setCategories([]);
      }
      if (!getValidSyncMethods(type).includes(syncMethod as VirtualSyncMethodEnum)) {
        setSyncMethod(getValidSyncMethods(type)[0]);
      }
      setParameterType(type);
    },
    [parameterType, setDiscreteCount, setCategories, setParameterType, setSyncMethod, syncMethod]
  );

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && handleClose()}>
      <DialogContent
        aria-describedby={undefined}
        className="general-modal-container flex min-h-[60vh] max-h-[90vh] w-[95vw] flex-col overflow-hidden sm:w-full sm:max-w-4xl"
      >
        <DialogHeader className="shrink-0">
          <DialogTitle className="sr-only">
            {modal.title}
          </DialogTitle>
          <SeccionTitleGroup title={modal.title} description={modal.description} Icon={Sliders} />
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain px-1 py-1">
          <div className="mt-2 flex flex-col gap-4">
            {/* Step 1: Fuente de datos y tabla */}
            <StepDataAndTable
              isActive={true}
              dataSourceId={dataSourceId}
              tableName={tableName}
              onDataSourceChange={setDataSourceId}
              onTableChange={setTableName}
              readOnly={isCreated}
            />

            {/* Step 2: Tipo y nombre de parámetro */}
            <StepParameterType
              isActive={step1IsActive}
              parameterName={parameterName}
              parameterType={parameterType}
              discreteCount={discreteCount}
              categories={categories}
              onNameChange={setParameterName}
              onTypeChange={handleTypeChange}
              readOnly={isCreated}
              onDiscreteCountChange={setDiscreteCount}
              onCategoriesChange={setCategories}
            />

            {/* Step 3: Método de populación */}
            <StepMethodOptions
              isActive={step2IsActive}
              parameterType={parameterType}
              populationMethod={populationMethod}
              categories={categories}
              discreteCount={discreteCount}
              onPopulationMethodChange={setPopulationMethod}
              onDownloadTemplate={handleDownloadTemplate}
              onUploadExcel={handleUploadExcel}
              isDownloading={isDownloading}
              isUploading={isUploading}
              canDownloadTemplate={canDownloadTemplate}
              canUploadExcel={canUploadExcel}
              readOnly={isCreated}
            />

            {/* Step 4: Sincronización de filas nuevas */}
            <StepSyncMethod
              isActive={step3IsActive}
              syncMethod={syncMethod}
              onSyncMethodChange={setSyncMethod}
              parameterType={parameterType}
              categories={categories}
              discreteCount={discreteCount}
              readOnly={isCreated}
              defaultValue={defaultValue}
              onDefaultValueChange={setDefaultValue}
            />

            {/* Errores de validación del formulario */}
            {validationErrors.length > 0 && (
              <div className="flex flex-col gap-1">
                {validationErrors.map((error, idx) => (
                  <p key={idx} className="hint-error-text">
                    {error}
                  </p>
                ))}
              </div>
            )}
          </div>
        </div>
        <div className="shrink-0">
          <ModalFooter
            secondaryText={common.cancel}
            primaryText={isCreated ? modal.ui.uploadExcelButton : modal.buttons.create}
            onSecondary={handleClose}
            onPrimary={handleSave}
            primaryDisabled={!canSave || isSaving}
            primaryLoading={isSaving}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default ParameterModal;
