import { SeccionSubtitleTitleGroup } from '@/components/seccionTitleGroups';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

interface SectionHeaderProps {
  title: string;
  Icon: LucideIcon;
  children?: ReactNode;
}

export function SectionHeader({ title, Icon, children }: SectionHeaderProps) {
  return (
    <div className="header-row">
      <SeccionSubtitleTitleGroup title={title} Icon={Icon} />
      {children}
    </div>
  );
}
