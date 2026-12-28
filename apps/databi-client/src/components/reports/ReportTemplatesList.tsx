'use client';

import { memo, useCallback, useDeferredValue, useMemo, useState, type ReactNode } from 'react';
import {
  AlertCircle,
  Database,
  EllipsisVertical,
  FileInput,
  FileText,
  Files,
  ListChecks,
  NotepadText,
  SearchX,
  Trash2,
} from 'lucide-react';
import { TableState } from '@/components/tableState';
import { Spinner } from '@/components/ui/spinner';
import { ActionButton } from '@/components/ui/action-button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { ReportTemplate } from '@/api/reportServices';
import SearchableListModalContent from '@/components/appModals/SearchableListModalContent';
import ConfirmModal, { ConfirmModalIntent } from '@/components/appModals/ConfirmModal';
import ModalFooter from '@/components/appModals/ModalFooter';
import { ExpandableListItem, TruncatedTooltipText } from '@/components/expandableListItem';
import { SelectionActionButtons } from '@/components/selectionActionButtons';
import { SelectionBulkBar } from '@/components/selectionBulkBar';
import { StatItem } from '@/components/statItem';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useIsMobile } from '@/hooks/use-mobile';
import { getLocaleTexts } from '@/i18n';

type TemplateSummaryData = Pick<ReportTemplate, 'reportKey' | 'filters' | 'externalDbId'>;

interface TemplateListLabels {
  templates: string;
  viewSavedTemplatesDescription: string;
  templateSearchPlaceholder: string;
  templateSearchLabel: string;
  loading: string;
  noTemplates: string;
  noMatchingTemplates: string;
  loadTemplate: string;
  confirmLoadTemplate: string;
  deleteTemplate: string;
  templateRetry: string;
  close: string;
  dataSourceTooltip: string;
  reportTooltip: string;
}

interface TemplateRowProps {
  id: string;
  template: ReportTemplate;
  reportName: string;
  dataSourceName?: string;
  canDelete: boolean;
  canLoad: boolean;
  selectable: boolean;
  selected: boolean;
  selectionMode: boolean;
  selectAriaLabel: string;
  expanded: boolean;
  isMobile: boolean;
  summary: ReactNode;
  labels: Pick<
    TemplateListLabels,
    'loadTemplate' | 'confirmLoadTemplate' | 'deleteTemplate' | 'dataSourceTooltip' | 'reportTooltip'
  >;
  onSelectedChange: (id: string) => void;
  onExpandedChange: (id: string, expanded: boolean) => void;
  onLoadAction: (template: ReportTemplate, isExpanded: boolean) => void;
  onConfirmLoad: (template: ReportTemplate) => void;
  onDelete: (template: ReportTemplate) => void;
}

const TemplateRow = memo(function TemplateRow({
  id,
  template,
  reportName,
  dataSourceName,
  canDelete,
  canLoad,
  selectable,
  selected,
  selectionMode,
  selectAriaLabel,
  expanded,
  isMobile,
  summary,
  labels,
  onSelectedChange,
  onExpandedChange,
  onLoadAction,
  onConfirmLoad,
  onDelete,
}: TemplateRowProps) {
  return (
    <ExpandableListItem
      id={id}
      title={<TruncatedTooltipText text={template.name} />}
      selectable={selectable}
      selected={selected}
      selectionMode={selectionMode}
      selectAriaLabel={selectAriaLabel}
      onSelectedChange={() => onSelectedChange(template.id)}
      description={
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          {dataSourceName ? (
            <StatItem inline icon={Database} iconTooltip={labels.dataSourceTooltip}>
              {dataSourceName}
            </StatItem>
          ) : null}
          {reportName ? (
            <StatItem inline icon={NotepadText} iconTooltip={labels.reportTooltip}>
              {reportName}
            </StatItem>
          ) : null}
        </span>
      }
      icon={<FileText className="size-4" aria-hidden="true" />}
      iconStatus="active"
      expanded={expanded}
      onExpandedChange={(nextExpanded) => onExpandedChange(template.id, nextExpanded)}
      actions={
        isMobile ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`${getLocaleTexts().pages.clientReports.reportFileActions}: ${template.name}`}
              >
                <EllipsisVertical className="size-4" aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                disabled={!canLoad}
                onSelect={() => onLoadAction(template, expanded)}
              >
                <FileInput className="size-4 text-[var(--databi-primary)]" aria-hidden="true" />
                {labels.loadTemplate}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                disabled={!canDelete}
                onSelect={() => onDelete(template)}
                className="text-destructive focus:text-destructive"
              >
                <Trash2 className="size-4 text-destructive" aria-hidden="true" />
                {labels.deleteTemplate}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`${labels.loadTemplate}: ${template.name}`}
                  disabled={!canLoad}
                  onClick={() => onLoadAction(template, expanded)}
                >
                  <FileInput className="size-4 text-[var(--databi-primary)]" aria-hidden="true" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="top">{labels.loadTemplate}</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`${labels.deleteTemplate}: ${template.name}`}
                  disabled={!canDelete}
                  onClick={() => onDelete(template)}
                >
                  <Trash2 className="size-4 text-destructive" aria-hidden="true" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="top">{labels.deleteTemplate}</TooltipContent>
            </Tooltip>
          </>
        )
      }
    >
      <div className="flex flex-col gap-3">
        {summary}
        <div className="flex justify-end border-t border-border pt-3">
          <ActionButton
            type="button"
            variant="primary"
            icon={<FileInput />}
            disabled={!canLoad}
            onClick={() => onConfirmLoad(template)}
          >
            {labels.confirmLoadTemplate}
          </ActionButton>
        </div>
      </div>
    </ExpandableListItem>
  );
});

