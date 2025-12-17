'use client';

import React from 'react';
import { DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

interface Props {
  primaryText: string;
  secondaryText: string;
  onPrimary: () => void;
  onSecondary: () => void;
  primaryDisabled?: boolean;
}

const ModalFooter = ({
  primaryText,
  secondaryText,
  onPrimary,
  onSecondary,
  primaryDisabled = false,
}: Props) => {
  return (
    <DialogFooter className="gap-2 pt-4">
      <Button
        variant="outline"
        onClick={onSecondary}
        type="button"
        className={`whitespace-nowrap cursor-pointer bg-white gap-2 text-[var(--color-error)] hover:bg-[var(--color-error)]/5 hover:border-[var(--color-error)]/50`}
      >
        <span className="text-[var(--color-error)]">{secondaryText}</span>
      </Button>
      <Button onClick={onPrimary} className="btn-primary" disabled={primaryDisabled}>
        {primaryText}
      </Button>
    </DialogFooter>
  );
};

export default ModalFooter;
