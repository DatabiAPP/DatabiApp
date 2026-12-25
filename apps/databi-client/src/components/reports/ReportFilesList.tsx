'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  Archive,
  Clock,
  Database,
  Download,
  EllipsisVertical,
  Eye,
  FileSpreadsheet,
  FileText,
  ListChecks,
  Mail,
  NotepadText,
  SearchX,
  Trash2,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { SearchInput } from '@/components/searchInput';
import { Spinner } from '@/components/ui/spinner';
import { SelectionActionButtons } from '@/components/selectionActionButtons';
import { SelectionBulkBar } from '@/components/selectionBulkBar';
import { ExpandableListItem, TruncatedTooltipText } from '@/components/expandableListItem';
import { ActivityResourceLabel } from '@/components/logActivity/ActivityResourceLabel';
import { StatItem } from '@/components/statItem';
import { TableState } from '@/components/tableState';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import ConfirmModal, { ConfirmModalIntent } from '@/components/appModals/ConfirmModal';
import ModalFooter from '@/components/appModals/ModalFooter';
import type { ReportSnapshot } from '@/api/reportServices';
import ReportFilePreviewDialog, {
  type ReportFilePreviewLabels,
} from '@/components/reports/ReportFilePreviewDialog';
import { useIsMobile } from '@/hooks/use-mobile';
import { getLocaleTexts } from '@/i18n';

type SnapshotSummaryData = Pick<ReportSnapshot, 'reportKey' | 'filters' | 'externalDbId'>;

export interface ReportFilesListLabels {
  loading: string;
  empty: string;
  name: string;
  format: string;
  date: string;
  status: string;
  actions: string;
  formatExcel: string;
  formatPdf: string;
  pending: string;
  completed: string;
  failed: string;
  failureDetails: string;
  download: string;
  preview: string;
  remove: string;
  select: string;
  selectAll: string;
  bulkActions: string;
  bulkDownload: string;
  bulkDelete: string;
  bulkEmail: string;
  deleteTitle: string;
  bulkDeleteDescription: (count: number) => string;
  selectedCount: (count: number) => string;
  emailRecipient: (email: string) => string;
  close: string;
  pagination?: {
    ariaLabel: string;
    previousText: string;
    nextText: string;
    goToPageText: string;
  };
  previewDialog: ReportFilePreviewLabels;
}

interface ReportFilesListProps {
  snapshots: ReportSnapshot[];
  loading: boolean;
  labels: ReportFilesListLabels;
  searchPlaceholder?: string;
  searchAriaLabel?: string;
  clearSearchLabel?: string;
  getReportName?: (reportKey: string) => string;
  getDataSourceName?: (externalDbId: string) => string | undefined;
  renderSummary?: (snapshot: SnapshotSummaryData) => ReactNode;
  dataSourceTooltip?: string;
  reportTooltip?: string;
  canDownload: boolean;
  canDelete: boolean;
  onDownload: (snapshot: ReportSnapshot) => Promise<void>;
  onBulkDownload: (snapshots: ReportSnapshot[]) => Promise<void>;
  onBulkDelete: (snapshots: ReportSnapshot[]) => Promise<void>;
  onBulkEmail: (snapshots: ReportSnapshot[]) => Promise<void>;
  onClose?: () => void;
  email?: string;
  selectionScope?: string | null;
}

const dateFormat = new Intl.DateTimeFormat('es-CR', { dateStyle: 'short', timeStyle: 'short' });

