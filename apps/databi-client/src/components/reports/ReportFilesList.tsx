'use client';

import { useEffect, useState } from 'react';
import { Download, Eye, Trash2 } from 'lucide-react';
import { ActionButton } from '@/components/ui/action-button';
import { LoadingState } from '@/components/ui/loading-state';
import { DataPagination } from '@/components/dataPagination';
import type { ReportSnapshot } from '@/api/reportServices';
import ReportFilePreviewDialog, {
  type ReportFilePreviewLabels,
} from '@/components/reports/ReportFilePreviewDialog';
import { toSentenceCase } from '@/lib/utils';

export const REPORT_FILES_PAGE_SIZE = 5;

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
  onDownload: (snapshot: ReportSnapshot) => void;
  onDelete: (snapshot: ReportSnapshot) => void;
}

const dateFormat = new Intl.DateTimeFormat('es-CR', { dateStyle: 'short', timeStyle: 'short' });

export default function ReportFilesList({
  snapshots,
  loading,
  labels,
  canDownload,
  canDelete,
  onDownload,
  onDelete,
}: ReportFilesListProps) {
  const [page, setPage] = useState(1);
  const [previewing, setPreviewing] = useState<ReportSnapshot | null>(null);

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

  return (
    <>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border text-left">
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
                  <ActionButton
                    variant="outline"
                    icon={<Download />}
                    aria-label={`${labels.download}: ${snapshot.reportName}`}
                    title={labels.download}
                    disabled={snapshot.status !== 'completed' || !canDownload}
                    onClick={() => onDownload(snapshot)}
                  />
                  <ActionButton
                    variant="outline"
                    color="danger"
                    icon={<Trash2 />}
                    aria-label={`${labels.remove}: ${snapshot.reportName}`}
                    title={labels.remove}
                    disabled={!canDelete}
                    onClick={() => onDelete(snapshot)}
                  />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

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
        onDownload={onDownload}
        downloadDisabled={!canDownload}
        onClose={() => setPreviewing(null)}
      />
    </>
  );
}
