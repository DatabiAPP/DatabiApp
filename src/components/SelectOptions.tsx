import React from 'react';
import { SelectItem } from '@/components/ui/select';

/**
 * Renderiza opciones para un <Select> desde un Map<string, string> o un string[]
 */
export function SelectOptions({ options }: { options: Map<string, string> | string[] }) {
  if (options && typeof (options as Map<string, string>).entries === 'function') {
    return (
      <>
        {Array.from((options as Map<string, string>).entries()).map(([origin, label]) => (
          <SelectItem key={origin} value={origin}>
            {label}
          </SelectItem>
        ))}
      </>
    );
  } else if (Array.isArray(options)) {
    return (
      <>
        {options.map((origin: string) => (
          <SelectItem key={origin} value={origin}>
            {origin}
          </SelectItem>
        ))}
      </>
    );
  }
  return null;
}
