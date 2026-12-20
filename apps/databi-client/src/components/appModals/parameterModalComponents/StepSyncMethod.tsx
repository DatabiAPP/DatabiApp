'use client';

import React, { useCallback } from 'react';
import StepWrapper from '@/components/appModals/StepWrapper';
import { SubseccionTitleGroup } from '@/components/seccionTitleGroups';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { getLocaleTexts } from '@/i18n';
import { VirtualSyncMethodEnum, VirtualParameterTypeEnum } from '@ikxvxn/databi-sharedtypes';
import { createEnumMap } from '@/lib/utils';
import { getValidSyncMethods } from '@/lib/virtualParamEditorRules';

interface Props {
  isActive?: boolean;
  syncMethod: VirtualSyncMethodEnum | undefined;
  onSyncMethodChange: (method: VirtualSyncMethodEnum) => void;
  parameterType?: VirtualParameterTypeEnum;
  categories?: string[];
  discreteCount?: number;
  defaultValue?: unknown;
  onDefaultValueChange: (value: unknown) => void;
  readOnly?: boolean;
}

const StepSyncMethod = ({
  isActive = true,
  syncMethod,
  onSyncMethodChange,
  parameterType,
  categories = [],
  discreteCount,
  defaultValue,
  onDefaultValueChange,
  readOnly = false,
}: Props) => {
  const locale = getLocaleTexts();
  const modal = locale.pages.parameters.modal;
  const ui = modal.ui;

  const syncMethodMap = React.useMemo(() => {
    const allMethods = createEnumMap(VirtualSyncMethodEnum, modal.syncMethods);
    return new Map(
      getValidSyncMethods(parameterType).map((method) => [method, allMethods.get(method)!])
    );
  }, [modal.syncMethods, parameterType]);

  const shouldShowDefaultValueInput = syncMethod === VirtualSyncMethodEnum.default_value;

  const handleDefaultValueChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      const value = e.target.value;

      // Convertir según el tipo
      if (parameterType === VirtualParameterTypeEnum.numeric_continuous) {
        onDefaultValueChange(value === '' ? undefined : parseFloat(value));
      } else if (parameterType === VirtualParameterTypeEnum.numeric_discrete) {
        onDefaultValueChange(value === '' ? undefined : parseInt(value, 10));
      } else if (parameterType === VirtualParameterTypeEnum.text) {
        onDefaultValueChange(value === '' ? undefined : value);
      } else {
        onDefaultValueChange(value === '' ? undefined : value);
      }
    },
    [parameterType, onDefaultValueChange]
  );

  const handleCategoryChange = useCallback(
    (value: string) => {
      onDefaultValueChange(value === '' ? undefined : value);
    },
    [onDefaultValueChange]
  );

  const getDefaultValueInput = () => {
    if (!shouldShowDefaultValueInput || parameterType === undefined) return null;

    switch (parameterType) {
      case VirtualParameterTypeEnum.numeric_continuous:
        return (
          <Input
            type="number"
            step="any"
            placeholder={ui.defaultValuePlaceholderNumContinuous}
            value={(defaultValue as string | number | undefined) ?? ''}
            onChange={handleDefaultValueChange}
            disabled={!isActive || readOnly}
          />
        );

      case VirtualParameterTypeEnum.numeric_discrete:
        return (
          <Input
            type="number"
            min="0"
            max={discreteCount}
            placeholder={ui.defaultValuePlaceholderNumDiscrete.replace(
              '{{max}}',
              String(discreteCount)
            )}
            value={(defaultValue as string | number | undefined) ?? ''}
            onChange={handleDefaultValueChange}
            disabled={!isActive || readOnly}
          />
        );

      case VirtualParameterTypeEnum.category:
        return (
          <Select
            value={(defaultValue as string | undefined) ?? ''}
            onValueChange={handleCategoryChange}
            disabled={!isActive || readOnly}
          >
            <SelectTrigger className="w-full">
              <SelectValue placeholder={ui.defaultValuePlaceholderCategory} />
            </SelectTrigger>
            <SelectContent>
              {categories.map((cat) => (
                <SelectItem key={cat} value={cat}>
                  {cat}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        );

      case VirtualParameterTypeEnum.text:
        return (
          <Input
            type="text"
            placeholder={ui.defaultValuePlaceholderText}
            value={(defaultValue as string | undefined) ?? ''}
            onChange={handleDefaultValueChange}
            disabled={!isActive || readOnly}
          />
        );

      case VirtualParameterTypeEnum.geolocation:
        return (
          <div className="text-xs text-muted-foreground">{ui.defaultValueGeolocationNoSupport}</div>
        );

      default:
        return null;
    }
  };

  return (
    <StepWrapper active={isActive}>
      <SubseccionTitleGroup
        title={ui.syncStepTitle}
        description={ui.syncStepDescription}
        ordinal={4}
      />

      <div className="flex flex-col gap-1.5">
        <Label>{ui.syncMethodLabel}</Label>
        <Select
          value={syncMethod !== undefined ? String(syncMethod) : ''}
          onValueChange={(value) => {
            const nextMethod = Number(value) as VirtualSyncMethodEnum;
            if (getValidSyncMethods(parameterType).includes(nextMethod)) {
              onSyncMethodChange(nextMethod);
            }
          }}
          disabled={!isActive || readOnly}
        >
          <SelectTrigger className="w-full">
            <SelectValue placeholder={ui.syncMethodPlaceholder} />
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

      {shouldShowDefaultValueInput && (
        <div className="flex flex-col gap-1.5 mt-4">
          <Label>{ui.defaultValueLabel}</Label>
          {getDefaultValueInput()}
        </div>
      )}
    </StepWrapper>
  );
};

export default StepSyncMethod;
