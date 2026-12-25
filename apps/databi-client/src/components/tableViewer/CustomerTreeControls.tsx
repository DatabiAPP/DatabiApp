'use client';

import { useEffect, useId, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, ListTree } from 'lucide-react';
import { getLocaleTexts } from '@/i18n';
import {
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from '@/components/ui/dropdown-menu';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import ModalFooter from '@/components/appModals/ModalFooter';
import type { TableColumn } from '@/types/tableViewer';
import { flattenCustomerTree, type CustomerTreeNode, type VisibleCustomerNode } from './customerTree';

export function CustomerTreeAction({ onSelect, blocked, loading }: {
  onSelect: () => void;
  blocked?: boolean;
  loading?: boolean;
}) {
  const labels = getLocaleTexts().common.customerTree;
  return (
    <DropdownMenuItem onSelect={onSelect} disabled={blocked || loading} title={blocked ? labels.blocked : undefined}>
      <ListTree className="size-4 stroke-[1.5]" />
      {labels.view}
    </DropdownMenuItem>
  );
}

export function CustomerTreeSubmenu({
  depth,
  maxDepth,
  blocked,
  loading,
  onSelect,
}: {
  depth: number | null;
  maxDepth: number;
  blocked?: boolean;
  loading?: boolean;
  onSelect: (depth: number | null) => void;
}) {
  const labels = getLocaleTexts().common.customerTree;
  const value = depth === null ? 'table' : String(Math.min(depth, maxDepth));
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger
        className="gap-2 text-[13px]"
        disabled={blocked || loading}
        title={blocked ? labels.blocked : undefined}
      >
        <ListTree className="size-4 stroke-[1.5]" />
        {labels.view}
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="w-52 text-[13px]">
        <DropdownMenuRadioGroup
          value={value}
          onValueChange={(nextValue) => onSelect(nextValue === 'table' ? null : Number(nextValue))}
        >
          <DropdownMenuRadioItem indicatorPosition="right" value="table">
            {labels.table}
          </DropdownMenuRadioItem>
          {Array.from({ length: maxDepth + 1 }, (_, level) => (
            <DropdownMenuRadioItem indicatorPosition="right" key={level} value={String(level)}>
              {labels.level(level)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}

export function CustomerTreeModal({ open, onOpenChange, depth, onApply, maxDepth }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  depth: number | null;
  onApply: (depth: number | null) => void;
  maxDepth: number;
}) {
  const common = getLocaleTexts().common;
  const labels = common.customerTree;
  const id = useId();
  const [draft, setDraft] = useState(depth);
  useEffect(() => {
    if (open) setDraft(depth);
  }, [open, depth]);
  const selectedDepth = draft === null ? null : Math.min(draft, maxDepth);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="general-modal-container flex min-h-[40vh] max-h-[90vh] w-[95vw] flex-col sm:w-full sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ListTree className="size-5" aria-hidden="true" />
            {labels.view}
          </DialogTitle>
          <DialogDescription>
            {labels.availableDepth(maxDepth)} {labels.expandManually}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-2 text-sm">
          <label htmlFor={id} className="font-medium">{labels.maxDepth}</label>
          <select id={id} className="h-9 w-full rounded-md border bg-background px-3"
            value={selectedDepth ?? 'table'}
            onChange={event => setDraft(event.target.value === 'table' ? null : Number(event.target.value))}>
            <option value="table">{labels.table}</option>
            {Array.from({ length: maxDepth + 1 }, (_, level) => (
              <option key={level} value={level}>{labels.level(level)}</option>
            ))}
          </select>
        </div>
        <ModalFooter
          primaryText={common.columnVisibility.apply}
          secondaryText={common.cancel}
          onPrimary={() => {
            onApply(selectedDepth);
            onOpenChange(false);
          }}
          onSecondary={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

export function useCustomerTreeDisplay(
  roots: CustomerTreeNode[], columns: TableColumn[], active: boolean, depth: number, scope: string, sales = false,
) {
  const expansionScope = JSON.stringify([scope, depth]);
  const [expansion, setExpansion] = useState<{ scope: string; keys: ReadonlySet<string> }>({
    scope: expansionScope, keys: new Set(),
  });
  if (expansion.scope !== expansionScope) setExpansion({ scope: expansionScope, keys: new Set() });
  return useMemo(() => {
    if (!active) return null;
    const labels = getLocaleTexts().common.customerTree;
    const nodes = flattenCustomerTree(roots, depth, expansion.keys, sales);
    const byKey = new Map(nodes.map(node => [node.key, node]));
    const renderNode = (node: VisibleCustomerNode) => {
      const Icon = node.expanded ? ChevronDown : ChevronRight;
      const name = node.name ?? (node.row.customerHierarchy == null ? '' : String(node.row.customerHierarchy));
      return (
        <div className="flex items-center gap-1" style={{ paddingInlineStart: `${node.depth}rem` }}>
          {node.expandable && (
            <button type="button" className="shrink-0 rounded p-1 hover:bg-muted"
              aria-expanded={node.expanded} aria-label={labels.toggle(name, Boolean(node.expanded))}
              onClick={event => {
                event.stopPropagation();
                setExpansion(previous => {
                  const next = new Set(previous.keys);
                  if (next.has(node.key)) next.delete(node.key);
                  else next.add(node.key);
                  return { scope: expansionScope, keys: next };
                });
              }}>
              <Icon size={16} aria-hidden="true" />
            </button>
          )}
          {name}
          {node.familyTotal && <span className="text-muted-foreground">({labels.familyTotal})</span>}
        </div>
      );
    };
    const column: TableColumn = {
      key: 'customerTreeNode',
      label: labels.customer,
      render: value => {
        const node = byKey.get(String(value));
        return node ? renderNode(node) : null;
      },
    };
    return {
      columns: [column, ...columns.map(item => {
        const { render } = item;
        if (!render) return item;
        return {
          ...item,
          render: (value: unknown, row: Record<string, unknown>) =>
            row.customerTreeHeading && value === undefined ? null : render(value, row),
        };
      })],
      rows: nodes.map(node => ({
        ...node.row, customerTreeNode: node.key, customerTreeHeading: node.heading,
      })),
    };
  }, [roots, columns, active, depth, expansion.keys, expansionScope, sales]);
}
