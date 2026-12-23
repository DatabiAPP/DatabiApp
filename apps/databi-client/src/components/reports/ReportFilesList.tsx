'use client';

import { useEffect, useState } from 'react';
import { Download, Eye, Mail, Trash2 } from 'lucide-react';
import { ActionButton } from '@/components/ui/action-button';
import { LoadingState } from '@/components/ui/loading-state';
import { DataPagination } from '@/components/dataPagination';
import ConfirmModal, { ConfirmModalIntent } from '@/components/appModals/ConfirmModal';
import type { ReportSnapshot } from '@/api/reportServices';
import ReportFilePreviewDialog, {
  type ReportFilePreviewLabels,
} from '@/components/reports/ReportFilePreviewDialog';
import { toSentenceCase } from '@/lib/utils';

export const REPORT_FILES_PAGE_SIZE = 10;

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
  pagination: {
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
  canDownload: boolean;
  canDelete: boolean;
  onDownload: (snapshot: ReportSnapshot) => Promise<void>;
  onBulkDownload: (snapshots: ReportSnapshot[]) => Promise<void>;
  onBulkDelete: (snapshots: ReportSnapshot[]) => Promise<void>;
  onBulkEmail: (snapshots: ReportSnapshot[]) => Promise<void>;
  email?: string;
  selectionScope?: string | null;
}

const dateFormat = new Intl.DateTimeFormat('es-CR', { dateStyle: 'short', timeStyle: 'short' });

