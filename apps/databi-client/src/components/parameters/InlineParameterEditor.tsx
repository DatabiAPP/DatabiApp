'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Download, FileSpreadsheet, Pencil, RefreshCw, Tags, Upload, X } from 'lucide-react';
import type { VirtualParam, VirtualSyncMethod } from '@ikxvxn/databi-sharedtypes';
import {
  VirtualParameterTypeEnum,
  VirtualPopulationMethodEnum,
  VirtualSyncMethodEnum,
} from '@ikxvxn/databi-sharedtypes';
import { getLocaleTexts } from '@/i18n';
import {
  renameVirtualParameterCategory,
  updateVirtualParam,
  uploadVirtualParamExcel,
} from '@/api/virtualParamService';
import { downloadTemplateFileForParamters } from '@/api/tableDataService';
import { updateParameter } from '@/store/parameterSlice';
import { invalidateTableData, replaceCachedParameterValue } from '@/store/tableViewerSlice';
import { useAppDispatch } from '@/hooks/useStore';
import { useCompanyPermissions } from '@/hooks/useCompanyPermissions';
import { useExcelUploadValidation } from '@/hooks/useExcelUploadValidation';
import { buildDefaultValueValidator } from '@/app/validators/defaultValueValidation';
import { createEnumMap, toEnumKey, toEnumValue } from '@/lib/utils';
import {
  getValidSyncMethods,
  normalizeDefaultValue,
  supportsDefaultValue,
} from '@/lib/virtualParamEditorRules';
import { ActionButton } from '@/components/ui/action-button';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import CategoryOptionsEditor from '@/components/appModals/parameterModalComponents/CategoryOptionsEditor';
import ConfirmModal, { ConfirmModalIntent } from '@/components/appModals/ConfirmModal';
import { toast } from 'sonner';

interface InlineParameterEditorProps {
  parameter: VirtualParam & { revision?: number };
}

interface DefaultValueActionProps {
  isEditing: boolean;
  onEdit: () => void;
  onSave: () => void;
  onCancel: () => void;
  disabled: boolean;
  editLabel: string;
  saveLabel: string;
  cancelLabel: string;
}

interface PendingCategoryRename {
  oldValue: string;
  newValue: string;
  nextCategories: string[];
}

function DefaultValueAction({
  isEditing,
  onEdit,
  onSave,
  onCancel,
  disabled,
  editLabel,
  saveLabel,
  cancelLabel,
}: DefaultValueActionProps) {
  const primaryLabel = isEditing ? saveLabel : editLabel;
  return (
    <div className="flex shrink-0 items-center gap-1">
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 w-7 p-0 font-light text-muted-foreground"
            onClick={isEditing ? onSave : onEdit}
            disabled={disabled}
            aria-label={primaryLabel}
          >
            {isEditing ? <Check className="size-4" /> : <Pencil className="size-4" />}
          </Button>
        </TooltipTrigger>
        <TooltipContent>{primaryLabel}</TooltipContent>
      </Tooltip>
      {isEditing && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 w-7 p-0 font-light text-muted-foreground"
              onClick={onCancel}
              disabled={disabled}
              aria-label={cancelLabel}
            >
              <X className="size-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{cancelLabel}</TooltipContent>
        </Tooltip>
      )}
    </div>
  );
}

