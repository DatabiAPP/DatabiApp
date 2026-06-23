'use client';

import React from 'react';
import { DialogFooter } from '@/components/ui/dialog';
import { ActionButton } from '@/components/ui/action-button';

interface Props {
  primaryText: string;
  secondaryText: string;
  onPrimary: () => void;
  onSecondary: () => void;
  primaryDisabled?: boolean;
  primaryLoading?: boolean;
  primaryColor?: 'primary' | 'danger';
  secondaryColor?: 'primary' | 'danger';
}

const ModalFooter = ({
  primaryText,
  secondaryText,
  onPrimary,
  onSecondary,
  primaryDisabled = false,
  primaryLoading = false,
  primaryColor = 'primary',
  secondaryColor = 'danger',
}: Props) => {
  return (
    <DialogFooter className="gap-2 pt-4">
      <ActionButton variant="outline" color={secondaryColor} onClick={onSecondary} type="button">
        {secondaryText}
      </ActionButton>
      <ActionButton
        variant="primary"
        color={primaryColor}
        onClick={onPrimary}
        disabled={primaryDisabled}
        loading={primaryLoading}
      >
        {primaryText}
      </ActionButton>
    </DialogFooter>
  );
};

export default ModalFooter;
