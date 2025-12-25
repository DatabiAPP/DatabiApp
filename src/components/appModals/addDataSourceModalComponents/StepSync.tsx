'use client';

import React from 'react';
import StepWrapper from '../StepWrapper';
import { SubseccionTitleGroup } from '@/components/seccionTitleGroups';
import { Label } from '@/components/ui/label';
import SelectOptions from '@/components/SelectOptions';
import { getLocaleTexts } from '@/i18n';
import { createEnumMap } from '@/lib/utils';
import { SyncModeEnum, AutomaticSyncModeEnum } from '@ikxvxn/databi-sharedtypes';

interface Props {
  isActive?: boolean;
  syncType: number | undefined;
  syncFrequency: number | undefined;
  onSyncTypeChange: (value: number | undefined) => void;
  onSyncFrequencyChange: (value: number | undefined) => void;
}

const StepSync = ({
  isActive = true,
  syncType,
  syncFrequency,
  onSyncTypeChange,
  onSyncFrequencyChange,
}: Props) => {
  const locale = getLocaleTexts();
  const modal = locale.pages.dataSources.modal || ({} as any);
  const ui = modal.ui || ({} as any);

  const syncModeMap = React.useMemo(
    () => createEnumMap(SyncModeEnum, modal.syncModes),
    [modal.syncModes]
  );

  const syncFrequencyMap = React.useMemo(
    () => createEnumMap(AutomaticSyncModeEnum, modal.syncFrequencies),
    [modal.syncFrequencies]
  );

  return (
    <StepWrapper active={isActive}>
      <SubseccionTitleGroup title={ui.syncTitle} description={ui.syncDescription} ordinal={4} />

      <div className="space-y-2">
        <Label className="title-tertiary">{ui.syncModeLabel}</Label>
        <SelectOptions
          options={syncModeMap}
          value={syncType}
          onChange={(v) => onSyncTypeChange(v)}
          disabled={false}
          placeholder={ui.selectModePlaceholder}
          className="!w-full cursor-pointer"
        />

        {syncType === SyncModeEnum.automatic && (
          <div className="grid grid-cols-1 gap-4">
            <div className="space-y-2">
              <Label className="title-tertiary">{ui.syncFrequencyLabel}</Label>
              <SelectOptions
                options={syncFrequencyMap}
                value={syncFrequency}
                onChange={(v) => onSyncFrequencyChange(v)}
                disabled={false}
                placeholder={ui.selectFrequencyPlaceholder}
                className="!w-full cursor-pointer"
              />
            </div>
          </div>
        )}
      </div>
    </StepWrapper>
  );
};

export default StepSync;