export function InlineParameterEditor({ parameter }: InlineParameterEditorProps) {
  const locale = getLocaleTexts();
  const modal = locale.pages.parameters.modal;
  const ui = modal.ui;
  const dispatch = useAppDispatch();
  const { status: permissionsStatus, hasPermission } = useCompanyPermissions();
  const permissionsReady = permissionsStatus === 'ready';
  const canUpdateParameter = permissionsReady && hasPermission('virtual_parameter', 'update');
  const canDownloadTemplate =
    permissionsReady &&
    hasPermission('data_viewer', 'download') &&
    hasPermission('data_viewer', 'read') &&
    hasPermission('virtual_parameter', 'read');
  const canUploadExcel =
    permissionsReady &&
    hasPermission('data_viewer', 'update') &&
    hasPermission('virtual_parameter', 'update');
  const { validateExcelFile } = useExcelUploadValidation();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const parameterRevisionRef = useRef(parameter.revision ?? 0);
  const [defaultValue, setDefaultValue] = useState<unknown>(parameter.defaultValue);
  const [, setSelectedFile] = useState<File | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [savingField, setSavingField] = useState<string | null>(null);
  const [isEditingDefault, setIsEditingDefault] = useState(false);
  const [draftDefaultValue, setDraftDefaultValue] = useState<unknown>(parameter.defaultValue);
  const [pendingCategoryRename, setPendingCategoryRename] =
    useState<PendingCategoryRename | null>(null);
  const parameterType = toEnumValue(
    VirtualParameterTypeEnum,
    parameter.parameterType,
    VirtualParameterTypeEnum.text
  ) as VirtualParameterTypeEnum;
  const populationMethod = toEnumValue(
    VirtualPopulationMethodEnum,
    parameter.populationMethod,
    VirtualPopulationMethodEnum.manual
  ) as VirtualPopulationMethodEnum;
  const [syncMethod, setSyncMethod] = useState<VirtualSyncMethodEnum>(() =>
    toEnumValue(VirtualSyncMethodEnum, parameter.syncMethod, VirtualSyncMethodEnum.empty)
  );
  const [categories, setCategories] = useState<string[]>(parameter.categories ?? []);
  const discreteCount = parameter.discreteCount;

  useEffect(() => {
    parameterRevisionRef.current = parameter.revision ?? 0;
    setDefaultValue(parameter.defaultValue);
    setDraftDefaultValue(parameter.defaultValue);
    setIsEditingDefault(false);
    setSelectedFile(null);
    setSyncMethod(
      toEnumValue(VirtualSyncMethodEnum, parameter.syncMethod, VirtualSyncMethodEnum.empty)
    );
    setCategories(parameter.categories ?? []);
  }, [
    parameter.categories,
    parameter.defaultValue,
    parameter.id,
    parameter.revision,
    parameter.syncMethod,
  ]);

  const saveUpdates = useCallback(
    async (updates: Parameters<typeof updateVirtualParam>[1], field: string) => {
      if (!canUpdateParameter) return undefined;
      setSavingField(field);
      try {
        const updated = await updateVirtualParam(parameter.id, updates);
        if ('revision' in updated && typeof updated.revision === 'number') {
          parameterRevisionRef.current = updated.revision;
        }
        dispatch(updateParameter(updated));
        return updated;
      } catch (error) {
        toast.error(error instanceof Error ? error.message : modal.errors.selectSource);
        return undefined;
      } finally {
        setSavingField(null);
      }
    },
    [canUpdateParameter, dispatch, modal.errors.selectSource, parameter.id]
  );

  const validSyncMethods = useMemo(() => getValidSyncMethods(parameterType), [parameterType]);
  const effectiveSyncMethod = validSyncMethods.includes(syncMethod)
    ? syncMethod
    : VirtualSyncMethodEnum.empty;

  const handleSyncChange = async (value: string) => {
    const nextSyncMethod = Number(value) as VirtualSyncMethodEnum;
    if (!validSyncMethods.includes(nextSyncMethod)) return;
    const previousSyncMethod = syncMethod;
    setSyncMethod(nextSyncMethod);
    const updated = await saveUpdates(
      { syncMethod: toEnumKey(VirtualSyncMethodEnum, nextSyncMethod)! as VirtualSyncMethod },
      'sync'
    );
    if (!updated) setSyncMethod(previousSyncMethod);
  };

  const defaultValueValidator = useMemo(
    () =>
      buildDefaultValueValidator(locale, {
        parameterType,
        categories,
        discreteCount,
      }),
    [categories, discreteCount, locale, parameterType]
  );

  const handleDefaultValueSave = async () => {
    const normalizedValue = normalizeDefaultValue(parameterType, draftDefaultValue);
    const validation = defaultValueValidator.validate(normalizedValue);
    if (!validation.success) {
      toast.error(validation.error);
      return;
    }

    const value = normalizedValue === '' ? null : normalizedValue;
    const previousValue = defaultValue;
    setDefaultValue(value);
    setDraftDefaultValue(value);
    const updated = await saveUpdates({ defaultValue: value }, 'default');
    if (!updated) {
      setDefaultValue(previousValue);
      setDraftDefaultValue(previousValue);
      return;
    }
    setDefaultValue(updated.defaultValue);
    setDraftDefaultValue(updated.defaultValue);
    setIsEditingDefault(false);
  };

  const handleCategoryDefaultChange = async (value: string) => {
    const validation = defaultValueValidator.validate(value);
    if (!validation.success) {
      toast.error(validation.error);
      return;
    }
    const previousValue = defaultValue;
    setDefaultValue(value);
    setDraftDefaultValue(value);
    const updated = await saveUpdates({ defaultValue: value }, 'default');
    if (!updated) {
      setDefaultValue(previousValue);
      setDraftDefaultValue(previousValue);
    }
  };

  const handleCategoriesChange = async (nextCategories: string[]) => {
    const previousCategories = categories;
    const previousDefaultValue = defaultValue;
    const removedCategory = categories.find((category) => !nextCategories.includes(category));
    const addedCategory = nextCategories.find((category) => !categories.includes(category));
    if (removedCategory && addedCategory && categories.length === nextCategories.length) {
      setPendingCategoryRename({
        oldValue: removedCategory,
        newValue: addedCategory,
        nextCategories,
      });
      return;
    }
    const shouldClearDefault =
      parameterType === VirtualParameterTypeEnum.category &&
      effectiveSyncMethod === VirtualSyncMethodEnum.default_value &&
      typeof defaultValue === 'string' &&
      !nextCategories.includes(defaultValue);
    setCategories(nextCategories);
    if (shouldClearDefault) {
      setDefaultValue(null);
      setDraftDefaultValue(null);
    }
    const updated = await saveUpdates(
      {
        categories: nextCategories,
        ...(shouldClearDefault ? { defaultValue: null } : {}),
      },
      'categories'
    );
    if (!updated) {
      setCategories(previousCategories);
      setDefaultValue(previousDefaultValue);
      setDraftDefaultValue(previousDefaultValue);
    }
  };

  const handleCategoryRenameConfirm = async () => {
    if (!pendingCategoryRename || !canUpdateParameter) return;
    setSavingField('categories');
    try {
      const result = await renameVirtualParameterCategory(parameter.id, {
        oldValue: pendingCategoryRename.oldValue,
        newValue: pendingCategoryRename.newValue,
        expectedRevision: parameterRevisionRef.current,
      });
      const nextDefaultValue =
        typeof defaultValue === 'string' &&
        defaultValue.trim() === pendingCategoryRename.oldValue
          ? pendingCategoryRename.newValue
          : defaultValue;
      parameterRevisionRef.current = result.revision;
      setCategories(pendingCategoryRename.nextCategories);
      setDefaultValue(nextDefaultValue);
      setDraftDefaultValue(nextDefaultValue);
      const updatedParameter = {
        ...parameter,
        revision: result.revision,
        categories: pendingCategoryRename.nextCategories,
        defaultValue: nextDefaultValue,
      };
      dispatch(updateParameter(updatedParameter));
      dispatch(
        replaceCachedParameterValue({
          dbId: parameter.externalDbId,
          tableName: parameter.tableName,
          parameterName: parameter.name,
          oldValue: pendingCategoryRename.oldValue,
          newValue: pendingCategoryRename.newValue,
        })
      );
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : modal.errors.selectSource);
      return false;
    } finally {
      setSavingField(null);
    }
  };

  const handleDownloadTemplate = async () => {
    if (!canDownloadTemplate) return;
    setIsDownloading(true);
    try {
      await downloadTemplateFileForParamters({
        externalDbId: parameter.externalDbId,
        tableName: parameter.tableName,
        parameterName: parameter.name.trim(),
        parameterType: toEnumKey(VirtualParameterTypeEnum, parameterType)!,
        categories: parameterType === VirtualParameterTypeEnum.category ? categories : undefined,
        discreteCount:
          parameterType === VirtualParameterTypeEnum.numeric_discrete ? discreteCount : undefined,
      });
    } finally {
      setIsDownloading(false);
    }
  };

  const handleFileSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!canUploadExcel) return;
    const file = event.target.files?.[0];
    if (!file || !validateExcelFile(file)) return;
    setSelectedFile(file);
    setIsUploading(true);
    try {
      const updated = await uploadVirtualParamExcel(parameter.id, await file.arrayBuffer());
      dispatch(updateParameter(updated));
      if (updated.status === 'error') {
        toast.error(updated.errorMessage ?? modal.errors.uploadExcel);
        return;
      }
      dispatch(invalidateTableData({ dbId: parameter.externalDbId, tableName: parameter.tableName }));
      setSelectedFile(null);
      toast.success(modal.success.uploadExcel);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : modal.errors.selectSource);
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const syncMethodMap = useMemo(() => {
    const allMethods = createEnumMap(VirtualSyncMethodEnum, modal.syncMethods);
    return new Map(validSyncMethods.map((method) => [method, allMethods.get(method)!]));
  }, [modal.syncMethods, validSyncMethods]);
  const populationKey =
    typeof parameter.populationMethod === 'number'
      ? toEnumKey(VirtualPopulationMethodEnum, parameter.populationMethod)
      : parameter.populationMethod;
  const populationLabel =
    (modal.populationMethods as Record<string, string>)[populationKey ?? ''] ?? populationKey;

  return (
    <div
      className="flex flex-col gap-5"
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      {parameterType === VirtualParameterTypeEnum.category && (
        <section className="flex flex-col gap-3">
          <h4 className="flex items-center gap-2 text-sm font-normal">
            <Tags className="size-4" aria-hidden="true" />
            <span>{ui.categoriesLabel}</span>
          </h4>
          <CategoryOptionsEditor
            categories={categories}
            onChange={(next) => void handleCategoriesChange(next)}
            disabled={!canUpdateParameter || savingField !== null}
            ui={ui}
            showLabel={false}
          />
        </section>
      )}

      <section className="flex flex-col gap-3">
        <h4 className="flex items-center gap-2 text-sm font-medium">
          <FileSpreadsheet className="size-4" aria-hidden="true" />
          <span>
            {ui.populationMethodLabel}: {populationLabel}
          </span>
        </h4>
        {populationMethod === VirtualPopulationMethodEnum.excel && (
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap justify-start gap-2">
              <ActionButton
                type="button"
                variant="outline"
                icon={<Download />}
                className="font-light"
                onClick={() => void handleDownloadTemplate()}
                disabled={!canDownloadTemplate || isDownloading || isUploading}
                loading={isDownloading}
              >
                {ui.downloadExcelButton}
              </ActionButton>
              <ActionButton
                type="button"
                variant="outline"
                icon={<Upload />}
                className="font-light"
                onClick={() => fileInputRef.current?.click()}
                disabled={!canUploadExcel || isDownloading || isUploading}
                loading={isUploading}
              >
                {ui.uploadExcelButton}
              </ActionButton>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={(event) => void handleFileSelect(event)}
                className="hidden"
                disabled={!canUploadExcel || isDownloading || isUploading}
              />
            </div>
          </div>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h4 className="flex items-center gap-2 text-sm font-medium">
          <RefreshCw className="size-4" aria-hidden="true" />
          {ui.syncStepTitle}
        </h4>
        <div className="flex flex-col gap-1.5">
          <Select
            value={String(effectiveSyncMethod)}
            onValueChange={handleSyncChange}
            disabled={!canUpdateParameter || savingField !== null}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Array.from(syncMethodMap.entries()).map(([key, label]) => (
                <SelectItem key={key} value={String(key)}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div
          className="expandable-list-content"
          data-state={parameter.status === 'error' && parameter.errorMessage ? 'open' : 'closed'}
        >
          <div className="min-h-0 overflow-hidden">
            {parameter.status === 'error' && parameter.errorMessage && (
              <p className="hint-error-text">{parameter.errorMessage}</p>
            )}
          </div>
        </div>
        {supportsDefaultValue(parameterType) && (
          <div
            className="expandable-list-content"
            data-state={effectiveSyncMethod === VirtualSyncMethodEnum.default_value ? 'open' : 'closed'}
          >
            <div className="min-h-0 overflow-hidden">
            <div className="flex flex-col gap-1.5 px-1 pb-4 pt-1">
              <Label className="text-sm font-normal text-muted-foreground">{ui.valueLabel}</Label>
              {parameterType === VirtualParameterTypeEnum.category ? (
                <div className="common-tag flex items-center gap-2 px-3" data-edit-row>
                  <Select
                    value={String((isEditingDefault ? draftDefaultValue : defaultValue) ?? '')}
                    onValueChange={handleCategoryDefaultChange}
                    disabled={!canUpdateParameter || savingField !== null}
                  >
                    <SelectTrigger className="h-8 min-w-0 flex-1 border-0 bg-transparent px-0 shadow-none focus:ring-0">
                      <SelectValue placeholder={ui.defaultValuePlaceholderCategory} />
                    </SelectTrigger>
                    <SelectContent>
                      {categories.map((category) => (
                        <SelectItem key={category} value={category}>
                          {category}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : (
                <div className="common-tag flex items-center gap-2 px-3" data-edit-row>
                  <Input
                    type={
                      parameterType === VirtualParameterTypeEnum.numeric_continuous ||
                      parameterType === VirtualParameterTypeEnum.numeric_discrete
                        ? 'number'
                        : 'text'
                    }
                    value={String((isEditingDefault ? draftDefaultValue : defaultValue) ?? '')}
                    onChange={(event) => setDraftDefaultValue(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' && isEditingDefault) {
                        event.preventDefault();
                        void handleDefaultValueSave();
                      }
                    }}
                    onBlur={(event) => {
                      const row = event.currentTarget.closest('[data-edit-row]');
                      if (!row?.contains(event.relatedTarget as Node | null)) {
                        setDraftDefaultValue(defaultValue);
                        setIsEditingDefault(false);
                      }
                    }}
                    aria-label={ui.valueLabel}
                    className="h-8 min-w-0 flex-1 border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
                    disabled={!canUpdateParameter || !isEditingDefault || savingField !== null}
                  />
                  <DefaultValueAction
                    isEditing={isEditingDefault}
                    onEdit={() => {
                      if (!canUpdateParameter) return;
                      setDraftDefaultValue(defaultValue);
                      setIsEditingDefault(true);
                    }}
                    onSave={handleDefaultValueSave}
                    onCancel={() => {
                      setDraftDefaultValue(defaultValue);
                      setIsEditingDefault(false);
                    }}
                    disabled={!canUpdateParameter || savingField !== null}
                    editLabel={ui.editDefaultValue}
                    saveLabel={ui.saveDefaultValue}
                    cancelLabel={ui.cancelDefaultValueEdit}
                  />
                </div>
              )}
            </div>
            </div>
          </div>
        )}
      </section>
      <ConfirmModal
        open={pendingCategoryRename !== null}
        onOpenChange={(open) => {
          if (!open && savingField === null) setPendingCategoryRename(null);
        }}
        intent={ConfirmModalIntent.Action}
        title={ui.editCategoryElement}
        description={ui.categoryRenameWarning}
        confirmText={ui.saveCategoryElement}
        onConfirm={handleCategoryRenameConfirm}
      />
    </div>
  );
}
