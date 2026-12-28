'use client';

import { useState } from 'react';
import { Download, FileDown, FileSpreadsheet, Printer } from 'lucide-react';
import { toast } from 'sonner';
import { ActionButton } from '@/components/ui/action-button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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
  exportLabel: string;
  errorMessage: string;
  disabled?: boolean;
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
  exportLabel,
  errorMessage,
  disabled = false,
}: ReportExportActionsProps) {
  const [activeFormat, setActiveFormat] = useState<ExportFormat | null>(null);
  const hasExportableSections = sections.some((section) => section.rows.length > 0);

  const handleExport = async (format: ExportFormat) => {
    setActiveFormat(format);
    try {
      const exportSections = await loadSections();
      const options = { fileName, sections: exportSections };
      if (format === 'excel') {
        await exportReportToExcel({ ...options, fileName: `${fileName}.xlsx` });
      } else {
        await exportReportToPdf({ ...options, fileName: `${fileName}.pdf` });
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

  const menuContent = (align: 'start' | 'end') => (
    <DropdownMenuContent align={align}>
      <DropdownMenuItem onSelect={() => void handleExport('excel')}>
        <FileSpreadsheet />
        {excelLabel}
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={() => void handleExport('pdf')}>
        <FileDown />
        {pdfLabel}
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={() => void handlePrint()}>
        <Printer />
        {printLabel}
      </DropdownMenuItem>
    </DropdownMenuContent>
  );

  return (
    <div data-print-hidden="true">
      <div className="hidden md:block">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <ActionButton
              variant="primary"
              icon={<Download />}
              disabled={disabled || activeFormat !== null || !hasExportableSections}
              loading={activeFormat !== null}
            >
              {exportLabel}
            </ActionButton>
          </DropdownMenuTrigger>
          {menuContent('end')}
        </DropdownMenu>
      </div>
      <div className="md:hidden">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <ActionButton
              variant="primary"
              shape="circle"
              className="fixed bottom-6 right-6 shadow-lg"
              icon={<Download />}
              aria-label={exportLabel}
              disabled={disabled || activeFormat !== null || !hasExportableSections}
            />
          </DropdownMenuTrigger>
          {menuContent('end')}
        </DropdownMenu>
      </div>
    </div>
  );
}