export default function ReportFilesList({
  snapshots,
  loading,
  labels,
  searchPlaceholder,
  searchAriaLabel,
  clearSearchLabel,
  getReportName,
  getDataSourceName,
  renderSummary,
  dataSourceTooltip,
  reportTooltip,
  canDownload,
  canDelete,
  onDownload,
  onBulkDownload,
  onBulkDelete,
  onBulkEmail,
  onClose,
  email,
  selectionScope,
}: ReportFilesListProps) {
  const locale = getLocaleTexts();
  const resolvedSearchPlaceholder =
    searchPlaceholder ?? locale.pages.clientReports.templateSearchPlaceholder;
  const resolvedSearchAriaLabel = searchAriaLabel ?? locale.common.search;
  const resolvedClearSearchLabel = clearSearchLabel ?? locale.common.ariaLabels.clearSearch;
  const resolvedDataSourceTooltip =
    dataSourceTooltip ?? locale.pages.activityRecords.dataSource;
  const resolvedReportTooltip = reportTooltip ?? locale.pages.activityRecords.report;
  const resolvedSelectAll = labels.selectAll ?? locale.pages.clientReports.reportFileSelectAll;
  const resolvedSelect = labels.select ?? locale.pages.clientReports.reportFileSelect;
  const resolvedClose = labels.close ?? locale.common.close;

  const isMobile = useIsMobile(640);
  const [searchQuery, setSearchQuery] = useState('');
  const [previewing, setPreviewing] = useState<ReportSnapshot | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ReportSnapshot[] | null>(null);

  useEffect(() => {
    setSelectedIds(new Set());
    setExpandedId(null);
    setSearchQuery('');
  }, [selectionScope]);

  const filteredSnapshots = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase();
    if (!query) return snapshots;
    return snapshots.filter((snapshot) =>
      snapshot.reportName.toLocaleLowerCase().includes(query)
    );
  }, [searchQuery, snapshots]);

  const selected = useMemo(
    () => filteredSnapshots.filter((snapshot) => selectedIds.has(snapshot.id)),
    [filteredSnapshots, selectedIds]
  );
  const selectionMode = selected.length > 0;
  const bulkEnabled = selected.length > 1;
  const allSelected =
    filteredSnapshots.length > 0 &&
    filteredSnapshots.every((snapshot) => selectedIds.has(snapshot.id));

  const toggleSelected = useCallback((id: string) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const selectAll = useCallback(() => {
    setSelectedIds(new Set(filteredSnapshots.map((snapshot) => snapshot.id)));
  }, [filteredSnapshots]);

  const clearSelection = useCallback(() => {
    setSelectedIds(new Set());
  }, []);

  const handleExpandedChange = useCallback((id: string, expanded: boolean) => {
    setExpandedId((current) => {
      if (expanded) return id;
      return current === id ? null : current;
    });
  }, []);

  const runAction = async (key: string, action: () => Promise<void>) => {
    if (busyAction) return;
    setBusyAction(key);
    try {
      await action();
    } finally {
      setBusyAction(null);
    }
  };
  const runBulk = async (key: string, action: (items: ReportSnapshot[]) => Promise<void>) => {
    if (!bulkEnabled) return;
    await runAction(key, () => action(selected));
    setSelectedIds(new Set());
  };
  const handleSingleDownload = (snapshot: ReportSnapshot) =>
    runAction(`download:${snapshot.id}`, () => onDownload(snapshot));
  const handleSingleEmail = (snapshot: ReportSnapshot) =>
    runAction(`email:${snapshot.id}`, () => onBulkEmail([snapshot]));
  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    const snapshotsToDelete = deleteTarget;
    await runAction('bulk-delete', () => onBulkDelete(snapshotsToDelete));
    setSelectedIds(new Set());
  };

  const searchBar = (
    <div className="flex shrink-0 items-center gap-2">
      <div className="min-w-0 flex-1">
        <SearchInput
          value={searchQuery}
          onChange={(value) => {
            setSearchQuery(value);
            setSelectedIds(new Set());
          }}
          placeholder={resolvedSearchPlaceholder}
          ariaLabel={resolvedSearchAriaLabel}
          clearAriaLabel={resolvedClearSearchLabel}
        />
      </div>
      <SelectionActionButtons
        selectAllLabel={resolvedSelectAll}
        clearLabel={locale.common.clearSelection}
        selectAllDisabled={filteredSnapshots.length === 0 || allSelected}
        clearDisabled={selected.length === 0}
        onSelectAll={selectAll}
        onClear={clearSelection}
      />
    </div>
  );

  const bulkBar = (
    <SelectionBulkBar
      open={bulkEnabled}
      selectedLabel={labels.selectedCount?.(selected.length) ?? String(selected.length)}
      ariaLabel={labels.bulkActions}
      isMobile={isMobile}
      actions={[
        {
          key: 'download',
          label: labels.download,
          ariaLabel: labels.bulkDownload,
          icon: <Download />,
          loading: busyAction === 'bulk-download',
          disabled: busyAction !== null || !canDownload,
          onClick: () => void runBulk('bulk-download', onBulkDownload),
        },
        {
          key: 'email',
          label: labels.bulkEmail,
          ariaLabel: labels.bulkEmail,
          tooltip: email ? labels.emailRecipient(email) : labels.bulkEmail,
          icon: <Mail />,
          loading: busyAction === 'bulk-email',
          disabled: busyAction !== null || !email || !canDownload,
          onClick: () => void runBulk('bulk-email', onBulkEmail),
        },
        {
          key: 'delete',
          label: labels.remove,
          ariaLabel: labels.bulkDelete,
          icon: <Trash2 />,
          color: 'danger',
          loading: busyAction === 'bulk-delete',
          disabled: busyAction !== null || !canDelete,
          onClick: () => setDeleteTarget(selected),
        },
      ]}
    />
  );

  const footer = (
    <ModalFooter
      leadingContent={
        <StatItem
          icon={ListChecks}
          iconTooltip={labels.selectedCount?.(selected.length) ?? String(selected.length)}
        >
          {filteredSnapshots.length > 0
            ? `${selected.length} / ${filteredSnapshots.length}`
            : selected.length}
        </StatItem>
      }
      primaryText={resolvedClose}
      onPrimary={onClose ?? (() => {})}
    />
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {searchBar}
      {bulkBar}

      {loading && snapshots.length === 0 ? (
        <div role="status" aria-busy="true" className="flex min-h-0 flex-1">
          <TableState
            icon={<Spinner className="size-8 text-muted-foreground" />}
            text={labels.loading}
            className="min-h-0 flex-1"
          />
        </div>
      ) : filteredSnapshots.length === 0 ? (
        <TableState
          icon={snapshots.length === 0 ? <Archive /> : <SearchX />}
          text={labels.empty}
          className="min-h-0 flex-1"
        />
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1">
          <div className="flex flex-col gap-2 pb-1">
            {filteredSnapshots.map((snapshot) => {
              const isSelected = selectedIds.has(snapshot.id);
              const isExpanded = expandedId === snapshot.id;
              const FormatIcon = snapshot.format === 'xlsx' ? FileSpreadsheet : FileText;
              const statusLabel =
                snapshot.status === 'pending'
                  ? labels.pending
                  : snapshot.status === 'completed'
                    ? labels.completed
                    : labels.failed;
              const iconStatus = snapshot.status === 'failed' ? 'error' : 'active';
              const reportName = getReportName?.(snapshot.reportKey);
              const dataSourceName = getDataSourceName?.(snapshot.externalDbId);
              const formattedDate = dateFormat.format(
                new Date(snapshot.generatedAt ?? snapshot.createdAt)
              );

              return (
                <ExpandableListItem
                  key={snapshot.id}
                  id={`report-file-${snapshot.id}`}
                  selectable
                  selected={isSelected}
                  selectionMode={selectionMode}
                  selectAriaLabel={`${resolvedSelect}: ${snapshot.reportName}`}
                  onSelectedChange={() => toggleSelected(snapshot.id)}
                  singleLineDescription
                  title={
                    <span className="flex min-w-0 items-center gap-2">
                      <TruncatedTooltipText text={snapshot.reportName} />
                      <Badge variant="secondary" className="h-5 shrink-0 px-1.5 text-[11px] font-normal">
                        {snapshot.format === 'xlsx' ? labels.formatExcel : labels.formatPdf}
                      </Badge>
                      {snapshot.status !== 'completed' && (
                        <Badge
                          variant={snapshot.status === 'failed' ? 'destructive' : 'outline'}
                          className="h-5 shrink-0 px-1.5 text-[11px] font-normal"
                        >
                          {statusLabel}
                        </Badge>
                      )}
                    </span>
                  }
                  icon={<FormatIcon className="size-4" aria-hidden="true" />}
                  iconStatus={iconStatus}
                  expanded={isExpanded}
                  onExpandedChange={(next) => handleExpandedChange(snapshot.id, next)}
                  description={
                    <span className="flex min-w-0 flex-1 flex-nowrap items-center gap-x-4 overflow-hidden text-xs text-muted-foreground">
                      {(dataSourceName || reportName) && (
                        <ActivityResourceLabel
                          contextOnly
                          showContextValues
                          singleLine
                          icon={FormatIcon}
                          dataSourceIcon={Database}
                          tableIcon={NotepadText}
                          reportIcon={NotepadText}
                          dataSource={dataSourceName}
                          report={reportName}
                          dataSourceTooltip={resolvedDataSourceTooltip}
                          tableTooltip={resolvedReportTooltip}
                          reportTooltip={resolvedReportTooltip}
                        />
                      )}
                      <span className="inline-flex min-w-0 shrink-0 items-center gap-1 whitespace-nowrap tabular-nums">
                        <Clock className="size-3.5 shrink-0" aria-hidden="true" />
                        <TruncatedTooltipText text={formattedDate} />
                      </span>
                    </span>
                  }
                  actions={
                    isMobile ? (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`${labels.actions}: ${snapshot.reportName}`}
                          >
                            <EllipsisVertical className="size-4" aria-hidden="true" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            disabled={snapshot.status !== 'completed' || !canDownload}
                            onSelect={() => setPreviewing(snapshot)}
                          >
                            <Eye className="size-4 text-primary" aria-hidden="true" />
                            {labels.preview}
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            disabled={
                              snapshot.status !== 'completed' || !canDownload || busyAction !== null
                            }
                            onSelect={() => void handleSingleDownload(snapshot)}
                          >
                            <Download className="size-4 text-primary" aria-hidden="true" />
                            {labels.download}
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            disabled={
                              snapshot.status !== 'completed' ||
                              !email ||
                              !canDownload ||
                              busyAction !== null
                            }
                            onSelect={() => void handleSingleEmail(snapshot)}
                          >
                            <Mail className="size-4 text-primary" aria-hidden="true" />
                            {labels.bulkEmail}
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            disabled={!canDelete || busyAction !== null}
                            onSelect={() => setDeleteTarget([snapshot])}
                            className="text-destructive focus:text-destructive"
                          >
                            <Trash2 className="size-4 text-destructive" aria-hidden="true" />
                            {labels.remove}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    ) : (
                      <>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="text-primary hover:bg-primary/10 hover:text-primary"
                              aria-label={`${labels.preview}: ${snapshot.reportName}`}
                              disabled={snapshot.status !== 'completed' || !canDownload}
                              onClick={() => setPreviewing(snapshot)}
                            >
                              <Eye className="size-4" aria-hidden="true" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent side="top">{labels.preview}</TooltipContent>
                        </Tooltip>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="text-primary hover:bg-primary/10 hover:text-primary"
                              aria-label={`${labels.download}: ${snapshot.reportName}`}
                              disabled={
                                snapshot.status !== 'completed' || !canDownload || busyAction !== null
                              }
                              onClick={() => void handleSingleDownload(snapshot)}
                            >
                              <Download className="size-4" aria-hidden="true" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent side="top">{labels.download}</TooltipContent>
                        </Tooltip>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="text-primary hover:bg-primary/10 hover:text-primary"
                              aria-label={`${labels.bulkEmail}: ${snapshot.reportName}`}
                              disabled={
                                snapshot.status !== 'completed' ||
                                !email ||
                                !canDownload ||
                                busyAction !== null
                              }
                              onClick={() => void handleSingleEmail(snapshot)}
                            >
                              <Mail className="size-4" aria-hidden="true" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent side="top">
                            {email ? labels.emailRecipient(email) : labels.bulkEmail}
                          </TooltipContent>
                        </Tooltip>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                              aria-label={`${labels.remove}: ${snapshot.reportName}`}
                              disabled={!canDelete || busyAction !== null}
                              onClick={() => setDeleteTarget([snapshot])}
                            >
                              <Trash2 className="size-4" aria-hidden="true" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent side="top">{labels.remove}</TooltipContent>
                        </Tooltip>
                      </>
                    )
                  }
                >
                  <div className="flex flex-col gap-3">
                    {snapshot.status === 'failed' && snapshot.errorMessage && (
                      <p className="text-xs text-destructive">
                        {labels.failureDetails}: {snapshot.errorMessage}
                      </p>
                    )}
                    {isExpanded && renderSummary ? renderSummary(snapshot) : null}
                  </div>
                </ExpandableListItem>
              );
            })}
          </div>
        </div>
      )}

      {footer}

      <ReportFilePreviewDialog
        snapshot={previewing}
        labels={labels.previewDialog}
        onDownload={handleSingleDownload}
        downloadDisabled={!canDownload}
        onClose={() => setPreviewing(null)}
      />
      <ConfirmModal
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open && busyAction === null) setDeleteTarget(null);
        }}
        intent={ConfirmModalIntent.Delete}
        title={labels.deleteTitle}
        description={deleteTarget ? labels.bulkDeleteDescription(deleteTarget.length) : undefined}
        confirmText={labels.remove}
        onConfirm={handleDeleteConfirm}
      />
    </div>
  );
}
