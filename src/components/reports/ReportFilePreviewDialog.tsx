'use client';

import { useEffect, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/spinner';
import { downloadReportSnapshot, type ReportSnapshot } from '@/api/reportServices';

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
  onDownload: (snapshot: ReportSnapshot) => void;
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
  onDownload,
  onClose,
}: ReportFilePreviewDialogProps) {
  const [content, setContent] = useState<PreviewContent | null>(null);
  const [failed, setFailed] = useState(false);
  const [activeSheet, setActiveSheet] = useState(0);
  const urlRef = useRef<string | null>(null);

  useEffect(() => {
    if (!snapshot) return;
    let cancelled = false;
    setContent(null);
    setFailed(false);
    setActiveSheet(0);

    downloadReportSnapshot(snapshot.id)
      .then(async (blob) => {
        if (cancelled) return;
        if (snapshot.format === 'pdf') {
          const url = URL.createObjectURL(blob);
          urlRef.current = url;
          setContent({ kind: 'pdf', url });
        } else {
          setContent({ kind: 'xlsx', sheets: await readWorkbook(blob) });
        }
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });

    return () => {
      cancelled = true;
      if (urlRef.current) {
        URL.revokeObjectURL(urlRef.current);
        urlRef.current = null;
      }
    };
  }, [snapshot]);

  const sheet = content?.kind === 'xlsx' ? content.sheets[activeSheet] : undefined;

  return (
    <Dialog open={snapshot !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[95vh] w-[96vw] flex-col bg-card text-foreground sm:max-w-7xl">
        <DialogHeader>
          <DialogTitle className="truncate">{snapshot?.reportName ?? labels.title}</DialogTitle>
          <DialogDescription>{labels.title}</DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-hidden rounded-md border border-border">
          {failed ? (
            <p className="p-6 text-sm text-destructive" role="alert">
              {labels.error}
            </p>
          ) : !content ? (
            <div className="flex items-center justify-center gap-2 p-10 text-sm text-muted-foreground">
              <Spinner /> {labels.loading}
            </div>
          ) : content.kind === 'pdf' ? (
            <iframe
              title={snapshot?.reportName ?? labels.title}
              src={`${content.url}#view=FitH&navpanes=0`}
              className="h-[78vh] w-full bg-white"
            />
          ) : (
            <div className="flex max-h-[78vh] flex-col">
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
                              {cell}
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

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => snapshot && onDownload(snapshot)}
            disabled={!snapshot}
          >
            <Download className="size-4" aria-hidden="true" />
            {labels.download}
          </Button>
          <Button type="button" onClick={onClose}>
            {labels.close}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
