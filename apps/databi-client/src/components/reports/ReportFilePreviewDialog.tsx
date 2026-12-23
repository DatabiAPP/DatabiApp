'use client';

import { useEffect, useRef, useState } from 'react';
import { Download, Eye } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
} from '@/components/ui/dialog';
import ModalFooter from '@/components/appModals/ModalFooter';
import ReportDialogContent from './ReportDialogContent';
import { Spinner } from '@/components/ui/spinner';
import { downloadReportSnapshot, type ReportSnapshot } from '@/api/reportServices';
import { ApiError } from '@/api/apiClient';
import { toSentenceCase } from '@/lib/utils';

// Cuántas filas se dibujan por hoja. El archivo completo se obtiene con "Descargar".
const MAX_PREVIEW_ROWS = 200;

export interface ReportFilePreviewLabels {
  title: string;
  loading: string;
  error: string;
  empty: string;
  truncated: (shown: number, total: number) => string;
  download: string;
  close: string;
}

interface ReportFilePreviewDialogProps {
  snapshot: ReportSnapshot | null;
  labels: ReportFilePreviewLabels;
  downloadDisabled?: boolean;
  onDownload: (snapshot: ReportSnapshot) => Promise<void>;
  onClose: () => void;
}

interface SheetPreview {
  name: string;
  rows: string[][];
  totalRows: number;
}

type PreviewContent =
  | { kind: 'pdf'; url: string }
  | { kind: 'xlsx'; sheets: SheetPreview[] };

async function readWorkbook(blob: Blob): Promise<SheetPreview[]> {
  // SheetJS pesa bastante: solo se descarga cuando alguien previsualiza un Excel.
  const XLSX = await import('xlsx');
  const workbook = XLSX.read(await blob.arrayBuffer(), { type: 'array' });
  return workbook.SheetNames.map((name) => {
    const all = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[name], {
      header: 1,
      raw: false,
      defval: '',
      blankrows: false,
    });
    return {
      name,
      totalRows: all.length,
      rows: all.slice(0, MAX_PREVIEW_ROWS).map((row) => row.map((cell) => String(cell ?? ''))),
    };
  });
}

export default function ReportFilePreviewDialog({
  snapshot,
  labels,
  downloadDisabled = false,
  onDownload,
  onClose,
}: ReportFilePreviewDialogProps) {
  const [content, setContent] = useState<PreviewContent | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [activeSheet, setActiveSheet] = useState(0);
  const [downloading, setDownloading] = useState(false);
  const urlRef = useRef<string | null>(null);
  const snapshotId = snapshot?.id;
  const snapshotFormat = snapshot?.format;

  useEffect(() => {
    if (!snapshotId || downloadDisabled) return;
    let cancelled = false;
    const controller = new AbortController();
    setContent(null);
    setFailure(null);
    setActiveSheet(0);

    downloadReportSnapshot(snapshotId, controller.signal, 'preview')
      .then(async (blob) => {
        if (cancelled) return;
        if (snapshotFormat === 'pdf') {
          const url = URL.createObjectURL(blob);
          urlRef.current = url;
          setContent({ kind: 'pdf', url });
        } else {
          const sheets = await readWorkbook(blob);
          if (!cancelled) setContent({ kind: 'xlsx', sheets });
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) setFailure(error instanceof ApiError ? error.message : labels.error);
      });

    return () => {
      cancelled = true;
      controller.abort();
      if (urlRef.current) {
        URL.revokeObjectURL(urlRef.current);
        urlRef.current = null;
      }
    };
  }, [snapshotId, snapshotFormat, labels.error, downloadDisabled]);

  const sheet = content?.kind === 'xlsx' ? content.sheets[activeSheet] : undefined;
  const handleDownload = async () => {
    if (!snapshot || downloadDisabled || downloading) return;
    setDownloading(true);
    try {
      await onDownload(snapshot);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Dialog open={snapshot !== null} onOpenChange={(open) => !open && onClose()}>
      <ReportDialogContent
        title={snapshot?.reportName ?? labels.title}
        description={labels.title}
        icon={Eye}
        className="sm:max-w-7xl"
      >

        <div className="min-h-0 flex-1 overflow-hidden rounded-md border border-border">
          {failure ? (
            <p className="p-6 text-sm text-destructive" role="alert">
              {failure}
            </p>
          ) : !content ? (
            <div className="flex items-center justify-center gap-2 p-10 text-sm text-muted-foreground">
              <Spinner /> {labels.loading}
            </div>
          ) : content.kind === 'pdf' ? (
            <iframe
              title={snapshot?.reportName ?? labels.title}
              src={`${content.url}#view=FitH&navpanes=0`}
              className="h-[60vh] w-full bg-white"
            />
          ) : (
            <div className="flex max-h-[60vh] flex-col">
              {content.sheets.length > 1 && (
                <div className="flex gap-1 overflow-x-auto border-b border-border p-2" role="tablist">
                  {content.sheets.map((item, index) => (
                    <Button
                      key={item.name}
                      type="button"
                      role="tab"
                      aria-selected={index === activeSheet}
                      size="sm"
                      variant={index === activeSheet ? 'default' : 'ghost'}
                      onClick={() => setActiveSheet(index)}
                    >
                      {item.name}
                    </Button>
                  ))}
                </div>
              )}
              {!sheet || sheet.rows.length === 0 ? (
                <p className="p-6 text-sm text-muted-foreground">{labels.empty}</p>
              ) : (
                <>
                  <div className="min-h-0 overflow-auto">
                    <table className="w-full border-collapse text-sm">
                      <thead className="sticky top-0 bg-muted">
                        <tr>
                          {sheet.rows[0].map((cell, index) => (
                            <th
                              key={index}
                              className="whitespace-nowrap border-b border-border px-3 py-2 text-left font-semibold"
                            >
                              {toSentenceCase(cell)}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {sheet.rows.slice(1).map((row, rowIndex) => (
                          <tr key={rowIndex} className="border-b border-border last:border-0">
                            {row.map((cell, cellIndex) => (
                              <td key={cellIndex} className="whitespace-nowrap px-3 py-1.5">
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {sheet.totalRows > MAX_PREVIEW_ROWS && (
                    <p className="border-t border-border px-3 py-2 text-xs text-muted-foreground">
                      {labels.truncated(MAX_PREVIEW_ROWS, sheet.totalRows)}
                    </p>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        <ModalFooter
          secondaryText={labels.close}
          onSecondary={onClose}
          primaryText={labels.download}
          primaryIcon={<Download />}
          onPrimary={() => void handleDownload()}
          primaryLoading={downloading}
          primaryDisabled={!snapshot || downloadDisabled}
        />
      </ReportDialogContent>
    </Dialog>
  );
}