export default function ReportFilesList({
  snapshots,
  loading,
  labels,
  canDownload,
  canDelete,
  onDownload,
  onBulkDownload,
  onBulkDelete,
  onBulkEmail,
  email,
  selectionScope,
}: ReportFilesListProps) {
  const [page, setPage] = useState(1);
  const [previewing, setPreviewing] = useState<ReportSnapshot | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ReportSnapshot[] | null>(null);

  useEffect(() => {
    setSelectedIds(new Set());
  }, [selectionScope]);

  const totalPages = Math.max(1, Math.ceil(snapshots.length / REPORT_FILES_PAGE_SIZE));

  // Al eliminar el último archivo de una página (o al cambiar la lista) no se queda en una página vacía.
  useEffect(() => {
    setPage((current) => Math.min(current, totalPages));
  }, [totalPages]);

  // Un archivo nuevo aparece arriba: se vuelve a la primera página para verlo.
  const newestId = snapshots[0]?.id;
  useEffect(() => {
    setPage(1);
  }, [newestId]);

  if (loading && snapshots.length === 0) {
    return <LoadingState label={labels.loading} className="p-4" />;
  }
  if (snapshots.length === 0) {
    return <p className="p-4 text-sm text-muted-foreground">{labels.empty}</p>;
  }

  const start = (page - 1) * REPORT_FILES_PAGE_SIZE;
  const visible = snapshots.slice(start, start + REPORT_FILES_PAGE_SIZE);
  const selected = snapshots.filter((snapshot) => selectedIds.has(snapshot.id));
  const allVisibleSelected = visible.length > 0 && visible.every((snapshot) => selectedIds.has(snapshot.id));
  const toggleSelected = (id: string) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  const toggleVisible = () => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (allVisibleSelected) visible.forEach((snapshot) => next.delete(snapshot.id));
      else visible.forEach((snapshot) => next.add(snapshot.id));
      return next;
    });
  };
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
    if (selected.length === 0) return;
    await runAction(key, () => action(selected));
    setSelectedIds(new Set());
  };
  const handleSingleDownload = (snapshot: ReportSnapshot) =>
    runAction(`download:${snapshot.id}`, () => onDownload(snapshot));
  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    const snapshotsToDelete = deleteTarget;
    await runAction('bulk-delete', () => onBulkDelete(snapshotsToDelete));
    setSelectedIds(new Set());
  };

  return (
    <>
      <div
        className="flex flex-wrap items-center gap-2 border-b border-border p-3"
        aria-label={labels.bulkActions}
      >
        <span className="mr-2 text-sm font-medium">
          {labels.selectedCount?.(selected.length) ?? selected.length}
        </span>
        {email && <span className="text-sm text-muted-foreground">{labels.emailRecipient(email)}</span>}
        <ActionButton
          icon={<Download />}
          aria-label={labels.bulkDownload}
          title={labels.bulkDownload}
          loading={busyAction === 'bulk-download'}
          disabled={selected.length === 0 || busyAction !== null || !canDownload}
          onClick={() => void runBulk('bulk-download', onBulkDownload)}
        />
        <ActionButton
          icon={<Mail />}
          aria-label={labels.bulkEmail}
          title={email ? labels.emailRecipient(email) : labels.bulkEmail}
          loading={busyAction === 'bulk-email'}
          disabled={selected.length === 0 || busyAction !== null || !email || !canDownload}
          onClick={() => void runBulk('bulk-email', onBulkEmail)}
        />
        <ActionButton
          color="danger"
          icon={<Trash2 />}
          aria-label={labels.bulkDelete}
          title={labels.bulkDelete}
          loading={busyAction === 'bulk-delete'}
          disabled={selected.length === 0 || busyAction !== null || !canDelete}
          onClick={() => setDeleteTarget(selected)}
        />
      </div>
      <div className="max-h-[28rem] overflow-auto">
      <table className="w-full text-sm">
        <thead className="sticky top-0 z-10 bg-card">
          <tr className="border-b border-border text-left">
            <th className="w-12 px-4 py-2">
              <input
                type="checkbox"
                checked={allVisibleSelected}
                aria-label={labels.selectAll}
                onChange={toggleVisible}
              />
            </th>
            <th className="px-4 py-2">{toSentenceCase(labels.name)}</th>
            <th className="px-4 py-2">{toSentenceCase(labels.format)}</th>
            <th className="px-4 py-2">{toSentenceCase(labels.date)}</th>
            <th className="px-4 py-2">{toSentenceCase(labels.status)}</th>
            <th className="px-4 py-2">{toSentenceCase(labels.actions)}</th>
          </tr>
        </thead>
        <tbody>
          {visible.map((snapshot) => (
            <tr key={snapshot.id} className="border-b border-border last:border-0">
              <td className="px-4 py-2">
                <input
                  type="checkbox"
                  checked={selectedIds.has(snapshot.id)}
                  aria-label={`${labels.select}: ${snapshot.reportName}`}
                  onChange={() => toggleSelected(snapshot.id)}
                />
              </td>
              <td className="px-4 py-2">{snapshot.reportName}</td>
              <td className="px-4 py-2">
                {snapshot.format === 'xlsx' ? labels.formatExcel : labels.formatPdf}
              </td>
              <td className="px-4 py-2">
                {dateFormat.format(new Date(snapshot.generatedAt ?? snapshot.createdAt))}
              </td>
              <td className="px-4 py-2">
                <span>
                  {snapshot.status === 'pending'
                    ? labels.pending
                    : snapshot.status === 'completed'
                      ? labels.completed
                      : labels.failed}
                </span>
                {snapshot.status === 'failed' && (
                  <p
                    className="mt-1 max-w-xs break-words text-xs text-destructive"
                    title={snapshot.errorMessage ?? labels.failed}
                  >
                    {labels.failureDetails}:{' '}
                    {(snapshot.errorMessage ?? labels.failed).slice(0, 240)}
                  </p>
                )}
              </td>
              <td className="px-4 py-2">
                <div className="flex items-center gap-1">
                  <ActionButton
                    variant="outline"
                    icon={<Eye />}
                    aria-label={`${labels.preview}: ${snapshot.reportName}`}
                    title={labels.preview}
                    disabled={snapshot.status !== 'completed' || !canDownload}
                    onClick={() => setPreviewing(snapshot)}
                  />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>

      {totalPages > 1 && (
        <div className="border-t border-border">
          <DataPagination
            currentPage={page}
            totalPages={totalPages}
            onPageChange={setPage}
            ariaLabel={labels.pagination.ariaLabel}
            previousText={labels.pagination.previousText}
            nextText={labels.pagination.nextText}
            goToPageText={labels.pagination.goToPageText}
          />
        </div>
      )}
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
    </>
  );
}
