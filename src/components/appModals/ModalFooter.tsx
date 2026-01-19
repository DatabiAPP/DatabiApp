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
}

const ModalFooter = ({
  primaryText,
  secondaryText,
  onPrimary,
  onSecondary,
  primaryDisabled = false,
  primaryLoading = false,
}: Props) => {
  return (
    <DialogFooter className="gap-2 pt-4">
      <ActionButton variant="outline" color="danger" onClick={onSecondary} type="button">
        {secondaryText}
      </ActionButton>
      <ActionButton variant="primary" onClick={onPrimary} disabled={primaryDisabled} loading={primaryLoading}>
        {primaryText}
      </ActionButton>
    </DialogFooter>
  );
};

export default ModalFooter;
