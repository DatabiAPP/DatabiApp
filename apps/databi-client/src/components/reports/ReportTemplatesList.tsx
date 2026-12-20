'use client';

import { memo, useCallback, useMemo, useState, type ReactNode } from 'react';
import { AlertCircle, FileInput, FileText, Files, SearchX, Trash2 } from 'lucide-react';
import { TableState } from '@/components/tableState';
import { Spinner } from '@/components/ui/spinner';
import type { ReportTemplate } from '@/api/reportServices';
import SearchableListModalContent from '@/components/appModals/SearchableListModalContent';
import { ExpandableListItem } from '@/components/expandableListItem';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

type TemplateSummaryData = Pick<ReportTemplate, 'reportKey' | 'filters' | 'externalDbId'>;

interface TemplateListLabels {
  templates: string;
  viewSavedTemplatesDescription: string;
  templateSearchPlaceholder: string;
  templateSearchLabel: string;
  loading: string;
  noTemplates: string;
  noMatchingTemplates: string;
  loadTemplate: string;
  deleteTemplate: string;
  templateRetry: string;
}

interface TemplateRowProps {
  id: string;
  template: ReportTemplate;
  reportName: string;
  canDelete: boolean;
  expanded: boolean;
  summary: ReactNode;
  labels: Pick<TemplateListLabels, 'loadTemplate' | 'deleteTemplate'>;
  onExpandedChange: (id: string, expanded: boolean) => void;
  onLoad: (template: ReportTemplate) => void;
  onDelete: (template: ReportTemplate) => void;
}

const TemplateRow = memo(function TemplateRow({
  id,
  template,
  reportName,
  canDelete,
  expanded,
  summary,
  labels,
  onExpandedChange,
  onLoad,
  onDelete,
}: TemplateRowProps) {
  return (
    <ExpandableListItem
      id={id}
      title={template.name}
      description={<span className="text-xs text-muted-foreground">{reportName}</span>}
      icon={<FileText className="size-4" aria-hidden="true" />}
      iconStatus="active"
      expanded={expanded}
      onExpandedChange={(nextExpanded) => onExpandedChange(template.id, nextExpanded)}
      actions={
        <>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`${labels.loadTemplate}: ${template.name}`}
                onClick={() => onLoad(template)}
              >
                <FileInput className="size-4 text-[var(--databi-primary)]" aria-hidden="true" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="top">{labels.loadTemplate}</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`${labels.deleteTemplate}: ${template.name}`}
                disabled={!canDelete}
                onClick={() => onDelete(template)}
              >
                <Trash2 className="size-4 text-destructive" aria-hidden="true" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="top">{labels.deleteTemplate}</TooltipContent>
          </Tooltip>
        </>
      }
    >
      {summary}
    </ExpandableListItem>
  );
});

interface ReportTemplatesListProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  templates: ReportTemplate[];
  loading: boolean;
  error?: string | null;
  onRetry?: () => void;
  idPrefix: string;
  clearSearchLabel: string;
  labels: TemplateListLabels;
  getReportName: (reportKey: string) => string;
  renderSummary: (template: TemplateSummaryData) => ReactNode;
  onLoad: (template: ReportTemplate) => void;
  onDelete: (template: ReportTemplate) => void;
  canDelete: boolean;
}

export default function ReportTemplatesList({
  open,
  onOpenChange,
  templates,
  loading,
  error,
  onRetry,
  idPrefix,
  clearSearchLabel,
  labels,
  getReportName,
  renderSummary,
  onLoad,
  onDelete,
  canDelete,
}: ReportTemplatesListProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedTemplateId, setExpandedTemplateId] = useState<string | null>(null);
  const visibleTemplates = useMemo(
    () =>
      templates.filter((template) =>
        template.name.toLocaleLowerCase().includes(searchQuery.trim().toLocaleLowerCase())
      ),
    [searchQuery, templates]
  );
  const summaries = useMemo(
    () => new Map(templates.map((template) => [template.id, renderSummary(template)])),
    [renderSummary, templates]
  );
  const handleExpandedChange = useCallback((id: string, expanded: boolean) => {
    setExpandedTemplateId((current) => {
      if (expanded) return id;
      return current === id ? null : current;
    });
  }, []);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setExpandedTemplateId(null);
      setSearchQuery('');
    }
    onOpenChange(nextOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <SearchableListModalContent
        title={labels.templates}
        icon={Files}
        description={labels.viewSavedTemplatesDescription}
        search={{
          id: `${idPrefix}-template-search`,
          value: searchQuery,
          onChange: setSearchQuery,
          placeholder: labels.templateSearchPlaceholder,
          ariaLabel: labels.templateSearchLabel,
          clearAriaLabel: clearSearchLabel,
        }}
      >
        {error && (
          <div
            role="alert"
            className={`flex flex-col items-center gap-3 p-4 ${templates.length === 0 ? 'min-h-0 flex-1 justify-center' : 'shrink-0'}`}
          >
            <TableState icon={<AlertCircle />} text={error} className="h-auto" />
            {onRetry && (
              <Button variant="outline" onClick={onRetry}>
                {labels.templateRetry}
              </Button>
            )}
          </div>
        )}
        {loading && templates.length === 0 ? (
          <TableState
            icon={<Spinner className="size-8 text-muted-foreground" />}
            text={labels.loading}
            className="min-h-0 flex-1"
          />
        ) : error && templates.length === 0 ? null : visibleTemplates.length === 0 ? (
          <TableState
            icon={templates.length === 0 ? <Files /> : <SearchX />}
            text={templates.length === 0 ? labels.noTemplates : labels.noMatchingTemplates}
            className="min-h-0 flex-1"
          />
        ) : (
          <div className="flex flex-col gap-2">
            {visibleTemplates.map((template) => (
              <TemplateRow
                key={template.id}
                id={`${idPrefix}-template-${template.id}`}
                template={template}
                reportName={getReportName(template.reportKey)}
                canDelete={canDelete}
                expanded={expandedTemplateId === template.id}
                summary={summaries.get(template.id)}
                labels={labels}
                onExpandedChange={handleExpandedChange}
                onLoad={onLoad}
                onDelete={onDelete}
              />
            ))}
          </div>
        )}
      </SearchableListModalContent>
    </Dialog>
  );
}
