'use client';

import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { SeccionTitleGroup } from '@/components/seccionTitleGroups';
import StepDataAndTable from '@/components/appModals/parameterModalComponents/StepDataAndTable';
import StepParameterType from '@/components/appModals/parameterModalComponents/StepParameterType';
import StepMethodOptions from '@/components/appModals/parameterModalComponents/StepMethodOptions';
import StepSyncMethod from '@/components/appModals/parameterModalComponents/StepSyncMethod';
import ModalFooter from '@/components/appModals/ModalFooter';
import { getLocaleTexts } from '@/i18n';
import { useParameterFormState } from '@/hooks/useParameterFormState';
import { useParameterEditPrefill } from '@/hooks/useParameterEditPrefill';
import { useHasChanges } from '@/hooks/useHasChanges';
import { useParameterStepActivation } from '@/hooks/useParameterStepActivation';
import { useExcelUploadValidation } from '@/hooks/useExcelUploadValidation';
import { useAppDispatch, useAppSelector } from '@/hooks/useStore';
import { addParameter, updateParameter } from '@/store/parameterSlice';
import { invalidateCache } from '@/store/tableViewerSlice';
import { fetchDataSources } from '@/store/dataSourceSlice';
import { useDownloadFile } from '@/hooks/useDownloadFile';
import {
  createVirtualParam,
  updateVirtualParam,
  uploadVirtualParamExcel,
} from '@/api/virtualParamService';
import { API_BASE_URL, TABLE_PARAMETER_TEMPLATE_PATH } from '@/config/api';
import { buildQueryString } from '@/lib/utils';
import { buildDefaultValueValidator } from '@/app/validators/defaultValueValidation';
import { buildDuplicateNameValidator } from '@/app/validators/parameterValidation';
import { ParameterModalMode } from '@/types/parameterModal';
import type { ParameterModalProps } from '@/types/parameterModal';
import {
  VirtualParameterTypeEnum,
  VirtualPopulationMethodEnum,
  VirtualSyncMethodEnum,
} from '@ikxvxn/databi-sharedtypes';
import type {
  VirtualParam,
  VirtualParameterType,
  VirtualPopulationMethod,
  VirtualSyncMethod,
  VirtualParameterStatus,
  UpdateVirtualParameterPayload,
} from '@ikxvxn/databi-sharedtypes';
import { toEnumKey } from '@/lib/utils';
import { toast } from 'sonner';

