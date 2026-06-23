import { SeccionSubtitleTitleGroup } from '@/components/seccionTitleGroups';
import { ActionButton } from '@/components/ui/action-button';
import { Sliders } from 'lucide-react';

interface ParameterHeaderProps {
  subtitle: string;
  addButtonShort: string;
  addButtonAria: string;
  onAdd: () => void;
}

export function ParameterHeader({
  subtitle,
  addButtonShort,
  addButtonAria,
  onAdd,
}: ParameterHeaderProps) {
  return (
    <div className="header-row">
      <SeccionSubtitleTitleGroup title={subtitle} Icon={Sliders} />
      <div className="hidden sm:flex">
        <ActionButton
          variant="primary"
          icon={<Sliders />}
          onClick={onAdd}
          aria-label={addButtonAria}
        >
          {addButtonShort}
        </ActionButton>
      </div>
    </div>
  );
}
