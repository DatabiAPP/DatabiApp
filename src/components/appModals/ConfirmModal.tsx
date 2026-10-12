'use client';

import React, { useCallback, useState } from 'react';
import { CircleAlert } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import ModalFooter from '@/components/appModals/ModalFooter';
import { getLocaleTexts } from '@/i18n';

const locale = getLocaleTexts();

interface ConfirmModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  intent?: 'confirm' | 'delete';
  title?: string;
  description?: string;
  confirmText?: string;
  cancelText?: string;
  onConfirm: () => Promise<void | boolean> | void | boolean;
}

export default function ConfirmModal({
  open,
  onOpenChange,
  intent = 'confirm',
  title = intent === 'delete' ? locale.common.confirmModal.deleteTitle : locale.common.confirmModal.title,
  description = intent === 'delete' ? locale.common.confirmModal.deleteDescription : locale.common.confirmModal.description,
  confirmText = intent === 'delete' ? locale.common.confirmModal.deleteConfirm : locale.common.confirmModal.confirm,
  cancelText = locale.common.confirmModal.cancel,
  onConfirm,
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
      <DialogContent className="max-w-md w-[95vw] sm:w-full general-modal-container">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CircleAlert className="h-5 w-5 text-destructive" aria-hidden="true" />
            {title}
          </DialogTitle>
        </DialogHeader>

        <div className="py-4 text-sm">{description}</div>

        <ModalFooter
          primaryText={confirmText}
          secondaryText={cancelText}
          onPrimary={handleConfirm}
          onSecondary={handleCancel}
          primaryLoading={loading}
          primaryColor="danger"
          secondaryColor="primary"
        />
      </DialogContent>
    </Dialog>
  );
}
