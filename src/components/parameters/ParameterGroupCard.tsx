import { Database, Sliders } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { StatItem } from '@/components/statItem';
import { ENTITY_CARD_CLASS_NAME } from '@/components/entityCardStyles';

interface ParameterGroupCardProps {
  tableLabel: string;
  tableName: string;
  dataSourceName: string;
  parameterCount: number;
  onOpen: () => void;
}

export function ParameterGroupCard({
  tableLabel,
  tableName,
  dataSourceName,
  parameterCount,
  onOpen,
}: ParameterGroupCardProps) {
  return (
    <Card
      className={`${ENTITY_CARD_CLASS_NAME} cursor-pointer transition-colors hover:border-primary/60`}
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onOpen();
        }
      }}
      aria-label={`${tableLabel} · ${dataSourceName}`}
    >
      <CardContent className="flex items-center gap-4 p-4">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
          <Sliders className="size-5" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-semibold">{tableLabel}</h3>
          <StatItem icon={Database}>{dataSourceName} · {tableName}</StatItem>
          <p className="mt-1 text-xs text-muted-foreground">
            {parameterCount} {parameterCount === 1 ? 'parámetro' : 'parámetros'}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}