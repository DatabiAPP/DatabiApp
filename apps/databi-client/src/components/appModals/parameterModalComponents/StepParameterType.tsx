'use client';

import React from 'react';
import StepWrapper from '@/components/appModals/StepWrapper';
import { SubseccionTitleGroup } from '@/components/seccionTitleGroups';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { getLocaleTexts } from '@/i18n';
import { VirtualParameterTypeEnum } from '@ikxvxn/databi-sharedtypes';
import { SelectOptions } from '@/components/SelectOptions';
import { createEnumMap } from '@/lib/utils';
import CategoryOptionsEditor from './CategoryOptionsEditor';

interface Props {
  isActive?: boolean;
  parameterName: string;
  parameterType: VirtualParameterTypeEnum | undefined;
  discreteCount: number | undefined;
  categories: string[];
  onNameChange: (name: string) => void;
  onTypeChange: (type: VirtualParameterTypeEnum) => void;
  onDiscreteCountChange: (count: number | undefined) => void;
  onCategoriesChange: (categories: string[]) => void;
  readOnly?: boolean;
}

const StepParameterType = ({
  isActive = true,
  parameterName,
  parameterType,
  discreteCount,
  categories,
  onNameChange,
  onTypeChange,
  onDiscreteCountChange,
  onCategoriesChange,
  readOnly = false,
}: Props) => {
  const locale = getLocaleTexts();
  const modal = locale.pages.parameters.modal;
  const ui = modal.ui;

  const typeMap = React.useMemo(
    () => createEnumMap(VirtualParameterTypeEnum, modal.types),
    [modal.types]
  );

  return (
    <StepWrapper active={isActive}>
      <SubseccionTitleGroup title={ui.typeTitle} description={ui.typeDescription} ordinal={2} />

      <div className="flex flex-col gap-4">
        {/* Nombre del parámetro */}
        <div className="flex flex-col gap-1.5">
          <Label>{ui.parameterNameLabel}</Label>
          <Input
            placeholder={ui.parameterNamePlaceholder}
            value={parameterName}
            onChange={(e) => onNameChange(e.target.value)}
            disabled={!isActive || readOnly}
            readOnly={readOnly}
          />
        </div>

        {/* Tipo de parámetro */}
        <div className="flex flex-col gap-2">
          <Label>{ui.typeTitle}</Label>
          <SelectOptions
            options={typeMap}
            value={parameterType}
            onChange={(v) => {
              if (v !== undefined) onTypeChange(v as VirtualParameterTypeEnum);
            }}
            disabled={!isActive || readOnly}
            placeholder={ui.parameterTypePlaceholder}
            className="!w-full"
          />
        </div>

        {/* Numérico discreto: cantidad de niveles */}
        {parameterType === VirtualParameterTypeEnum.numeric_discrete && (
          <div className="flex flex-col gap-2">
            <Label>{ui.discreteCountLabel}</Label>
            <div className="flex gap-2">
              <Input
                type="number"
                min={2}
                max={100}
                placeholder={ui.discreteCountPlaceholder}
                value={discreteCount ?? ''}
                onChange={(e) => {
                  const val = e.target.value;
                  onDiscreteCountChange(val === '' ? undefined : Math.max(2, parseInt(val, 10)));
                }}
                disabled={!isActive || readOnly}
                className="flex-1"
              />
            </div>
          </div>
        )}

        {/* Categorías: editor de nombres */}
        {parameterType === VirtualParameterTypeEnum.category && (
          <CategoryOptionsEditor
            categories={categories}
            onChange={onCategoriesChange}
            disabled={!isActive || readOnly}
            ui={ui}
          />
        )}
      </div>
    </StepWrapper>
  );
};

export default StepParameterType;
