'use client';

import * as DialogPrimitive from '@radix-ui/react-dialog';
import { CheckCircle2 } from 'lucide-react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { getLocaleTexts } from '@/i18n';

const t = getLocaleTexts().pages.companyCreated;

interface CompanyCreatedModalProps {
  open: boolean;
  companyName: string;
  onConfirm: () => void;
}

export default function CompanyCreatedModal({
  open,
  companyName,
  onConfirm,
}: CompanyCreatedModalProps) {
  return (
    <Dialog open={open} onOpenChange={onConfirm}>
      <DialogContent
        className="glass-modal-container max-w-md"
      >
        <div className="flex flex-col gap-2">
          <p className="text-2xl font-semibold">{t.title}</p>
        </div>

         <CheckCircle2
          className="text-[var(--databi-primary)] size-10"
          aria-hidden="true"
        />

        <button
          type="button"
          onClick={onConfirm}
          className="btn-primary w-full"
        >
          {t.confirm}
        </button>
      </DialogContent>
    </Dialog>
  );
}
