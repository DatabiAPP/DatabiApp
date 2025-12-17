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

interface Props {
  isActive?: boolean;
  syncType: string;
  syncFrequency: string;
  onSyncTypeChange: (value: string) => void;
  onSyncFrequencyChange: (value: string) => void;
}

const StepSync = ({
  isActive = true,
  syncType,
  syncFrequency,
  onSyncTypeChange,
  onSyncFrequencyChange,
}: Props) => {
  return (
    <StepWrapper active={isActive}>
      <SubseccionTitleGroup
        title="Configuración de Sincronización"
        description="Defina cómo y cuándo se actualizarán los datos"
        ordinal={4}
      />

      <div className="space-y-2">
        <Label className="text-sm font-medium">Modo de Actualización</Label>
        <Select value={syncType} onValueChange={(v) => onSyncTypeChange(v)}>
          <SelectTrigger className="h-9 !w-full cursor-pointer">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="manual">Manual</SelectItem>
            <SelectItem value="automatic">Automática</SelectItem>
            <SelectItem value="inactive">Inactiva</SelectItem>
          </SelectContent>
        </Select>

        {syncType === 'automatic' && (
          <div className="grid grid-cols-1 gap-4">
            <div className="space-y-2">
              <Label className="text-sm font-medium">Periodicidad</Label>
              <Select value={syncFrequency} onValueChange={(v) => onSyncFrequencyChange(v)}>
                <SelectTrigger className="h-9 !w-full cursor-pointer">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="daily">Cada día</SelectItem>
                  <SelectItem value="weekly">Cada semana</SelectItem>
                  <SelectItem value="monthly">Cada mes</SelectItem>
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
