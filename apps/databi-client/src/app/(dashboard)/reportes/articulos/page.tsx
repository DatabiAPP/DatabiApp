'use client';

import { Package } from 'lucide-react';
import ReportViewer from '@/components/reports/ReportViewer';
import { runInvoiceReport } from '@/api/reportServices';
import { buildClientReportValidator } from '@/app/validators/clientReportValidation';
import { reportsSchema } from '@/config/reportsSchema';
import { getLocaleTexts } from '@/i18n';

export default function ArticleReportsPage() {
  const locale = getLocaleTexts();
  const texts = locale.pages.clientReports;
  const category = locale.pages.reports.availableReports.articles;

  return (
    <ReportViewer
      labels={{
        ...texts,
        title: category.title,
        description: category.description,
        pagination: { ariaLabel: category.paginationAriaLabel },
      }}
      reportAliases={texts.reportAliases}
      commonLabels={{
        ...locale.common,
        boolTrue: locale.pages.dataViewer.boolTrue,
        boolFalse: locale.pages.dataViewer.boolFalse,
      }}
      icon={Package}
      idPrefix="article-report"
      createValidator={buildClientReportValidator}
      runReport={runInvoiceReport}
      allowedReportKeys={reportsSchema.articles.reportKeys}
    />
  );
}
