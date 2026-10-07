'use client';

import { Users } from 'lucide-react';
import ReportViewer from '@/components/reports/ReportViewer';
import { exportInvoiceReport } from '@/api/reportServices';
import { buildClientReportValidator } from '@/app/validators/clientReportValidation';
import { getLocaleTexts } from '@/i18n';

export default function ClientReportsPage() {
  const locale = getLocaleTexts();
  const texts = locale.pages.clientReports;

  return (
    <ReportViewer
      labels={{
        title: texts.title,
        description: texts.description,
        selectSource: texts.selectSource,
        sourcePlaceholder: texts.sourcePlaceholder,
        selectReport: texts.selectReport,
        reportPlaceholder: texts.reportPlaceholder,
        selectFilters: texts.selectFilters,
        currency: texts.currency,
        allCurrencies: texts.allCurrencies,
        searchPlaceholder: texts.searchPlaceholder,
        startDate: texts.startDate,
        endDate: texts.endDate,
        datePreset: texts.datePreset,
        datePresetPlaceholder: texts.datePresetPlaceholder,
        datePresetClear: texts.datePresetClear,
        customPeriod: texts.customPeriod,
        datePresets: texts.datePresets,
        advancedFilters: texts.advancedFilters,
        advancedFiltersDescription: texts.advancedFiltersDescription,
        timeFiltersTitle: texts.timeFiltersTitle,
        timeFiltersDescription: texts.timeFiltersDescription,
        groupingTitle: texts.groupingTitle,
        groupingDescription: texts.groupingDescription,
        pivotBy: texts.pivotBy,
        pivotDescription: texts.pivotDescription,
        pivotNone: texts.pivotNone,
        pivotAggregation: texts.pivotAggregation,
        pivotAggregations: texts.pivotAggregations,
        pivotRowMode: texts.pivotRowMode,
        pivotRowModes: texts.pivotRowModes,
        filtersTitle: texts.filtersTitle,
        filtersDescription: texts.filtersDescription,
        filterOperatorPlaceholder: texts.filterOperatorPlaceholder,
        dateInputPlaceholder: texts.dateInputPlaceholder,
        secondFilterValuePlaceholder: texts.secondFilterValuePlaceholder,
        sortAscending: texts.sortAscending,
        sortDescending: texts.sortDescending,
        addGrouping: texts.addGrouping,
        addFilter: texts.addFilter,
        filterOperators: texts.filterOperators,
        remove: texts.remove,
        close: texts.close,
        clearFilters: texts.clearFilters,
        export: texts.export,
        comparison: texts.comparison,
        comparisonByRows: texts.comparisonByRows,
        comparisonTotals: texts.comparisonTotals,
        comparePreviousYear: texts.comparePreviousYear,
        comparePreviousYearDescription: texts.comparePreviousYearDescription,
        currentPeriod: texts.currentPeriod,
        previousPeriod: texts.previousPeriod,
        change: texts.change,
        changePercent: texts.changePercent,
        downloadExcel: texts.downloadExcel,
        downloadPdf: texts.downloadPdf,
        printReport: texts.printReport,
        downloadError: texts.downloadError,
        groupBy: texts.groupBy,
        groupTotal: texts.groupTotal,
        emptyGroup: texts.emptyGroup,
        noGrouping: texts.noGrouping,
        filterValuePlaceholder: texts.filterValuePlaceholder,
        loading: texts.loading,
        noResults: texts.noResults,
        initialState: texts.initialState,
        noEligibleSources: texts.noEligibleSources,
        pagination: texts.pagination,
        saveTemplate: texts.saveTemplate,
        saveTemplateTitle: texts.saveTemplateTitle,
        saveTemplateDescription: texts.saveTemplateDescription,
        templateName: texts.templateName,
        templateNamePlaceholder: texts.templateNamePlaceholder,
        templateSaved: texts.templateSaved,
        savedConfiguration: texts.savedConfiguration,
        savedReport: texts.savedReport,
        savedDateRange: texts.savedDateRange,
        savedCurrency: texts.savedCurrency,
        savedSearch: texts.savedSearch,
        savedGrouping: texts.savedGrouping,
        savedPivot: texts.savedPivot,
        savedComparison: texts.savedComparison,
        savedAdvancedFilters: texts.savedAdvancedFilters,
        notConfigured: texts.notConfigured,
        templates: texts.templates,
        noTemplates: texts.noTemplates,
        loadTemplate: texts.loadTemplate,
        deleteTemplate: texts.deleteTemplate,
        templateLoaded: texts.templateLoaded,
        templateDeleted: texts.templateDeleted,
        templateDeleteError: texts.templateDeleteError,
        overwriteTemplate: texts.overwriteTemplate,
        loadTemplateTitle: texts.loadTemplateTitle,
        loadTemplateDescription: texts.loadTemplateDescription,
        confirmLoadTemplate: texts.confirmLoadTemplate,
        deleteTemplateTitle: texts.deleteTemplateTitle,
        deleteTemplateDescription: texts.deleteTemplateDescription,
        confirmDeleteTemplate: texts.confirmDeleteTemplate,
        duplicateTemplateTitle: texts.duplicateTemplateTitle,
        duplicateTemplateDescription: texts.duplicateTemplateDescription,
        saveAnyway: texts.saveAnyway,
      }}
      reportAliases={texts.reportAliases}
      commonLabels={{
        search: locale.common.search,
        previous: locale.common.previous,
        next: locale.common.next,
        cancel: locale.common.cancel,
        boolTrue: locale.pages.dataViewer.boolTrue,
        boolFalse: locale.pages.dataViewer.boolFalse,
        ariaLabels: {
          clearSearch: locale.common.ariaLabels.clearSearch,
          goToPage: locale.common.ariaLabels.goToPage,
          sortAscending: locale.common.ariaLabels.sortAscending,
          sortDescending: locale.common.ariaLabels.sortDescending,
          sortUnsorted: locale.common.ariaLabels.sortUnsorted,
        },
      }}
      icon={Users}
      idPrefix="client-report"
      createValidator={buildClientReportValidator}
      exportReport={exportInvoiceReport}
    />
  );
}
