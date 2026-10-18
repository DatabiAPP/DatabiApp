'use client';

import React from 'react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { SubseccionTitleGroup } from '@/components/seccionTitleGroups';
import type { NormalizedDataSource } from '@/store/dataSourceSlice';
import type { ReportDefinition } from '@/api/reportServices';

interface ReportSelectorProps {
  dataSources: NormalizedDataSource[];
  selectedSourceId: string;
  selectedReportKey: string;
  reports: ReportDefinition[];
  labels: {
    selectSource: string;
    sourcePlaceholder: string;
    selectReport: string;
    reportPlaceholder: string;
  };
  onSourceChange: (sourceId: string) => void;
  onReportChange: (reportKey: string) => void;
  disabled?: boolean;
}

function ReportSelector({
  dataSources,
  selectedSourceId,
  selectedReportKey,
  reports,
  labels,
  onSourceChange,
  onReportChange,
  disabled = false,
}: ReportSelectorProps) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row">
      <div className="flex-1">
        <SubseccionTitleGroup title={labels.selectSource} ordinal={1} />
        <Select value={selectedSourceId} onValueChange={onSourceChange} disabled={disabled}>
          <SelectTrigger className="w-full" aria-label={labels.selectSource}>
            <SelectValue placeholder={labels.sourcePlaceholder} />
          </SelectTrigger>
          <SelectContent>
            {dataSources.map((source) => (
              <SelectItem key={source.id} value={source.id}>
                {source.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex-1">
        <SubseccionTitleGroup title={labels.selectReport} ordinal={2} />
        <Select
          key={selectedSourceId || 'no-source'}
          value={selectedReportKey}
          onValueChange={onReportChange}
          disabled={disabled || !selectedSourceId || reports.length === 0}
        >
          <SelectTrigger className="w-full" aria-label={labels.selectReport}>
            <SelectValue placeholder={labels.reportPlaceholder} />
          </SelectTrigger>
          <SelectContent>
            {reports.map((report) => (
              <SelectItem key={report.key} value={report.key}>
                {report.name ?? report.key}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}

export default React.memo(ReportSelector);
