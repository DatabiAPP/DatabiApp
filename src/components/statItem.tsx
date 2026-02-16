import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

interface StatItemProps {
  icon: LucideIcon;
  children: ReactNode;
  dateTime?: string;
}

export function StatItem({ icon: Icon, children, dateTime }: StatItemProps) {
  const content = dateTime ? (
    <time dateTime={dateTime} className="truncate">
      {children}
    </time>
  ) : (
    <span className="truncate">{children}</span>
  );

  return (
    <p className="text-detail">
      <Icon className="icon-xs flex-shrink-0" aria-hidden="true" />
      {content}
    </p>
  );
}
