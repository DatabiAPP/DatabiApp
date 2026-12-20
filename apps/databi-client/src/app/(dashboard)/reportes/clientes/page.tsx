'use client';

import { Users } from 'lucide-react';
import ReportViewer from '@/components/reports/ReportViewer';
import { runInvoiceReport } from '@/api/reportServices';
import { buildClientReportValidator } from '@/app/validators/clientReportValidation';
import { reportsSchema } from '@/config/reportsSchema';
import { getLocaleTexts } from '@/i18n';

export default function ClientReportsPage() {
  const locale = getLocaleTexts();
  const texts = locale.pages.clientReports;

  return (
    <ReportViewer
      labels={texts}
      reportAliases={texts.reportAliases}
      commonLabels={{
        ...locale.common,
        boolTrue: locale.pages.dataViewer.boolTrue,
        boolFalse: locale.pages.dataViewer.boolFalse,
      }}
      icon={Users}
      idPrefix="client-report"
      createValidator={buildClientReportValidator}
      runReport={runInvoiceReport}
      allowedReportKeys={reportsSchema.clients.reportKeys}
    />
  );
}
