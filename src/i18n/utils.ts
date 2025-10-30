import { LucideIcon } from 'lucide-react';

type SchemaItem = {
  key: string;
  href?: string;
  icon?: LucideIcon;
  submenu?: SchemaItem[];
  [k: string]: any;
};

/**
 * Mezcla recursivamente un esquema base
 * con las etiquetas del idioma según las claves coincidentes.
 */
export function mergeWithSchema<T extends Record<string, any>, U extends Record<string, any>>(
  schema: T,
  lang: U
): T {
  const result: any = {};
  for (const key in schema) {
    if (typeof schema[key] === 'object' && !Array.isArray(schema[key])) {
      result[key] = mergeWithSchema(schema[key], lang[key] || {});
    } else if (Array.isArray(schema[key])) {
      result[key] = schema[key].map((item: any, i: any) => {
        const text = lang[key]?.[i]?.label ?? lang[key]?.[i] ?? item.label;
        return { ...item, label: text };
      });
    } else {
      result[key] = lang[key] ?? schema[key];
    }
  }
  return result;
}