interface ReportTemplatesListProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  templates: ReportTemplate[];
  loading: boolean;
  error?: string | null;
  onRetry?: () => void;
  idPrefix: string;
  clearSearchLabel: string;
  description?: ReactNode;
  labels: TemplateListLabels;
  getReportName: (reportKey: string) => string;
  getDataSourceName?: (externalDbId: string) => string | undefined;
  canLoadTemplate?: (template: ReportTemplate) => boolean;
  renderSummary: (template: TemplateSummaryData) => ReactNode;
  onLoad: (template: ReportTemplate) => void;
  onDelete: (template: ReportTemplate) => void;
  onBulkDelete?: (templates: ReportTemplate[]) => Promise<void>;
  canDelete: boolean;
}

export default function ReportTemplatesList({
  open,
  onOpenChange,
  templates,
  loading,
  error,
  onRetry,
  idPrefix,
  clearSearchLabel,
  description,
  labels,
  getReportName,
  getDataSourceName,
  canLoadTemplate,
  renderSummary,
  onLoad,
  onDelete,
  onBulkDelete,
  canDelete,
}: ReportTemplatesListProps) {
  const locale = getLocaleTexts();
  const reportTexts = locale.pages.clientReports;
  const isMobile = useIsMobile(640);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedTemplateId, setExpandedTemplateId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkDeleteConfirmOpen, setBulkDeleteConfirmOpen] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const deferredSearchQuery = useDeferredValue(searchQuery);
  const visibleTemplates = useMemo(
    () =>
      templates.filter((template) =>
        template.name.toLocaleLowerCase().includes(deferredSearchQuery.trim().toLocaleLowerCase())
      ),
    [deferredSearchQuery, templates]
  );

  const selectable = Boolean(canDelete && onBulkDelete);
  const selectedTemplates = useMemo(
    () => visibleTemplates.filter((template) => selectedIds.has(template.id)),
    [selectedIds, visibleTemplates]
  );
  const selectionMode = selectedTemplates.length > 0;
  const bulkEnabled = selectable && selectedTemplates.length > 1;
  const allSelected =
    visibleTemplates.length > 0 &&
    visibleTemplates.every((template) => selectedIds.has(template.id));

  const toggleSelected = useCallback((id: string) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const selectAll = useCallback(() => {
    setSelectedIds(new Set(visibleTemplates.map((template) => template.id)));
  }, [visibleTemplates]);

  const clearSelection = useCallback(() => {
    setSelectedIds(new Set());
  }, []);

  const handleExpandedChange = useCallback((id: string, expanded: boolean) => {
    setExpandedTemplateId((current) => {
      if (expanded) return id;
      return current === id ? null : current;
    });
  }, []);

  const handleLoadAction = useCallback(
    (template: ReportTemplate, isExpanded: boolean) => {
      if (!isExpanded) {
        setExpandedTemplateId(template.id);
        return;
      }
      onLoad(template);
    },
    [onLoad]
  );

  const handleBulkDeleteConfirm = async () => {
    if (!onBulkDelete || selectedTemplates.length === 0) return;
    setBulkDeleting(true);
    try {
      await onBulkDelete(selectedTemplates);
      setSelectedIds(new Set());
      setBulkDeleteConfirmOpen(false);
    } finally {
      setBulkDeleting(false);
    }
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setExpandedTemplateId(null);
      setSelectedIds(new Set());
      setSearchQuery('');
    }
    onOpenChange(nextOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <SearchableListModalContent
        title={labels.templates}
        icon={Files}
        description={description ?? labels.viewSavedTemplatesDescription}
        search={{
          id: `${idPrefix}-template-search`,
          value: searchQuery,
          onChange: (value) => {
            setSearchQuery(value);
            setSelectedIds(new Set());
          },
          placeholder: labels.templateSearchPlaceholder,
          ariaLabel: labels.templateSearchLabel,
          clearAriaLabel: clearSearchLabel,
        }}
        filters={
          selectable ? (
            <SelectionActionButtons
              selectAllLabel={reportTexts.templateSelectAll}
              clearLabel={locale.common.clearSelection}
              selectAllDisabled={visibleTemplates.length === 0 || allSelected}
              clearDisabled={selectedTemplates.length === 0}
              onSelectAll={selectAll}
              onClear={clearSelection}
            />
          ) : undefined
        }
        belowSearch={
          selectable ? (
            <SelectionBulkBar
              open={bulkEnabled}
              selectedLabel={reportTexts.templateSelectedCount(selectedTemplates.length)}
              ariaLabel={reportTexts.templateBulkActions}
              isMobile={isMobile}
              actions={[
                {
                  key: 'delete',
                  label: locale.common.delete,
                  ariaLabel: labels.deleteTemplate,
                  icon: <Trash2 />,
                  color: 'danger',
                  loading: bulkDeleting,
                  disabled: bulkDeleting,
                  onClick: () => setBulkDeleteConfirmOpen(true),
                },
              ]}
            />
          ) : undefined
        }
        footer={
          <ModalFooter
            leadingContent={
              selectable ? (
                <StatItem
                  icon={ListChecks}
                  iconTooltip={reportTexts.templateSelectedCount(selectedTemplates.length)}
                >
                  {visibleTemplates.length > 0
                    ? `${selectedTemplates.length} / ${visibleTemplates.length}`
                    : selectedTemplates.length}
                </StatItem>
              ) : undefined
            }
            primaryText={labels.close}
            onPrimary={() => handleOpenChange(false)}
          />
        }
      >
        {loading && templates.length === 0 ? (
          <div role="status" aria-busy="true" className="flex min-h-0 flex-1">
            <TableState
              icon={<Spinner className="size-8 text-muted-foreground" />}
              text={labels.loading}
              className="min-h-0 flex-1"
            />
          </div>
        ) : (
          <>
            {error && (
              <div
                role="alert"
                className={`flex flex-col items-center gap-3 p-4 ${templates.length === 0 ? 'min-h-0 flex-1 justify-center' : 'shrink-0'}`}
              >
                <TableState icon={<AlertCircle />} text={error} className="h-auto" />
                {onRetry && (
                  <Button variant="outline" onClick={onRetry}>
                    {labels.templateRetry}
                  </Button>
                )}
              </div>
            )}
            {error && templates.length === 0 ? null : visibleTemplates.length === 0 ? (
              <TableState
                icon={templates.length === 0 ? <Files /> : <SearchX />}
                text={templates.length === 0 ? labels.noTemplates : labels.noMatchingTemplates}
                className="min-h-0 flex-1"
              />
            ) : (
              <div className="flex flex-col gap-2 pb-1">
                {visibleTemplates.map((template) => (
                  <TemplateRow
                    key={template.id}
                    id={`${idPrefix}-template-${template.id}`}
                    template={template}
                    reportName={getReportName(template.reportKey)}
                    dataSourceName={getDataSourceName?.(template.externalDbId)}
                    canDelete={canDelete}
                    canLoad={canLoadTemplate ? canLoadTemplate(template) : true}
                    selectable={selectable}
                    selected={selectedIds.has(template.id)}
                    selectionMode={selectionMode}
                    selectAriaLabel={`${reportTexts.templateSelect}: ${template.name}`}
                    expanded={expandedTemplateId === template.id}
                    isMobile={isMobile}
                    summary={expandedTemplateId === template.id ? renderSummary(template) : null}
                    labels={labels}
                    onSelectedChange={toggleSelected}
                    onExpandedChange={handleExpandedChange}
                    onLoadAction={handleLoadAction}
                    onConfirmLoad={onLoad}
                    onDelete={onDelete}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </SearchableListModalContent>
      <ConfirmModal
        open={bulkDeleteConfirmOpen}
        onOpenChange={(next) => {
          if (!next && !bulkDeleting) setBulkDeleteConfirmOpen(false);
        }}
        intent={ConfirmModalIntent.Delete}
        title={labels.deleteTemplate}
        description={reportTexts.templateBulkDeleteDescription(selectedTemplates.length)}
        confirmText={locale.common.delete}
        onConfirm={handleBulkDeleteConfirm}
      />
    </Dialog>
  );
}
