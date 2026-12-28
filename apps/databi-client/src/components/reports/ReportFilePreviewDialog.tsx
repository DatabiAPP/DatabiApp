'use client';

import { useEffect, useRef, useState } from 'react';
import { Eye, Info, Maximize2, ZoomIn, ZoomOut } from 'lucide-react';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import ModalFooter from '@/components/appModals/ModalFooter';
import { TableState } from '@/components/tableState';
import ReportDialogContent from './ReportDialogContent';
import { Spinner } from '@/components/ui/spinner';
import { downloadReportSnapshot, type ReportSnapshot } from '@/api/reportServices';
import { ApiError } from '@/api/apiClient';
import { getLocaleTexts } from '@/i18n';
import { toSentenceCase } from '@/lib/utils';

// Cuántas filas se dibujan por hoja. El archivo completo se obtiene con "Descargar".
const MAX_PREVIEW_ROWS = 200;
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 2.5;
const ZOOM_STEP = 0.25;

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
  | { kind: 'pdf'; data: Uint8Array }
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

function PdfCanvasViewer({
  data,
  errorLabel,
  loadingLabel,
}: {
  data: Uint8Array;
  errorLabel: string;
  loadingLabel: string;
}) {
  const reportTexts = getLocaleTexts().pages.clientReports;
  const containerRef = useRef<HTMLDivElement>(null);
  const pagesRef = useRef<HTMLDivElement>(null);
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [containerWidth, setContainerWidth] = useState(0);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    let cancelled = false;
    let activeTask: { destroy: () => Promise<void> } | null = null;
    setPdfDoc(null);
    setLoadError(null);
    setZoom(1);

    import('pdfjs-dist')
      .then(async (pdfjs) => {
        if (cancelled) return;
        pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
        const loadingTask = pdfjs.getDocument({ data: data.slice() });
        activeTask = loadingTask;
        const loaded = await loadingTask.promise;
        if (cancelled) {
          await loadingTask.destroy();
          return;
        }
        setPdfDoc(loaded);
      })
      .catch(() => {
        if (!cancelled) setLoadError(errorLabel);
      });

    return () => {
      cancelled = true;
      if (activeTask) void activeTask.destroy();
    };
  }, [data, errorLabel]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      const next = Math.max(0, Math.floor(el.clientWidth - 24));
      setContainerWidth((current) => (Math.abs(current - next) > 2 ? next : current));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    let resizeTimer: ReturnType<typeof setTimeout> | undefined;
    const debouncedMeasure = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(measure, 150);
    };
    const observer = new ResizeObserver(debouncedMeasure);
    observer.observe(el);
    return () => {
      clearTimeout(resizeTimer);
      observer.disconnect();
    };
  }, [pdfDoc]);

  useEffect(() => {
    const host = pagesRef.current;
    const scrollContainer = containerRef.current;
    if (!pdfDoc || !host || containerWidth <= 0) return;
    let cancelled = false;
    const activeTasks = new Map<number, RenderTask>();
    const renderedPages = new Set<number>();
    const outputScale = Math.min(window.devicePixelRatio || 1, 2);
    let observer: IntersectionObserver | null = null;

    const renderPage = async (pageNumber: number, wrapper: HTMLDivElement) => {
      if (cancelled || renderedPages.has(pageNumber) || activeTasks.has(pageNumber)) return;
      renderedPages.add(pageNumber);
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;
        const baseViewport = page.getViewport({ scale: 1 });
        const targetScale = (containerWidth / baseViewport.width) * zoom;
        const viewport = page.getViewport({ scale: targetScale });

        wrapper.style.width = `${Math.floor(viewport.width)}px`;
        wrapper.style.height = `${Math.floor(viewport.height)}px`;

        const canvas = document.createElement('canvas');
        canvas.width = Math.floor(viewport.width * outputScale);
        canvas.height = Math.floor(viewport.height * outputScale);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        canvas.className = 'block size-full rounded-sm border border-border bg-white shadow-sm';
        wrapper.replaceChildren(canvas);

        const context = canvas.getContext('2d');
        if (!context) return;
        const task = page.render({
          canvas,
          canvasContext: context,
          viewport,
          transform: outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : undefined,
        });
        activeTasks.set(pageNumber, task);
        await task.promise;
      } catch {
        // Cancelación normal durante resize/zoom/unmount.
        renderedPages.delete(pageNumber);
      } finally {
        activeTasks.delete(pageNumber);
      }
    };

    const setupPlaceholders = async () => {
      host.innerHTML = '';
      // Measure page 1 as the default placeholder aspect ratio for unvisited pages.
      const firstPage = await pdfDoc.getPage(1);
      if (cancelled) return;
      const baseViewport = firstPage.getViewport({ scale: 1 });
      const defaultScale = (containerWidth / baseViewport.width) * zoom;
      const defaultViewport = firstPage.getViewport({ scale: defaultScale });
      const placeholderWidth = `${Math.floor(defaultViewport.width)}px`;
      const placeholderHeight = `${Math.floor(defaultViewport.height)}px`;

      const wrappers: HTMLDivElement[] = [];
      for (let pageNumber = 1; pageNumber <= pdfDoc.numPages; pageNumber += 1) {
        const wrapper = document.createElement('div');
        wrapper.dataset.pageNumber = String(pageNumber);
        wrapper.style.width = placeholderWidth;
        wrapper.style.height = placeholderHeight;
        wrapper.className = 'shrink-0 rounded-sm border border-border bg-white shadow-sm';
        host.appendChild(wrapper);
        wrappers.push(wrapper);
      }

      if (typeof IntersectionObserver === 'undefined') {
        for (let i = 0; i < wrappers.length; i += 1) {
          await renderPage(i + 1, wrappers[i]);
        }
        return;
      }

      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            const wrapper = entry.target as HTMLDivElement;
            const pageNumber = Number(wrapper.dataset.pageNumber);
            if (pageNumber > 0) void renderPage(pageNumber, wrapper);
          }
        },
        { root: scrollContainer, rootMargin: '600px 0px' }
      );
      for (const wrapper of wrappers) {
        observer.observe(wrapper);
      }
    };

    setupPlaceholders().catch(() => {
      // Cancelación normal durante resize/zoom/unmount.
    });

    return () => {
      cancelled = true;
      observer?.disconnect();
      for (const task of activeTasks.values()) {
        try {
          task.cancel();
        } catch {
          // Ignorar si ya finalizó.
        }
      }
      activeTasks.clear();
    };
  }, [containerWidth, pdfDoc, zoom]);

  if (loadError) {
    return (
      <p className="p-6 text-sm text-destructive" role="alert">
        {loadError}
      </p>
    );
  }

  if (!pdfDoc) {
    return (
      <TableState
        icon={<Spinner className="size-8 text-muted-foreground" />}
        text={loadingLabel}
        className="min-h-0 flex-1"
      />
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border bg-muted/30 px-3 py-1.5 text-xs text-muted-foreground">
        <span className="tabular-nums">{reportTexts.reportFilePreviewPages(pdfDoc.numPages)}</span>
        <div className="flex items-center gap-1">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-7"
                aria-label={reportTexts.reportFilePreviewZoomOut}
                disabled={zoom <= MIN_ZOOM}
                onClick={() => setZoom((current) => Math.max(MIN_ZOOM, Number((current - ZOOM_STEP).toFixed(2))))}
              >
                <ZoomOut className="size-3.5" aria-hidden="true" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="top">{reportTexts.reportFilePreviewZoomOut}</TooltipContent>
          </Tooltip>
          <span className="min-w-11 text-center tabular-nums text-foreground">
            {Math.round(zoom * 100)}%
          </span>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-7"
                aria-label={reportTexts.reportFilePreviewZoomIn}
                disabled={zoom >= MAX_ZOOM}
                onClick={() => setZoom((current) => Math.min(MAX_ZOOM, Number((current + ZOOM_STEP).toFixed(2))))}
              >
                <ZoomIn className="size-3.5" aria-hidden="true" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="top">{reportTexts.reportFilePreviewZoomIn}</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-7"
                aria-label={reportTexts.reportFilePreviewFitWidth}
                disabled={zoom === 1}
                onClick={() => setZoom(1)}
              >
                <Maximize2 className="size-3.5" aria-hidden="true" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="top">{reportTexts.reportFilePreviewFitWidth}</TooltipContent>
          </Tooltip>
        </div>
      </div>
      <div
        ref={containerRef}
        className="min-h-0 flex-1 overflow-auto overscroll-contain bg-muted/20 p-3"
      >
        <div ref={pagesRef} className="mx-auto flex w-fit min-w-full flex-col items-center gap-3" />
      </div>
    </div>
  );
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
  const snapshotId = snapshot?.id;
  const snapshotFormat = snapshot?.format;

  useEffect(() => {
    if (!snapshotId || downloadDisabled) {
      setContent(null);
      setFailure(null);
      setActiveSheet(0);
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    setContent(null);
    setFailure(null);
    setActiveSheet(0);

    downloadReportSnapshot(snapshotId, controller.signal, 'preview')
      .then(async (blob) => {
        if (cancelled) return;
        if (snapshotFormat === 'pdf') {
          const bytes = new Uint8Array(await blob.arrayBuffer());
          if (!cancelled) setContent({ kind: 'pdf', data: bytes });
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
    };
  }, [snapshotId, snapshotFormat, labels.error, downloadDisabled]);

  const sheet = content?.kind === 'xlsx' ? content.sheets[activeSheet] : undefined;
  const truncatedMessage =
    sheet && sheet.totalRows > MAX_PREVIEW_ROWS
      ? labels.truncated(MAX_PREVIEW_ROWS, sheet.totalRows)
      : null;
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
        descriptionAction={
          truncatedMessage ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label={truncatedMessage}
                  className="inline-flex size-6 shrink-0 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Info className="size-4" aria-hidden="true" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="left" className="max-w-xs whitespace-normal">
                <p>{truncatedMessage}</p>
              </TooltipContent>
            </Tooltip>
          ) : undefined
        }
        icon={Eye}
        className="h-[90vh] sm:max-w-7xl"
        bodyClassName="overflow-hidden"
        footer={
          <ModalFooter
            secondaryText={labels.close}
            onSecondary={onClose}
            primaryText={labels.download}
            onPrimary={() => void handleDownload()}
            primaryLoading={downloading}
            primaryDisabled={!snapshot || downloadDisabled}
          />
        }
      >
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-border bg-card">
          {failure ? (
            <p className="p-6 text-sm text-destructive" role="alert">
              {failure}
            </p>
          ) : !content ? (
            <TableState
              icon={<Spinner className="size-8 text-muted-foreground" />}
              text={labels.loading}
              className="min-h-0 flex-1"
            />
          ) : content.kind === 'pdf' ? (
            <PdfCanvasViewer
              data={content.data}
              errorLabel={labels.error}
              loadingLabel={labels.loading}
            />
          ) : (
            <div className="flex min-h-0 flex-1 flex-col">
              {content.sheets.length > 1 && (
                <div className="flex shrink-0 gap-1 overflow-x-auto border-b border-border p-2" role="tablist">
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
                <div className="min-h-0 flex-1 overflow-auto">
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
              )}
            </div>
          )}
        </div>
      </ReportDialogContent>
    </Dialog>
  );
}
