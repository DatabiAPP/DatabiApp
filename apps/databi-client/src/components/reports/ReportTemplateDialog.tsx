'use client';

import type { ComponentProps, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Dialog } from '@/components/ui/dialog';
import ModalFooter from '@/components/appModals/ModalFooter';
import ReportDialogContent from './ReportDialogContent';

interface ReportTemplateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  icon: LucideIcon;
  configurationTitle: string;
  configuration: ReactNode;
  children?: ReactNode;
  footer: ComponentProps<typeof ModalFooter>;
}

export default function ReportTemplateDialog({
  open,
  onOpenChange,
  title,
  description,
  icon,
  configurationTitle,
  configuration,
  children,
  footer,
}: ReportTemplateDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <ReportDialogContent title={title} description={description} icon={icon}>
        <div className="space-y-6">
          <section className="space-y-3">
            <h3 className="font-semibold">{configurationTitle}</h3>
            <div className="rounded-md border border-border bg-muted/40 p-4">
              {configuration}
            </div>
          </section>
          {children && <div className="space-y-2 border-t border-border pt-5">{children}</div>}
          <ModalFooter {...footer} />
        </div>
      </ReportDialogContent>
    </Dialog>
  );
}