function ParameterModal({
  mode: initialMode,
  parameterId: initialParameterId,
  parameterData,
  open,
  onOpenChange,
}: ParameterModalProps) {
  const locale = getLocaleTexts();
  const common = locale.common;
  const modal = locale.pages.parameters.modal;
  const dispatch = useAppDispatch();

  // Estado interno para permitir transición Create → Edit después de guardar
  const [mode, setMode] = useState<ParameterModalMode>(initialMode);
  const [parameterId, setParameterId] = useState<string | undefined>(initialParameterId);

  // Sincronizar con props cuando cambian externamente
  useEffect(() => {
    setMode(initialMode);
    setParameterId(initialParameterId);
    originalStateSetRef.current = false;
  }, [initialMode, initialParameterId]);

  const isOpenRef = useRef(open);
  useEffect(() => {
    isOpenRef.current = open;
  }, [open]);

  // Al abrir el modal, asegurar que la lista de fuentes externas esté cargada.
  // El modal es autosuficiente y no depende de que la página padre haga el fetch.
  useEffect(() => {
    if (open) {
      dispatch(fetchDataSources());
    }
  }, [open, dispatch]);

  const isEditMode = mode === ParameterModalMode.Edit;

  const [isUploading, setIsUploading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [defaultValue, setDefaultValue] = useState<unknown>(undefined);

  // Ref para rastrear si el estado original ya fue establecido en modo Edit
  const originalStateSetRef = useRef(false);

  // Leer datos en vivo desde Redux para status y errorMessage
  const liveParam = useAppSelector((state) =>
    parameterId ? state.parameter.items.find((p: VirtualParam) => p.id === parameterId) : undefined
  );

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

  // Pre-llenar campos al abrir en modo Edit (setters memoizados para estabilidad)
  const prefillSetters = useMemo(
    () => ({
      setDataSourceId,
      setTableName,
      setParameterName,
      setParameterType,
      setPopulationMethod,
      setSyncMethod,
      setDiscreteCount,
      setCategories,
      setDefaultValue,
    }),
    [
      setDataSourceId,
      setTableName,
      setParameterName,
      setParameterType,
      setPopulationMethod,
      setSyncMethod,
      setDiscreteCount,
      setCategories,
    ]
  );
  useParameterEditPrefill(mode, parameterData, open, prefillSetters);

  // Estado en vivo para status y errorMessage
  const effectiveStatus = (liveParam?.status ?? parameterData?.status) as
    | VirtualParameterStatus
    | undefined;

  // Activación y estado read-only de pasos
  const { isActive, readOnly } = useParameterStepActivation(
    dataSourceId,
    tableName,
    parameterType,
    parameterName,
    categories,
    discreteCount,
    populationMethod,
    isEditMode,
    effectiveStatus
  );

  const [, step1IsActive, step2IsActive, step3IsActive] = isActive;
  const [step1ReadOnly, step2ReadOnly, step3ReadOnly] = readOnly;

  // Estado editable para detectar cambios en modo Edit
  // Forma siempre consistente para que JSON.stringify sea comparable correctamente
  const editableState = useMemo(
    () => ({
      syncMethod,
      defaultValue,
      populationMethod,
      selectedFileName: selectedFile?.name ?? null,
    }),
    [syncMethod, defaultValue, populationMethod, selectedFile]
  );

  // Detectar cambios en modo Edit
  const { hasChanges, setOriginal: setOriginalState, resetOriginal } = useHasChanges(editableState);

  // Puede guardar cuando todos los campos están completos
  const canSave = useMemo(
    () => step2IsActive && syncMethod !== undefined && (!isEditMode || hasChanges),
    [step2IsActive, syncMethod, isEditMode, hasChanges]
  );

  // Cerrar y limpiar
  useEffect(() => {
    if (!open) return;

    if (mode === ParameterModalMode.Create) {
      resetFormState();
      setSelectedFile(null);
      setDefaultValue(undefined);
      setValidationErrors([]);
      resetOriginal();
      originalStateSetRef.current = false;
      setParameterId(undefined);
    }
  }, [open, mode]);

  const handleClose = useCallback(() => {
    resetFormState();
    setSelectedFile(null);
    setDefaultValue(undefined);
    setValidationErrors([]);
    resetOriginal();
    originalStateSetRef.current = false;
    setParameterId(undefined);

    onOpenChange(false);
  }, [onOpenChange, resetFormState, resetOriginal]);

  // Establecer estado original después del prefill en modo Edit (solo una vez)
  useEffect(() => {
    if (!isEditMode || !open || !parameterData) return;
    if (originalStateSetRef.current) return;

    // Dar tiempo para que los estados se actualicen
    const timeoutId = setTimeout(() => {
      setOriginalState(editableState);
      originalStateSetRef.current = true;
    }, 100);
    return () => clearTimeout(timeoutId);
  }, [isEditMode, open, parameterData, editableState, setOriginalState]);

  // Leer todos los parámetros del estado
  const allParameters = useAppSelector((state) => state.parameter.items);

  const handleSave = useCallback(async () => {
    if (
      !canSave ||
      parameterType === undefined ||
      populationMethod === undefined ||
      syncMethod === undefined
    )
      return;

    // Limpiar errores previos
    setValidationErrors([]);

    // Validar nombre duplicado
    const { validate: validateDuplicateName } = buildDuplicateNameValidator(locale);
    const duplicateCheck = validateDuplicateName({
      isEditMode,
      dataSourceId,
      tableName,
      parameterName,
      allParameters,
      currentParameterId: parameterId,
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
      if (isEditMode && parameterId) {
        // Actualizar parámetro existente
        // Opcionalmente subir archivo si está en paso 3 con excel
        const updatePayload: Partial<UpdateVirtualParameterPayload> = {
          syncMethod: syncMethodKey,
          ...(defaultValue !== undefined && { defaultValue }),
          ...(parameterType === VirtualParameterTypeEnum.category ? { categories } : {}),
          ...(!step2ReadOnly && populationMethod && { populationMethod: populationMethodKey }),
        };

        const updated = await updateVirtualParam(parameterId, updatePayload);
        dispatch(updateParameter(updated));

        // Si hay archivo y es excel, subirlo
        if (selectedFile && populationMethod === VirtualPopulationMethodEnum.excel && parameterId) {
          setIsUploading(true);
          try {
            const arrayBuffer = await selectedFile.arrayBuffer();
            const updatedParam = await uploadVirtualParamExcel(parameterId, arrayBuffer);
            dispatch(updateParameter(updatedParam));
            // Invalidar cache del visor para que se recarguen columnas y datos
            dispatch(invalidateCache({ dbId: dataSourceId, tableName }));
            toast.success(modal.success.uploadExcel);
          } catch (uploadError) {
            console.error('Error uploading Excel:', uploadError);
          } finally {
            setIsUploading(false);
          }
        } else {
          toast.success(modal.success.updated);
        }

        // Actualizar el estado original después de guardar exitosamente
        setOriginalState(editableState);
        return;
      }

      // 1. Crear el parámetro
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
      // Invalidar cache del visor: el nuevo parámetro agrega una columna al schema
      dispatch(invalidateCache({ dbId: dataSourceId, tableName }));

      // 2. Si hay archivo seleccionado, subirlo
      if (selectedFile && populationMethod === VirtualPopulationMethodEnum.excel && vp.id) {
        setIsUploading(true);
        try {
          const arrayBuffer = await selectedFile.arrayBuffer();
          const updatedParam = await uploadVirtualParamExcel(vp.id, arrayBuffer);
          dispatch(updateParameter(updatedParam));
          // Invalidar de nuevo para reflejar los datos poblados por el Excel
          dispatch(invalidateCache({ dbId: dataSourceId, tableName }));
          toast.success(modal.success.uploadExcel);
        } catch (uploadError) {
          console.error('Error uploading Excel:', uploadError);
        } finally {
          setIsUploading(false);
        }
      } else {
        toast.success(modal.success.created);
      }

      // Transicionar a modo Edit después de crear exitosamente
      if (vp.id) {
        setMode(ParameterModalMode.Edit);
        setParameterId(vp.id);
        // Establecer el estado original para el nuevo modo Edit
        setTimeout(() => setOriginalState(editableState), 100);
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : modal.errors.selectSource;
      setValidationErrors([message]);
    } finally {
      setIsSaving(false);
    }
  }, [
    canSave,
    isEditMode,
    parameterId,
    step2ReadOnly,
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
    editableState,
    setOriginalState,
    allParameters,
  ]);

  const parameterTemplateDownloadUrl = useMemo(() => {
    if (!dataSourceId || !tableName || !parameterName.trim() || parameterType === undefined) {
      return '';
    }

    const query = buildQueryString({
      parameterName: parameterName.trim(),
      parameterType: toEnumKey(VirtualParameterTypeEnum, parameterType)!,
      ...(parameterType === VirtualParameterTypeEnum.category && categories.length > 0
        ? { categories: categories.join(',') }
        : {}),
      ...(parameterType === VirtualParameterTypeEnum.numeric_discrete && discreteCount !== undefined
        ? { discreteCount: String(discreteCount) }
        : {}),
    });

    return `${API_BASE_URL}${TABLE_PARAMETER_TEMPLATE_PATH(dataSourceId, tableName)}${query ? `?${query}` : ''}`;
  }, [dataSourceId, tableName, parameterName, parameterType, categories, discreteCount]);

  const { download: downloadTemplate, isDownloading: isTemplateDownloading } = useDownloadFile(
    parameterTemplateDownloadUrl,
    `${parameterName.trim() || 'parameter'}_template.xlsx`,
    {
      defaultErrorMessage: modal.ui?.downloadTemplateError,
      title: modal.ui?.downloadExcelButton,
    }
  );

  const handleDownloadTemplate = useCallback(async () => {
    if (!isOpenRef.current || !parameterTemplateDownloadUrl) return;

    await downloadTemplate();
  }, [downloadTemplate, parameterTemplateDownloadUrl]);

  const { validateExcelFile } = useExcelUploadValidation();

  const handleUploadExcel = useCallback(
    async (file: File): Promise<void> => {
      // Validar archivo usando el hook
      if (!validateExcelFile(file)) {
        return;
      }

      // Guardar archivo localmente
      setSelectedFile(file);
    },
    [validateExcelFile]
  );

  const modalTitle = isEditMode ? modal.editTitle : modal.title;

  // Al cambiar tipo, resetear datos específicos del tipo anterior
  const handleTypeChange = useCallback(
    (type: VirtualParameterTypeEnum) => {
      if (type !== parameterType) {
        setDiscreteCount(undefined);
        setCategories([]);
      }
      setParameterType(type);
    },
    [parameterType, setDiscreteCount, setCategories, setParameterType]
  );

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && handleClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto overflow-x-hidden w-[95vw] sm:w-full general-modal-container">
        <div className="w-full overflow-x-hidden">
          <DialogHeader>
            <DialogTitle id="param-modal-title" className="sr-only">
              {modalTitle}
            </DialogTitle>
            <SeccionTitleGroup title={modalTitle} description={modal.description} />
          </DialogHeader>

          <div className="flex flex-col gap-4 mt-2">
            {/* Step 1: Fuente de datos y tabla */}
            <StepDataAndTable
              isActive={true}
              dataSourceId={dataSourceId}
              tableName={tableName}
              onDataSourceChange={setDataSourceId}
              onTableChange={setTableName}
              readOnly={isEditMode}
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
              readOnly={isEditMode}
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
              isDownloading={isTemplateDownloading}
              isUploading={isUploading}
              currentStatus={effectiveStatus}
              selectedFile={selectedFile}
              //Corregir luego esto con el enum que convertia desde el texo
              readOnly={
                isEditMode &&
                !(parameterData?.status === 'configuring' || parameterData?.status === 'error')
              }
            />

            {/* Step 4: Sincronización de filas nuevas */}
            <StepSyncMethod
              isActive={step3IsActive}
              syncMethod={syncMethod}
              onSyncMethodChange={setSyncMethod}
              parameterType={parameterType}
              categories={categories}
              discreteCount={discreteCount}
              readOnly={false}
              defaultValue={defaultValue}
              onDefaultValueChange={setDefaultValue}
            />

            {/* Error de procesamiento desde polling */}
            {effectiveStatus === 'error' && liveParam?.errorMessage && (
              <p className="hint-error-text">{liveParam.errorMessage}</p>
            )}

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

          <ModalFooter
            secondaryText={common.cancel}
            primaryText={isEditMode ? modal.buttons.update : modal.buttons.create}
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
