'use client';

import React from 'react';
import StepWrapper from '../StepWrapper';
import { SubseccionTitleGroup } from '@/components/seccionTitleGroups';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { getLocaleTexts } from '@/i18n';
import { SyncModeEnum, AutomaticSyncModeEnum } from '@ikxvxn/databi-sharedtypes';

interface Props {
  isActive?: boolean;
  syncType: number;
  syncFrequency: number;
  onSyncTypeChange: (value: number) => void;
  onSyncFrequencyChange: (value: number) => void;
}

const StepSync = ({
  isActive = true,
  syncType,
  syncFrequency,
  onSyncTypeChange,
  onSyncFrequencyChange,
}: Props) => {
  const locale = getLocaleTexts();
  const labels = locale.pages.dataSources.modal || { syncModes: {}, syncFrequencies: {} };

  return (
    <StepWrapper active={isActive}>
      <SubseccionTitleGroup
        title="Configuración de Sincronización"
        description="Defina cómo y cuándo se actualizarán los datos"
        ordinal={4}
      />

      <div className="space-y-2">
        <Label className="title-tertiary">Modo de Actualización</Label>
        <Select value={String(syncType)} onValueChange={(v) => onSyncTypeChange(Number(v))}>
          <SelectTrigger className="h-9 !w-full cursor-pointer">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={String(SyncModeEnum.manual)}>
              {labels.syncModes?.manual ?? 'Manual'}
            </SelectItem>
            <SelectItem value={String(SyncModeEnum.automatic)}>
              {labels.syncModes?.automatic ?? 'Automático'}
            </SelectItem>
            <SelectItem value={String(SyncModeEnum.inactive)}>
              {labels.syncModes?.inactive ?? 'Inactivo'}
            </SelectItem>
          </SelectContent>
        </Select>

        {syncType === SyncModeEnum.automatic && (
          <div className="grid grid-cols-1 gap-4">
            <div className="space-y-2">
              <Label className="title-tertiary">Periodicidad</Label>
              <Select
                value={String(syncFrequency)}
                onValueChange={(v) => onSyncFrequencyChange(Number(v))}
              >
                <SelectTrigger className="h-9 !w-full cursor-pointer">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={String(AutomaticSyncModeEnum.daily)}>
                    {labels.syncFrequencies?.daily ?? 'Cada día'}
                  </SelectItem>
                  <SelectItem value={String(AutomaticSyncModeEnum.weekly)}>
                    {labels.syncFrequencies?.weekly ?? 'Cada semana'}
                  </SelectItem>
                  <SelectItem value={String(AutomaticSyncModeEnum.monthly)}>
                    {labels.syncFrequencies?.monthly ?? 'Cada mes'}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        )}
      </div>
    </StepWrapper>
  );
};

export default StepSync;
