'use client';

import { memo, useCallback, useMemo, useState, type ReactNode } from 'react';
import { FileInput, FileText, Files, Trash2 } from 'lucide-react';
import type { ReportTemplate } from '@/api/reportServices';
import SearchableListModalContent from '@/components/appModals/SearchableListModalContent';
import { ExpandableListItem } from '@/components/expandableListItem';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

type TemplateSummaryData = Pick<ReportTemplate, 'reportKey' | 'filters' | 'externalDbId' | 'visibleColumns'>;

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
}

interface TemplateRowProps {
  id: string;
  template: ReportTemplate;
  reportName: string;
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
  idPrefix: string;
  clearSearchLabel: string;
  labels: TemplateListLabels;
  getReportName: (reportKey: string) => string;
  renderSummary: (template: TemplateSummaryData) => ReactNode;
  onLoad: (template: ReportTemplate) => void;
  onDelete: (template: ReportTemplate) => void;
}

export default function ReportTemplatesList({
  open,
  onOpenChange,
  templates,
  loading,
  idPrefix,
  clearSearchLabel,
  labels,
  getReportName,
  renderSummary,
  onLoad,
  onDelete,
}: ReportTemplatesListProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedTemplateId, setExpandedTemplateId] = useState<string | null>(null);
  const visibleTemplates = useMemo(
    () => templates.filter((template) =>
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
        {loading && templates.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">{labels.loading}</p>
        ) : visibleTemplates.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">
            {templates.length === 0 ? labels.noTemplates : labels.noMatchingTemplates}
          </p>
        ) : (
          <div className="flex flex-col gap-2">
            {visibleTemplates.map((template) => (
              <TemplateRow
                key={template.id}
                id={`${idPrefix}-template-${template.id}`}
                template={template}
                reportName={getReportName(template.reportKey)}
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