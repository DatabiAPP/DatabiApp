'use client';

import type { ComponentProps, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Dialog } from '@/components/ui/dialog';
import { SubseccionTitleGroup } from '@/components/seccionTitleGroups';
import ModalFooter from '@/components/appModals/ModalFooter';
import ReportDialogContent from './ReportDialogContent';

interface ReportTemplateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: ReactNode;
  icon: LucideIcon;
  configurationTitle: string;
  configuration: ReactNode;
  childrenTitle?: string;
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
  childrenTitle,
  children,
  footer,
}: ReportTemplateDialogProps) {
  const hasChildren = Boolean(children);
  const configOrdinal = hasChildren ? 2 : 1;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <ReportDialogContent
        title={title}
        description={description}
        icon={icon}
        footer={<ModalFooter {...footer} />}
      >
        <div className="flex min-h-0 flex-1 flex-col gap-4">
          {children && (
            <section className="flex shrink-0 flex-col gap-2">
              {childrenTitle && (
                <SubseccionTitleGroup title={childrenTitle} ordinal={1} balancedSpacing />
              )}
              {children}
            </section>
          )}
          <section className={`flex min-h-0 flex-1 flex-col gap-2 ${hasChildren ? 'border-t border-border pt-4' : ''}`}>
            <SubseccionTitleGroup title={configurationTitle} ordinal={configOrdinal} balancedSpacing />
            <div className="min-h-0 flex-1 rounded-lg border bg-card p-4">
              {configuration}
            </div>
          </section>
        </div>
      </ReportDialogContent>
    </Dialog>
  );
}
