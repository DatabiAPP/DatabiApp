'use client';

import { useState } from 'react';
import { FileDown, FileSpreadsheet, Printer } from 'lucide-react';
import { toast } from 'sonner';
import { ActionButton } from '@/components/ui/action-button';
import {
  exportReportToExcel,
  exportReportToPdf,
  type ReportExportSection,
} from '@/components/reports/export';

interface ReportExportActionsProps {
  sections: ReportExportSection[];
  loadSections: () => Promise<ReportExportSection[]>;
  onPrint: () => Promise<void>;
  fileName: string;
  excelLabel: string;
  pdfLabel: string;
  printLabel: string;
  errorMessage: string;
}

type ExportFormat = 'excel' | 'pdf' | 'print';

export default function ReportExportActions({
  sections,
  loadSections,
  onPrint,
  fileName,
  excelLabel,
  pdfLabel,
  printLabel,
  errorMessage,
}: ReportExportActionsProps) {
  const [activeFormat, setActiveFormat] = useState<ExportFormat | null>(null);

  if (sections.length === 0 || sections.every((section) => section.rows.length === 0)) {
    return null;
  }

  const handleExport = async (format: ExportFormat) => {
    setActiveFormat(format);
    try {
      const exportSections = await loadSections();
      const options = { fileName, sections: exportSections };
      if (format === 'excel') {
        exportReportToExcel({ ...options, fileName: `${fileName}.xlsx` });
      } else {
        exportReportToPdf({ ...options, fileName: `${fileName}.pdf` });
      }
    } catch {
      toast.error(errorMessage);
    } finally {
      setActiveFormat(null);
    }
  };

  const handlePrint = async () => {
    setActiveFormat('print');
    try {
      await onPrint();
    } catch {
      toast.error(errorMessage);
    } finally {
      setActiveFormat(null);
    }
  };

  return (
    <div className="flex flex-wrap justify-end gap-2" data-print-hidden="true">
      <ActionButton
        variant="outline"
        icon={<FileSpreadsheet />}
        onClick={() => handleExport('excel')}
        disabled={activeFormat !== null}
        loading={activeFormat === 'excel'}
      >
        {excelLabel}
      </ActionButton>
      <ActionButton
        variant="outline"
        icon={<FileDown />}
        onClick={() => handleExport('pdf')}
        disabled={activeFormat !== null}
        loading={activeFormat === 'pdf'}
      >
        {pdfLabel}
      </ActionButton>
      <ActionButton
        variant="outline"
        icon={<Printer />}
        onClick={handlePrint}
        disabled={activeFormat !== null}
        loading={activeFormat === 'print'}
      >
        {printLabel}
      </ActionButton>
    </div>
  );
}
