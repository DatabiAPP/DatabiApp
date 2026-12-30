import type { Model } from 'mongoose';
import type { CustomerFamilyFields } from '@ikxvxn/databi-sharedtypes';
import { getServerTexts } from '../i18n/index.js';

interface CustomerReference {
  Id?: unknown;
  ParentId?: unknown;
  Sublevel?: unknown;
  Name?: unknown;
  FullName?: unknown;
}

interface HierarchyEntry {
  level: number | null;
  path: string[] | null;
}

export function customerHierarchyId(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value : undefined;
}

export function buildCustomerHierarchy(rows: readonly CustomerReference[]) {
  const references = new Map<string, CustomerReference | null>();
  const entries = new Map<string, HierarchyEntry>();
  for (const row of rows) {
    const id = customerHierarchyId(row.Id);
    if (id) references.set(id, references.has(id) ? null : row);
  }

  function resolve(id: string): HierarchyEntry {
    const cached = entries.get(id);
    if (cached) return cached;
    const row = references.get(id);
    const value = row?.Sublevel;
    const level = typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
      ? value : null;
    const parentId = customerHierarchyId(row?.ParentId);
    const parentLevel = parentId ? references.get(parentId)?.Sublevel : undefined;
    const parent = level !== null && level > 0 && parentId && parentLevel === level - 1
      ? resolve(parentId).path : null;
    const path = level === 0 && (row?.ParentId == null || row.ParentId === '')
      ? [id] : parent ? [...parent, id] : null;
    const entry = { level, path };
    entries.set(id, entry);
    return entry;
  }

  return {
    root(id: unknown) {
      const key = customerHierarchyId(id);
      return key ? resolve(key).path?.[0] : undefined;
    },
    maxDepth() {
      let max = 0;
      for (const id of references.keys()) max = Math.max(max, (resolve(id).path?.length ?? 1) - 1);
      return max;
    },
    depth(id: unknown) {
      const key = customerHierarchyId(id);
      const path = key ? resolve(key).path : null;
      return path ? path.length - 1 : null;
    },
    fields(id: unknown, sourceId: string): CustomerFamilyFields {
      const key = customerHierarchyId(id);
      const path = key ? resolve(key).path : null;
      if (!path) return {};
      return {
        customerFamilyPath: path.map(node => {
          const row = references.get(node);
          const name = customerHierarchyId(row?.Name) ?? customerHierarchyId(row?.FullName) ?? node;
          return { key: JSON.stringify([sourceId, node]), name };
        }),
      };
    },
    label(id: unknown, lang?: string) {
      const key = customerHierarchyId(id);
      const entry = key ? resolve(key) : undefined;
      const t = getServerTexts(lang);
      if (!entry?.path) return t.CUSTOMER_HIERARCHY_UNRESOLVED(entry?.level ?? null);
      return entry.path.length === 1
        ? t.CUSTOMER_HIERARCHY_ROOT : t.CUSTOMER_HIERARCHY_LEVEL(entry.path.length - 1);
    },
    compare(left: unknown, right: unknown) {
      const leftId = customerHierarchyId(left);
      const rightId = customerHierarchyId(right);
      const a = leftId ? resolve(leftId).path : null;
      const b = rightId ? resolve(rightId).path : null;
      if (!a || !b) return a ? -1 : b ? 1 : 0;
      for (let i = 0; i < Math.min(a.length, b.length); i++) {
        if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
      }
      return a.length - b.length;
    },
  };
}

export async function readCustomerReferences(model: Pick<Model<unknown>, 'collection'>) {
  const rows = await model.collection.find({}, {
    projection: { Id: 1, ParentId: 1, Sublevel: 1, Name: 1, FullName: 1 },
  }).toArray();
  return rows.map(({ _id, Id, ParentId, Sublevel, Name, FullName }) => ({
    _id, Id, ParentId, Sublevel, Name, FullName,
  }));
}
