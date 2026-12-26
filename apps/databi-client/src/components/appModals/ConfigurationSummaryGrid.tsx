'use client';

import type { ReactNode } from 'react';
import DetailField from '@/components/appModals/DetailField';
import { SortDirectionValue, TagValueList } from '@/components/logActivity/TagValueList';

export interface ConfigurationSummaryItem {
  label: string;
  value: string;
  items?: string[];
  sortDirection?: 'asc' | 'desc';
}

interface ConfigurationSummaryGridProps {
  fields: ConfigurationSummaryItem[];
  emptyFallback?: ReactNode;
  maxVisibleTags?: number;
}

export function ConfigurationSummaryGrid({
  fields,
  emptyFallback = <div className="text-sm text-muted-foreground">-</div>,
  maxVisibleTags = 12,
}: ConfigurationSummaryGridProps) {
  if (fields.length === 0) {
    return <>{emptyFallback}</>;
  }

  const renderFieldValue = (field: ConfigurationSummaryItem) => {
    if (field.sortDirection) {
      return <SortDirectionValue direction={field.sortDirection} label={field.value} />;
    }
    if (field.items?.length) {
      return <TagValueList items={field.items} maxVisible={maxVisibleTags} />;
    }
    return field.value;
  };

  if (fields.length === 1 && !fields[0].label) {
    const only = fields[0];
    if (only.sortDirection || only.items?.length) {
      return renderFieldValue(only);
    }
    return <div className="break-words text-sm font-normal">{only.value}</div>;
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {fields.map((field, index) => (
        <DetailField
          key={`${field.label}:${index}`}
          label={field.label}
          value={renderFieldValue(field)}
        />
      ))}
    </div>
  );
}
