import { SeccionSubtitleTitleGroup } from '@/components/seccionTitleGroups';
import { Button } from '@/components/ui/button';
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
      <Button
        variant="default"
        className="hidden sm:flex btn-primary gap-2"
        aria-label={addButtonAria}
        onClick={onAdd}
      >
        <DatabaseZap className="icon-sm" aria-hidden="true" />
        {addButtonShort}
      </Button>
    </div>
  );
}
