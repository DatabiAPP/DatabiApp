'use client';

/**
 * Canonical DATABI blueprint — Searchable list modal featuring Option 3A avatar selection,
 * pinned SelectionBulkBar, single-expanded lazy accordion, mobile ⋮ menu (<640px),
 * and horizontal ModalFooter with left selection counter.
 * Modeled after ReportTemplatesList.tsx and ReportFilesList.tsx.
 */

import { useMemo, useState, type ReactNode } from 'react';
import {
  Database,
  EllipsisVertical,
  FileText,
  Files,
  ListChecks,
  NotepadText,
  SearchX,
  Trash2,
} from 'lucide-react';
import SearchableListModalContent from '@/components/appModals/SearchableListModalContent';
import ModalFooter from '@/components/appModals/ModalFooter';
import { ConfigurationSummaryGrid, type ConfigurationSummaryItem } from '@/components/appModals/ConfigurationSummaryGrid';
import { ActivityResourceLabel } from '@/components/logActivity/ActivityResourceLabel';
import { ExpandableListItem, TruncatedTooltipText } from '@/components/expandableListItem';
import { SelectionActionButtons } from '@/components/selectionActionButtons';
import { SelectionBulkBar } from '@/components/selectionBulkBar';
import { StatItem } from '@/components/statItem';
import { TableState } from '@/components/tableState';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/spinner';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useIsMobile } from '@/hooks/use-mobile';

interface ExampleListItem {
  id: string;
  name: string;
  dataSourceName?: string;
  contextName?: string;
  summaryFields: ConfigurationSummaryItem[];
}

interface ExampleSearchableListModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  contextDescription: ReactNode;
  items: ExampleListItem[];
  loading?: boolean;
  onDelete: (item: ExampleListItem) => void;
  onBulkDelete: (items: ExampleListItem[]) => void;
  labels: {
    loading: string;
    searchLabel: string;
    searchPlaceholder: string;
    clearSearch: string;
    selectAll: string;
    clearSelection: string;
    selectedCount: (count: number) => string;
    bulkRegionAriaLabel: string;
    emptyText: string;
    deleteLabel: string;
    actionsLabel: string;
    close: string;
    dataSourceTooltip: string;
    contextTooltip: string;
    selectedCountTooltip: string;
  };
}

export function ExampleSearchableListModal({
  open,
  onOpenChange,
  title,
  contextDescription,
  items,
  loading = false,
  onDelete,
  onBulkDelete,
  labels,
}: ExampleSearchableListModalProps) {
  const isMobile = useIsMobile(640);
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filteredItems = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return query ? items.filter((item) => item.name.toLocaleLowerCase().includes(query)) : items;
  }, [items, search]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedItems = useMemo(
    () => items.filter((item) => selectedSet.has(item.id)),
    [items, selectedSet]
  );

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <SearchableListModalContent
        title={title}
        icon={Files}
        description={contextDescription}
        hideSearchLabel
        search={{
          id: 'example-list-search',
          value: search,
          onChange: setSearch,
          ariaLabel: labels.searchLabel,
          placeholder: labels.searchPlaceholder,
          clearAriaLabel: labels.clearSearch,
        }}
        filters={
          <SelectionActionButtons
            selectAllLabel={labels.selectAll}
            clearLabel={labels.clearSelection}
            selectAllDisabled={filteredItems.length === 0 || filteredItems.every((item) => selectedSet.has(item.id))}
            clearDisabled={selectedIds.length === 0}
            onSelectAll={() => setSelectedIds(filteredItems.map((item) => item.id))}
            onClear={() => setSelectedIds([])}
          />
        }
        belowSearch={
          <SelectionBulkBar
            open={selectedItems.length > 1}
            selectedLabel={labels.selectedCount(selectedItems.length)}
            ariaLabel={labels.bulkRegionAriaLabel}
            isMobile={isMobile}
            actions={[
              {
                key: 'delete',
                label: labels.deleteLabel,
                ariaLabel: labels.deleteLabel,
                icon: <Trash2 />,
                color: 'danger',
                onClick: () => onBulkDelete(selectedItems),
              },
            ]}
          />
        }
        footer={
          <ModalFooter
            leadingContent={
              <StatItem icon={ListChecks} iconTooltip={labels.selectedCountTooltip}>
                {`${selectedItems.length} / ${items.length}`}
              </StatItem>
            }
            primaryText={labels.close}
            onPrimary={() => onOpenChange(false)}
          />
        }
      >
        {loading && items.length === 0 ? (
          <div role="status" aria-busy="true" className="flex min-h-0 flex-1">
            <TableState
              icon={<Spinner className="size-8 text-muted-foreground" />}
              text={labels.loading}
              className="min-h-0 flex-1"
            />
          </div>
        ) : filteredItems.length === 0 ? (
          <TableState icon={<SearchX />} text={labels.emptyText} className="min-h-0 flex-1" />
        ) : (
          <div className="flex flex-col gap-2">
            {filteredItems.map((item) => {
              const isExpanded = expandedId === item.id;
              return (
                <ExpandableListItem
                  key={item.id}
                  id={`example-item-${item.id}`}
                  title={<TruncatedTooltipText text={item.name} />}
                  selectable
                  selected={selectedSet.has(item.id)}
                  selectionMode={selectedIds.length > 0}
                  selectAriaLabel={item.name}
                  onSelectedChange={() => toggleSelect(item.id)}
                  singleLineDescription
                  description={
                    <ActivityResourceLabel
                      contextOnly
                      showContextValues
                      singleLine
                      icon={FileText}
                      dataSourceIcon={Database}
                      tableIcon={NotepadText}
                      reportIcon={NotepadText}
                      dataSource={item.dataSourceName}
                      report={item.contextName}
                      dataSourceTooltip={labels.dataSourceTooltip}
                      tableTooltip={labels.contextTooltip}
                      reportTooltip={labels.contextTooltip}
                    />
                  }
                  icon={<FileText className="size-4" aria-hidden="true" />}
                  iconStatus="active"
                  expanded={isExpanded}
                  onExpandedChange={(next) => setExpandedId(next ? item.id : null)}
                  actions={
                    isMobile ? (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`${labels.actionsLabel}: ${item.name}`}
                          >
                            <EllipsisVertical className="size-4" aria-hidden="true" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            onSelect={() => onDelete(item)}
                            className="text-destructive focus:text-destructive"
                          >
                            <Trash2 className="size-4 text-destructive" aria-hidden="true" />
                            {labels.deleteLabel}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    ) : (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`${labels.deleteLabel}: ${item.name}`}
                            onClick={() => onDelete(item)}
                          >
                            <Trash2 className="size-4 text-destructive" aria-hidden="true" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent side="top">{labels.deleteLabel}</TooltipContent>
                      </Tooltip>
                    )
                  }
                >
                  {/* Lazy summary evaluation: render only while expanded */}
                  {isExpanded ? <ConfigurationSummaryGrid fields={item.summaryFields} /> : null}
                </ExpandableListItem>
              );
            })}
          </div>
        )}
      </SearchableListModalContent>
    </Dialog>
  );
}
