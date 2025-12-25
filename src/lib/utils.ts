import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function createEnumMap(
  enumObj: Record<string, string | number>,
  labels: Record<string, string>
): Map<number, string> {
  const result = new Map<number, string>();

  Object.keys(enumObj).forEach((key) => {
    if (!Number.isNaN(Number(key))) return;

    const enumValue = Number((enumObj as any)[key]) as number;
    const label = labels[key];

    if (label !== undefined) {
      result.set(enumValue, label);
    }
  });

  return result;
}
