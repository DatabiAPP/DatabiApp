'use client';

import React, { useCallback, useState } from 'react';
import { CircleAlert } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import ModalFooter from '@/components/appModals/ModalFooter';
import { getLocaleTexts } from '@/i18n';

const locale = getLocaleTexts();

export enum ConfirmModalIntent {
  Confirm = 'confirm',
  Delete = 'delete',
  Action = 'action',
}

interface ConfirmModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  intent?: ConfirmModalIntent;
  children?: React.ReactNode;
  title?: string;
  description?: string;
  confirmText?: string;
  confirmDisabled?: boolean;
  cancelText?: string;
  onConfirm: () => Promise<void | boolean> | void | boolean;
}

export default function ConfirmModal({
  open,
  onOpenChange,
  intent = ConfirmModalIntent.Confirm,
  title = intent === ConfirmModalIntent.Delete
    ? locale.common.confirmModal.deleteTitle
    : intent === ConfirmModalIntent.Action
      ? locale.common.confirmModal.actionTitle
      : locale.common.confirmModal.title,
  description = intent === ConfirmModalIntent.Delete
    ? locale.common.confirmModal.deleteDescription
    : locale.common.confirmModal.description,
  confirmText = intent === ConfirmModalIntent.Delete
    ? locale.common.confirmModal.deleteConfirm
    : locale.common.confirmModal.confirm,
  confirmDisabled = false,
  cancelText = locale.common.confirmModal.cancel,
  onConfirm,
  children,
}: ConfirmModalProps) {
  const [loading, setLoading] = useState(false);

  const handleConfirm = useCallback(async () => {
    setLoading(true);
    try {
      const confirmed = await onConfirm();
      if (confirmed !== false) onOpenChange(false);
    } finally {
      setLoading(false);
    }
  }, [onConfirm, onOpenChange]);

  const handleCancel = useCallback(() => {
    onOpenChange(false);
  }, [onOpenChange]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="general-modal-container flex min-h-[14rem] max-h-[90vh] w-[95vw] flex-col sm:w-full sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CircleAlert
              className={`h-5 w-5 shrink-0 ${intent === ConfirmModalIntent.Action ? 'text-[var(--databi-primary)]' : 'text-destructive'}`}
              aria-hidden="true"
            />
            {title}
          </DialogTitle>
        </DialogHeader>

        <div className="min-h-0 space-y-4 overflow-y-auto py-4 text-sm">
          {description && <DialogDescription>{description}</DialogDescription>}
          {children}
        </div>

        <ModalFooter
          primaryText={confirmText}
          secondaryText={cancelText}
          onPrimary={handleConfirm}
          onSecondary={handleCancel}
          primaryLoading={loading}
          primaryDisabled={confirmDisabled}
          primaryColor={intent === ConfirmModalIntent.Action ? 'primary' : 'danger'}
          secondaryColor="primary"
        />
      </DialogContent>
    </Dialog>
  );
}
