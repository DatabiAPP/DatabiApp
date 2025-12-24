import { SeccionSubtitleTitleGroup } from '@/components/seccionTitleGroups';
import { ActionButton } from '@/components/ui/action-button';
import { Database, DatabaseZap } from 'lucide-react';

interface DataSourceHeaderProps {
  subtitle: string;
  addButtonShort: string;
  addButtonAria: string;
  onAdd: () => void;
}

export function DataSourceHeader({
  subtitle,
  addButtonShort,
  addButtonAria,
  onAdd,
}: DataSourceHeaderProps) {
  return (
    <div className="header-row">
      <SeccionSubtitleTitleGroup title={subtitle} Icon={Database} />
      <ActionButton
        variant="primary"
        icon={<DatabaseZap />}
        onClick={onAdd}
        className="hidden sm:flex"
        aria-label={addButtonAria}
      >
        {addButtonShort}
      </ActionButton>
    </div>
  );
}
