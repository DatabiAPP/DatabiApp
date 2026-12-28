#!/usr/bin/env node
/**
 * Mathematical competence verification suite for the `databi-app-guide` skill.
 *
 * Verifies 5 deterministic dimensions + A/B statistical significance calculator:
 *   1. Referential integrity (S_ref), context budget (SKILL.md lines <= 200), & English-only purity (S_en).
 *   2. Real component catalog coverage (C_cat), zero contradictions (S_cons), & mirror parity (S_sync).
 *   3. Confusion matrix (Precision, Recall, F1, Specificity, MCC) on N=40 fixtures (incl. section-addition.tsx).
 *   4. Empirical violation density (rho / KLOC): migrated reference cohort vs. legacy cohort.
 *   5. Governance integration check (AGENTS.md, client constitution, CONTRIBUTING, spec-generator, spec-implementer).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditContent } from './audit-ui-invariants.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SKILL_ROOT = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(SKILL_ROOT, '..', '..', '..');
const MIRROR_ROOT = path.join(REPO_ROOT, '.github', 'skills', 'databi-app-guide');

function walkFiles(dir, predicate = () => true) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  const visit = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) visit(full);
      else if (predicate(full)) out.push(full);
    }
  };
  visit(dir);
  return out;
}

// ---------------------------------------------------------------------------
// 1. Referential Integrity, Context Budget & English-Only Purity (S_en)
// ---------------------------------------------------------------------------
function evalReferentialIntegrityAndLanguage() {
  const mdFiles = walkFiles(SKILL_ROOT, (f) => f.endsWith('.md'));
  const scriptFiles = walkFiles(SKILL_ROOT, (f) => f.endsWith('.mjs') || f.endsWith('.tsx'));
  let totalLinks = 0;
  let validLinks = 0;
  const brokenLinks = [];
  const spanishLeaks = [];

  for (const mdFile of mdFiles) {
    const content = fs.readFileSync(mdFile, 'utf8');
    const dir = path.dirname(mdFile);
    const linkRe = /\[[^\]]+\]\(([^)]+)\)/g;
    let match;
    while ((match = linkRe.exec(content)) !== null) {
      const rawTarget = match[1].trim().replace(/^<|>$/g, '');
      if (/^(https?:|mailto:|#)/.test(rawTarget)) continue;
      const cleanTarget = rawTarget.split('#')[0];
      if (!cleanTarget) continue;
      totalLinks += 1;
      const resolved = path.resolve(dir, cleanTarget);
      if (fs.existsSync(resolved)) {
        validLinks += 1;
      } else {
        brokenLinks.push({
          source: path.relative(REPO_ROOT, mdFile).replaceAll('\\', '/'),
          target: rawTarget,
        });
      }
    }
  }

  // Strip backticked literals, quoted Spanish UI strings, and repo filenames before scanning prose for Spanish leakage
  const spanishProseMarkerRe =
    /\b(para|cuando|siempre|nunca|sobre|desde|hacia|entre|como|donde|porque|cualquier|deben|usar|evitar|mantener|reemplazar|crear|añadir|agregar|aplicar|sin|con|toda|todos|todas|según|solo|además|también|botón|botones|archivo|archivos|prueba|pruebas|plantilla|plantillas|página|páginas|sección|secciones|catálogo|título|subtítulo|encabezado|espaciado|tamaño|ancho|alto|móvil|escritorio|regla|reglas|guía|navegador|herramienta|contraseña|permiso|permisos|empresa|empresas|fuente|fuentes|búsqueda|selección|eliminación|visualización|resumen|código|animación|animaciones|espejo|capa|capas)\b/i;

  for (const file of [...mdFiles, ...scriptFiles]) {
    if (file.endsWith('eval-skill-competence.mjs')) continue; // test script holds fixture literals
    let raw = fs.readFileSync(file, 'utf8');
    // Remove code spans, double-quoted strings, single-quoted strings, URLs/paths, and known repo filenames
    const scrubbed = raw
      .replace(/`[^`]+`/g, ' ')
      .replace(/"[^"\n]*"/g, ' ')
      .replace(/'[^'\n]*'/g, ' ')
      .replace(/\b(?:constitución|requerimientos|validacion)\.md\b/g, ' ')
      .replace(/\b(?:Reportes|Registros de actividad|Listados generales|Gestión de empresas|Configuración avanzada|Parámetros|Fuentes de datos|Usuarios|Roles y permisos|Roles personalizados|Matriz global de permisos|Poblar tabla|Poblar columna específica|Todas las columnas|Columna específica|Plantillas|Archivos de reportes|Columnas y filas|Columnas visibles|Ocultar controles|Moneda de origen|Multimoneda|Vínculos entre monedas|Provincia|Cantón|Distrito|Cliente|Artículos|Más acciones|Vista jerárquica|Subir plantilla con datos|Descargar plantilla Guía|Guardar|Acciones|Cuenta)\b/g, ' ');
    const lines = scrubbed.split(/\r?\n/);
    lines.forEach((line, idx) => {
      if (spanishProseMarkerRe.test(line)) {
        spanishLeaks.push({
          file: path.relative(REPO_ROOT, file).replaceAll('\\', '/'),
          line: idx + 1,
          sample: line.trim().slice(0, 120),
        });
      }
    });
  }

  const skillText = fs.readFileSync(path.join(SKILL_ROOT, 'SKILL.md'), 'utf8');
  const skillLines = skillText.split(/\r?\n/).length;
  const approxTokens = Math.ceil(skillText.length / 4);
  const sRef = totalLinks > 0 ? validLinks / totalLinks : 1;
  const sEn = spanishLeaks.length === 0 ? 1 : 0;

  return {
    totalLinks,
    validLinks,
    brokenLinks,
    sRef,
    sEn,
    spanishLeaks,
    skillLines,
    approxTokens,
    withinLineBudget: skillLines <= 200,
    pass: sRef === 1 && sEn === 1 && skillLines <= 200,
  };
}

// ---------------------------------------------------------------------------
// 2. Catalog Coverage, Zero Contradictions & Mirror Parity
// ---------------------------------------------------------------------------
function evalCatalogConsistencyAndMirror() {
  const skillText = fs.readFileSync(path.join(SKILL_ROOT, 'SKILL.md'), 'utf8');
  const catalogText = fs.readFileSync(path.join(SKILL_ROOT, 'references', 'components-catalog.md'), 'utf8');
  const combined = `${skillText}\n${catalogText}`;

  const expectedSymbols = [
    'ActionButton', 'Button', 'Switch', 'Checkbox', 'Select', 'DatePicker',
    'Input', 'Textarea', 'Label', 'Tabs', 'ToggleGroup', 'Alert', 'Badge',
    'Skeleton', 'SkeletonTransition', 'LoadingState', 'Spinner', 'Dialog',
    'DropdownMenu', 'Popover', 'Tooltip', 'Card', 'Separator',
    'SearchableListModalContent', 'StandardModalContent', 'ReportDialogContent', 'ConfirmModal', 'ModalFooter',
    'ConfigurationSummaryGrid', 'StepWrapper', 'DetailField', 'ColumnVisibilityModal',
    'ColumnSelectionChecklist', 'ReportFilePreviewDialog', 'RolePermissionGroups', 'SeccionTitleGroup',
    'SubseccionTitleGroup', 'EntityListCard', 'EntityStatusBar', 'ExpandableListItem', 'TruncatedTooltipText',
    'SelectionBulkBar', 'SelectionActionButtons', 'TagValueList', 'SortDirectionValue',
    'ActivityResourceLabel', 'StatItem', 'ReportControls', 'ReportControlsToggle',
    'SearchInput', 'FilterSelect', 'SelectOptions', 'CurrencySelector',
    'FieldAddControl', 'NumericInput', 'DataViewer', 'DataTable',
    'DismissibleNotice', 'EmptyState', 'TableState', 'DataPagination',
    'normalizeTypedParameterValue', 'buildReportConfigurationSummary',
    'formatDynamicReportColumnKey', 'AUDITABLE_REPORT_FILTER_KEYS', 'useIsMobile', 'useHasChanges',
  ];

  const missingSymbols = expectedSymbols.filter((sym) => !combined.includes(sym));
  const cCat = (expectedSymbols.length - missingSymbols.length) / expectedSymbols.length;

  const contradictions = [];
  if (/\bsm:max-w-3xl\b/.test(skillText) || /ReportDialogContent.*sm:max-w-3xl/.test(catalogText)) {
    contradictions.push('SKILL.md or catalog recommends obsolete sm:max-w-3xl');
  }
  if (/ModalFooter.*\b40px\b/.test(combined)) {
    contradictions.push('ModalFooter still lists 40px instead of 36px');
  }
  if (/pending roadmap.*Switch/i.test(combined)) {
    contradictions.push('Already-installed shadcn primitives still marked as pending roadmap');
  }
  const sCons = contradictions.length === 0 ? 1 : 0;

  const srcFiles = walkFiles(SKILL_ROOT).map((f) => path.relative(SKILL_ROOT, f).replaceAll('\\', '/'));
  const mirrorFiles = walkFiles(MIRROR_ROOT).map((f) => path.relative(MIRROR_ROOT, f).replaceAll('\\', '/'));
  let syncedCount = 0;
  const mirrorDiffs = [];

  for (const rel of srcFiles) {
    const srcPath = path.join(SKILL_ROOT, rel);
    const dstPath = path.join(MIRROR_ROOT, rel);
    if (!fs.existsSync(dstPath)) {
      mirrorDiffs.push(`Missing in mirror: ${rel}`);
      continue;
    }
    const a = fs.readFileSync(srcPath, 'utf8');
    const b = fs.readFileSync(dstPath, 'utf8');
    if (a === b) syncedCount += 1;
    else mirrorDiffs.push(`Content drift in mirror: ${rel}`);
  }
  for (const rel of mirrorFiles) {
    if (!srcFiles.includes(rel)) mirrorDiffs.push(`Extra stale file in mirror: ${rel}`);
  }
  const totalUnion = new Set([...srcFiles, ...mirrorFiles]).size;
  const sSync = totalUnion > 0 ? syncedCount / totalUnion : 1;

  return {
    expectedCount: expectedSymbols.length,
    missingSymbols,
    cCat,
    contradictions,
    sCons,
    mirrorDiffs,
    sSync,
    pass: cCat === 1 && sCons === 1 && sSync === 1,
  };
}

// ---------------------------------------------------------------------------
// 3. Confusion Matrix (Precision, Recall, F1, Specificity, MCC)
// ---------------------------------------------------------------------------
function evalAuditorConfusionMatrix() {
  const positiveFixtures = [
    { name: 'raw-select', file: 'src/components/Demo.tsx', rule: 'no-native-select', code: 'export const A = () => <select><option>x</option></select>;' },
    { name: 'raw-checkbox', file: 'src/components/Demo.tsx', rule: 'no-native-checkbox', code: 'export const A = () => <input type="checkbox" />;' },
    { name: 'raw-date', file: 'src/components/Demo.tsx', rule: 'no-native-date-input', code: 'export const A = () => <input type="date" />;' },
    { name: 'transition-all-tsx', file: 'src/components/Demo.tsx', rule: 'no-transition-all', code: 'export const A = () => <div className="transition-all" />;' },
    { name: 'transition-all-css', file: 'src/app/globals.css', rule: 'no-transition-all', code: '.x { @apply transition-all; }' },
    { name: 'reduced-motion-001ms', file: 'src/app/globals.css', rule: 'no-001ms-reduced-motion-hack', code: '@media (prefers-reduced-motion: reduce) { * { animation-duration: 0.01ms !important; } }' },
    { name: 'modal-max-w-3xl', file: 'src/components/appModals/DemoModal.tsx', rule: 'modal-standard-width', code: 'export const A = () => <DialogContent className="sm:max-w-3xl"><DialogTitle>T</DialogTitle></DialogContent>;' },
    { name: 'modal-max-w-lg', file: 'src/app/(dashboard)/roles/page.tsx', rule: 'modal-standard-width', code: 'export const A = () => <DialogContent className="sm:max-w-lg"><DialogTitle>T</DialogTitle></DialogContent>;' },
    { name: 'dialog-no-title', file: 'src/components/appModals/DemoModal.tsx', rule: 'dialog-requires-title', code: 'export const A = () => <DialogContent className="sm:max-w-4xl"><div /></DialogContent>;' },
    { name: 'modal-balanced-spacing', file: 'src/components/appModals/DemoModal.tsx', rule: 'modal-header-no-balanced-spacing', code: 'export const A = () => <DialogContent><DialogHeader><DialogTitle>T</DialogTitle><SeccionTitleGroup title="T" balancedSpacing /></DialogHeader></DialogContent>;' },
    { name: 'modal-checklist-no-fill', file: 'src/components/columnVisibility/DemoModal.tsx', rule: 'modal-checklist-fill-height', code: 'export const A = () => <SearchableListModalContent><ColumnSelectionChecklist maxColumns={3} /></SearchableListModalContent>;' },
    { name: 'semibold-label', file: 'src/components/Demo.tsx', rule: 'no-semibold-controls', code: 'export const A = () => <Label className="font-semibold">X</Label>;' },
    { name: 'inline-default-set', file: 'src/components/tableViewer/DataTable.tsx', rule: 'no-inline-default-set', code: 'export function A({ selected = new Set<string>() }) { return selected.size; }' },
    { name: 'oversized-stat-skeleton', file: 'src/app/(dashboard)/inicio/page.tsx', rule: 'statitem-skeleton-size-match', code: 'export const A = () => <span><ListChecks className="size-4" /><Skeleton className="h-4 w-12" /></span>;' },
    { name: 'iframe-pdf-preview', file: 'src/components/reports/ReportFilePreviewDialog.tsx', rule: 'no-iframe-pdf-preview', code: 'export const A = () => <DialogContent><DialogTitle>P</DialogTitle><iframe src="x.pdf" /></DialogContent>;' },
    { name: 'static-tabindex-zero', file: 'src/components/appModals/StepWrapper.tsx', rule: 'no-static-tabindex-zero', code: 'export const A = () => <div tabIndex={0}>step</div>;' },
    { name: 'logger-missing-omit-hidden', file: 'src/components/logActivity/ActivityLogDetail.tsx', rule: 'logger-omit-hidden-columns', code: 'export const A = () => buildReportConfigurationSummary(f, [], l, g, undefined, { omitDefaultRowVisibility: true });' },
    { name: 'ascii-ellipsis-i18n', file: 'apps/databi-client/src/i18n/es.ts', rule: 'use-typographic-ellipsis', code: "export const es = { search: 'Buscar...' };" },
    { name: 'verbose-jsx-copy', file: 'src/components/Demo.tsx', rule: 'no-verbose-action-copy', code: 'export const A = () => <button>Aplicar filtros</button>;' },
    { name: 'modal-flex1-loading-state', file: 'src/components/reports/DemoModal.tsx', rule: 'modal-centered-loading', code: 'export const A = () => <DialogContent className="sm:max-w-4xl"><DialogTitle>T</DialogTitle><LoadingState label="X" className="min-h-0 flex-1 p-4" /></DialogContent>;' },
    { name: 'modal-max-w-5xl', file: 'src/components/appModals/DemoModal.tsx', rule: 'modal-standard-width', code: 'export const A = () => <DialogContent className="sm:max-w-5xl"><DialogTitle>T</DialogTitle></DialogContent>;' },
    { name: 'raw-page-table', file: 'apps/databi-client/src/app/(dashboard)/usuarios/page.tsx', rule: 'no-raw-page-table', code: 'export default function P() { return <Table><TableHeader><TableRow /></TableHeader></Table>; }' },
    { name: 'raw-html-table', file: 'src/components/Demo.tsx', rule: 'no-raw-html-table', code: 'export const A = () => <table><tbody><tr><td>x</td></tr></tbody></table>;' },
    { name: 'tabslist-flex-wrap-ui', file: 'apps/databi-client/src/components/ui/tabs.tsx', rule: 'no-tabslist-wrap', code: 'export const TabsList = () => <div role="tablist" className="flex flex-wrap gap-2 border-b" />;' },
    { name: 'dialog-backdrop-blur', file: 'apps/databi-client/src/components/ui/dialog.tsx', rule: 'no-backdrop-blur-dialog-overlay', code: 'export const DialogOverlay = () => <div className="fixed inset-0 bg-black/40 backdrop-blur-sm" />;' },
    { name: 'tooltip-nested-provider', file: 'apps/databi-client/src/components/ui/tooltip.tsx', rule: 'no-nested-tooltip-provider', code: 'export const Tooltip = ({ children }) => <TooltipPrimitive.Provider>{children}</TooltipPrimitive.Provider>;' },
    { name: 'artificial-min-delay', file: 'apps/databi-client/src/hooks/useDemo.ts', rule: 'no-with-min-delay', code: 'export const run = () => withMinDelay(fetchData());' },
    { name: 'whole-slice-selector', file: 'apps/databi-client/src/app/(dashboard)/demo/page.tsx', rule: 'no-whole-slice-selector', code: 'export const P = () => useAppSelector(state => state.dataSources);' },
    { name: 'modal-save-missing-disabled', file: 'src/components/appModals/DemoModal.tsx', rule: 'save-modal-requires-disabled-gate', code: 'export const A = () => <ModalFooter primaryText={common.save} onPrimary={handleSave} />;' },
    { name: 'modal-footer-with-primary-icon', file: 'src/components/appModals/CreateCompanyUserModal.tsx', rule: 'no-modal-footer-primary-icon', code: 'export const A = () => <ModalFooter primaryText={common.create} primaryIcon={<UserPlus />} />;' },
    { name: 'select-trigger-bare-h7', file: 'src/app/(dashboard)/centro-de-ajustes/usuarios/page.tsx', rule: 'no-bare-h7-select-trigger', code: 'export const A = () => <SelectTrigger className="h-7 w-full" />;' },
    { name: 'route-loading-fullpage-skeleton', file: 'apps/databi-client/src/app/(dashboard)/loading.tsx', rule: 'no-route-chrome-skeleton', code: 'export default function Loading() { return <Skeleton className="h-7 w-56" />; }' },
    { name: 'weighted-select-trigger', file: 'src/app/(dashboard)/centro-de-ajustes/usuarios/page.tsx', rule: 'no-weighted-select', code: 'export const A = () => <SelectTrigger size="xs" className="w-full font-normal" />;' },
    { name: 'weighted-select-item', file: 'src/components/appModals/DemoModal.tsx', rule: 'no-weighted-select', code: 'export const A = () => <SelectItem value="a" className="font-medium">A</SelectItem>;' },
    { name: 'modal-header-action-edit', file: 'src/components/appModals/RowDetailModal.tsx', rule: 'no-modal-header-action', code: 'export const A = () => <DialogContent className="sm:max-w-4xl"><DialogHeader><DialogTitle>T</DialogTitle><SeccionTitleGroup title="T" action={<ActionButton>Edit</ActionButton>} /></DialogHeader></DialogContent>;' },
    { name: 'subsection-title-double-gap', file: 'src/components/Demo.tsx', rule: 'no-subsection-title-double-gap', code: 'export const A = () => <section className="flex flex-col gap-3"><SubseccionTitleGroup title="S" ordinal={1} /><div /></section>;' },
  ];

  const negativeFixtures = [
    { name: 'clean-ui-checkbox-def', file: 'apps/databi-client/src/components/ui/checkbox.tsx', code: 'export const Checkbox = () => <input type="checkbox" />;' },
    { name: 'clean-ui-datepicker-def', file: 'apps/databi-client/src/components/ui/date-picker.tsx', code: 'export const DatePicker = () => <input type="date" />;' },
    { name: 'clean-modal-4xl-with-title', file: 'src/components/appModals/DemoModal.tsx', code: 'export const A = () => <DialogContent className="sm:max-w-4xl"><DialogHeader><DialogTitle className="sr-only">T</DialogTitle><SeccionTitleGroup title="T" /></DialogHeader></DialogContent>;' },
    { name: 'clean-modal-checklist-fill', file: 'src/components/columnVisibility/DemoModal.tsx', code: 'export const A = () => <SearchableListModalContent><ColumnSelectionChecklist maxColumns={3} fillHeight /></SearchableListModalContent>;' },
    { name: 'clean-accordion-checklist', file: 'src/components/reports/ReportAdvancedFiltersModal.tsx', code: 'export const A = () => <ExpandableReportSection><ColumnSelectionChecklist maxColumns={3} /></ExpandableReportSection>;' },
    { name: 'clean-stat-skeleton', file: 'src/app/(dashboard)/inicio/page.tsx', code: 'export const A = () => <StatItem icon={ListChecks}><Skeleton className="my-0.5 h-3 w-9" /></StatItem>;' },
    { name: 'clean-module-empty-set', file: 'src/components/tableViewer/DataTable.tsx', code: 'const EMPTY = new Set<string>(); export function A({ selected = EMPTY }) { return selected.size; }' },
    { name: 'clean-i18n-typographic-and-spread', file: 'apps/databi-client/src/i18n/es.ts', code: "export const es = { ...base, search: 'Buscar…' };" },
    { name: 'clean-logger-omit-hidden', file: 'src/components/logActivity/ActivityLogDetail.tsx', code: 'export const A = () => buildReportConfigurationSummary(f, [], l, g, undefined, { omitDefaultRowVisibility: true, omitHiddenColumns: true });' },
    { name: 'clean-interactive-role-tabindex', file: 'src/components/Demo.tsx', code: 'export const A = () => <div role="button" tabIndex={0}>ok</div>;' },
    { name: 'clean-page-balanced-plus-inline-dialog', file: 'src/app/(dashboard)/demo/page.tsx', code: 'export const A = () => <div><SeccionTitleGroup title="P" balancedSpacing /><DialogContent className="sm:max-w-4xl"><DialogHeader><DialogTitle>M</DialogTitle><SeccionTitleGroup title="M" /></DialogHeader></DialogContent></div>;' },
    { name: 'clean-modal-centered-tablestate', file: 'src/components/reports/DemoModal.tsx', code: 'export const A = () => <DialogContent className="sm:max-w-4xl"><DialogTitle>T</DialogTitle><div role="status" className="flex min-h-0 flex-1"><TableState icon={<Spinner className="size-8" />} text="Loading" className="min-h-0 flex-1" /></div></DialogContent>;' },
    { name: 'clean-dataviewer-page', file: 'apps/databi-client/src/app/(dashboard)/usuarios/page.tsx', code: 'export default function P() { return <DataViewerProvider><DataViewer columns={[]} data={[]} /></DataViewerProvider>; }' },
    { name: 'clean-ui-table-def', file: 'apps/databi-client/src/components/ui/table.tsx', code: 'export const Table = () => <table className="w-full" />;' },
    { name: 'clean-tabslist-nowrap', file: 'apps/databi-client/src/components/ui/tabs.tsx', code: 'export const TabsList = () => <div role="tablist" className="flex flex-nowrap overflow-x-auto gap-2 border-b" />;' },
    { name: 'clean-dialog-scrim', file: 'apps/databi-client/src/components/ui/dialog.tsx', code: 'export const DialogOverlay = () => <div className="fixed inset-0 bg-black/50" />;' },
    { name: 'clean-tooltip-no-provider', file: 'apps/databi-client/src/components/ui/tooltip.tsx', code: 'export const Tooltip = ({ children }) => <TooltipPrimitive.Root>{children}</TooltipPrimitive.Root>;' },
    { name: 'clean-narrow-selector', file: 'apps/databi-client/src/app/(dashboard)/demo/page.tsx', code: 'export const P = () => useAppSelector(state => state.dataSources.loading);' },
    { name: 'clean-modal-save-with-dirty-gate', file: 'src/components/appModals/DemoModal.tsx', code: 'export const A = () => <ModalFooter primaryText={common.save} onPrimary={handleSave} primaryDisabled={!hasChanges || saving} />;' },
    { name: 'clean-modal-footer-no-icon', file: 'src/components/appModals/CreateCompanyUserModal.tsx', code: 'export const A = () => <ModalFooter primaryText={common.create} secondaryText={common.cancel} primaryDisabled={saving} />;' },
    { name: 'clean-select-trigger-xs', file: 'src/app/(dashboard)/centro-de-ajustes/usuarios/page.tsx', code: 'export const A = () => <SelectTrigger size="xs" className="w-full" />;' },
    { name: 'clean-route-loading-null', file: 'apps/databi-client/src/app/(dashboard)/loading.tsx', code: 'export default function Loading() { return null; }' },
    { name: 'clean-unweighted-select-trigger', file: 'src/app/(dashboard)/centro-de-ajustes/usuarios/page.tsx', code: 'export const A = () => <SelectTrigger size="xs" className="w-full" />;' },
    { name: 'clean-unweighted-select-item', file: 'src/components/appModals/DemoModal.tsx', code: 'export const A = () => <SelectItem value="a">A</SelectItem>;' },
    { name: 'clean-modal-footer-edit', file: 'src/components/appModals/RowDetailModal.tsx', code: 'export const A = () => <DialogContent className="sm:max-w-4xl"><DialogHeader><DialogTitle>T</DialogTitle><SeccionTitleGroup title="T" /></DialogHeader><ModalFooter primaryText="Editar" /></DialogContent>;' },
    { name: 'clean-subsection-title-compensated-gap', file: 'src/components/Demo.tsx', code: 'export const A = () => <section className="grid gap-4 [&>[data-slot=subsection-title]]:mb-1"><SubseccionTitleGroup title="S" ordinal={1} /><div /></section>;' },
  ];

  const realCleanPaths = [
    '.agents/skills/databi-app-guide/templates/modal-searchable-list.tsx',
    '.agents/skills/databi-app-guide/templates/modal-form-steps.tsx',
    '.agents/skills/databi-app-guide/templates/page-viewer-shell.tsx',
    '.agents/skills/databi-app-guide/templates/section-addition.tsx',
    'apps/databi-client/src/components/reports/ReportFilesList.tsx',
    'apps/databi-client/src/components/reports/ReportTemplatesList.tsx',
    'apps/databi-client/src/components/columnVisibility/ColumnVisibilityModal.tsx',
    'apps/databi-client/src/components/columnVisibility/ColumnSelectionChecklist.tsx',
    'apps/databi-client/src/components/selectionBulkBar.tsx',
    'apps/databi-client/src/components/selectionActionButtons.tsx',
  ];
  for (const rel of realCleanPaths) {
    negativeFixtures.push({
      name: `real:${path.basename(rel)}`,
      file: rel,
      code: fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8'),
    });
  }

  let tp = 0;
  let fn = 0;
  let tn = 0;
  let fp = 0;
  const failures = [];

  for (const fx of positiveFixtures) {
    const violations = auditContent(fx.file, fx.code);
    if (violations.some((v) => v.rule === fx.rule)) tp += 1;
    else {
      fn += 1;
      failures.push({ kind: 'FN', name: fx.name, expectedRule: fx.rule, got: violations });
    }
  }

  for (const fx of negativeFixtures) {
    const violations = auditContent(fx.file, fx.code);
    if (violations.length === 0) tn += 1;
    else {
      fp += 1;
      failures.push({ kind: 'FP', name: fx.name, got: violations });
    }
  }

  const precision = tp + fp > 0 ? tp / (tp + fp) : 1;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 1;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
  const specificity = tn + fp > 0 ? tn / (tn + fp) : 1;
  const denom = Math.sqrt((tp + fp) * (tp + fn) * (tn + fp) * (tn + fn));
  const mcc = denom > 0 ? (tp * tn - fp * fn) / denom : 0;

  return {
    corpusSize: positiveFixtures.length + negativeFixtures.length,
    tp, fn, tn, fp,
    precision, recall, f1, specificity, mcc,
    failures,
    pass: precision === 1 && recall === 1 && f1 === 1 && specificity === 1 && mcc === 1,
  };
}

// ---------------------------------------------------------------------------
// 4. Empirical Violation Density on Real Repo Cohorts (Reference vs Legacy)
// ---------------------------------------------------------------------------
function evalRepoCohorts() {
  const measureCohort = (relPaths) => {
    let lines = 0;
    const violations = [];
    for (const rel of relPaths) {
      const abs = path.join(REPO_ROOT, rel);
      if (!fs.existsSync(abs)) continue;
      const content = fs.readFileSync(abs, 'utf8');
      lines += content.split(/\r?\n/).length;
      violations.push(...auditContent(rel, content));
    }
    const kloc = Math.max(lines / 1000, 0.001);
    return {
      files: relPaths.length,
      lines,
      violations: violations.length,
      densityPerKloc: Number((violations.length / kloc).toFixed(2)),
      byRule: violations.reduce((acc, v) => {
        acc[v.rule] = (acc[v.rule] ?? 0) + 1;
        return acc;
      }, {}),
    };
  };

  const referenceCohort = measureCohort([
    'apps/databi-client/src/components/reports/ReportFilesList.tsx',
    'apps/databi-client/src/components/reports/ReportTemplatesList.tsx',
    'apps/databi-client/src/components/reports/ReportFilePreviewDialog.tsx',
    'apps/databi-client/src/components/columnVisibility/ColumnVisibilityModal.tsx',
    'apps/databi-client/src/components/columnVisibility/ColumnSelectionChecklist.tsx',
    'apps/databi-client/src/components/tableViewer/ColumnPopulationModal.tsx',
    'apps/databi-client/src/components/companies/CompanyAdvancedSettingsTab.tsx',
    'apps/databi-client/src/components/logActivity/ActivityLogDetail.tsx',
    'apps/databi-client/src/app/(dashboard)/registros-de-actividad/page.tsx',
    'apps/databi-client/src/app/(dashboard)/centro-de-ajustes/parametros/page.tsx',
    'apps/databi-client/src/app/(dashboard)/centro-de-ajustes/usuarios/page.tsx',
    'apps/databi-client/src/app/(dashboard)/centro-de-ajustes/roles-y-permisos/page.tsx',
    'apps/databi-client/src/components/appModals/AddCompanyUsersModal.tsx',
    'apps/databi-client/src/components/appModals/RowDetailModal.tsx',
    'apps/databi-client/src/components/ui/tabs.tsx',
    'apps/databi-client/src/components/selectionBulkBar.tsx',
    'apps/databi-client/src/components/selectionActionButtons.tsx',
  ]);

  const legacyCohort = measureCohort([
    'apps/databi-client/src/components/ui/dialog.tsx',
    'apps/databi-client/src/components/ui/tooltip.tsx',
    'apps/databi-client/src/hooks/useDeleteEntity.ts',
    'apps/databi-client/src/hooks/useEntityMutation.ts',
    'apps/databi-client/src/app/(dashboard)/inicio/page.tsx',
  ]);

  return {
    referenceCohort,
    legacyCohort,
    separationPass: referenceCohort.densityPerKloc < legacyCohort.densityPerKloc,
  };
}

// ---------------------------------------------------------------------------
// 5. Monorepo Governance & Coordination Integration Check
// ---------------------------------------------------------------------------
function evalGovernanceIntegration() {
  const integrationTargets = [
    'AGENTS.md',
    'apps/databi-client/AGENTS.md',
    'apps/databi-client/constitución.md',
    'apps/databi-client/CONTRIBUTING.md',
    'apps/databi-client/package.json',
    'packages/sharedtypes/AGENTS.md',
    '.github/skills/spec-generator/SKILL.md',
    '.github/skills/spec-implementer/SKILL.md',
  ];

  const missingWiring = [];
  for (const rel of integrationTargets) {
    const abs = path.join(REPO_ROOT, rel);
    if (!fs.existsSync(abs)) {
      missingWiring.push(`Missing file: ${rel}`);
      continue;
    }
    const text = fs.readFileSync(abs, 'utf8');
    const expectsNeedle = rel.endsWith('package.json') ? 'audit:ui' : 'databi-app-guide';
    if (!text.includes(expectsNeedle)) {
      missingWiring.push(`Missing "${expectsNeedle}" integration in ${rel}`);
    }
  }

  return {
    targetsChecked: integrationTargets.length,
    missingWiring,
    sGov: (integrationTargets.length - missingWiring.length) / integrationTargets.length,
    pass: missingWiring.length === 0,
  };
}

// ---------------------------------------------------------------------------
// 6. Statistical A/B Significance (Exact Fisher p-value, Cohen's h, RER)
// ---------------------------------------------------------------------------
function logFactorial(n) {
  let sum = 0;
  for (let i = 2; i <= n; i += 1) sum += Math.log(i);
  return sum;
}

function hypergeometricProb(a, b, c, d) {
  const n = a + b + c + d;
  return Math.exp(
    logFactorial(a + b) +
      logFactorial(c + d) +
      logFactorial(a + c) +
      logFactorial(b + d) -
      logFactorial(n) -
      logFactorial(a) -
      logFactorial(b) -
      logFactorial(c) -
      logFactorial(d)
  );
}

export function computeAbStats({ controlPass, controlTotal, treatmentPass, treatmentTotal }) {
  const pCtrl = controlPass / controlTotal;
  const pTreat = treatmentPass / treatmentTotal;
  const delta = pTreat - pCtrl;
  const errCtrl = 1 - pCtrl;
  const errTreat = 1 - pTreat;
  const rer = errCtrl > 0 ? (errCtrl - errTreat) / errCtrl : 0;
  const cohensH = 2 * Math.asin(Math.sqrt(pTreat)) - 2 * Math.asin(Math.sqrt(pCtrl));

  const a0 = treatmentPass;
  const b0 = treatmentTotal - treatmentPass;
  const c0 = controlPass;
  const d0 = controlTotal - controlPass;
  const row1 = a0 + b0;
  const col1 = a0 + c0;
  const maxA = Math.min(row1, col1);

  let pValueOneSided = 0;
  for (let a = a0; a <= maxA; a += 1) {
    const b = row1 - a;
    const c = col1 - a;
    const d = c0 + d0 - c;
    if (b >= 0 && c >= 0 && d >= 0) {
      pValueOneSided += hypergeometricProb(a, b, c, d);
    }
  }

  return {
    pControl: Number(pCtrl.toFixed(4)),
    pTreatment: Number(pTreat.toFixed(4)),
    absoluteGain: Number(delta.toFixed(4)),
    relativeErrorReduction: Number(rer.toFixed(4)),
    cohensH: Number(cohensH.toFixed(4)),
    fisherOneSidedP: Number(pValueOneSided.toExponential(4)),
    statisticallySignificantAt005: pValueOneSided < 0.05,
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  const args = process.argv.slice(2);
  const abFlagIdx = args.indexOf('--ab-stats');
  if (abFlagIdx !== -1) {
    const [cp, ct, tp, tt] = args.slice(abFlagIdx + 1, abFlagIdx + 5).map(Number);
    console.log(JSON.stringify(computeAbStats({ controlPass: cp, controlTotal: ct, treatmentPass: tp, treatmentTotal: tt }), null, 2));
    process.exit(0);
  }

  const refLang = evalReferentialIntegrityAndLanguage();
  const cat = evalCatalogConsistencyAndMirror();
  const cm = evalAuditorConfusionMatrix();
  const cohorts = evalRepoCohorts();
  const gov = evalGovernanceIntegration();

  const summary = {
    referentialAndLanguage: refLang,
    catalogAndMirror: cat,
    auditorConfusionMatrix: cm,
    empiricalCohorts: cohorts,
    governanceIntegration: gov,
    allGatesPassed: refLang.pass && cat.pass && cm.pass && cohorts.separationPass && gov.pass,
  };

  if (args.includes('--json')) {
    console.log(JSON.stringify(summary, null, 2));
  } else {
    console.log('=== DATABI Skill Mathematical Competence Evaluation ===');
    console.log(`1. Integrity (S_ref=${refLang.sRef.toFixed(4)}, ${refLang.validLinks}/${refLang.totalLinks}) | 100% English (S_en=${refLang.sEn.toFixed(4)}) | SKILL.md: ${refLang.skillLines}/200 lines (~${refLang.approxTokens} tokens) | PASS=${refLang.pass}`);
    if (refLang.brokenLinks.length) console.log('   Broken links:', refLang.brokenLinks);
    if (refLang.spanishLeaks.length) console.log('   Spanish leaks:', refLang.spanishLeaks);
    console.log(`2. Catalog Coverage (C_cat=${cat.cCat.toFixed(4)}, ${cat.expectedCount - cat.missingSymbols.length}/${cat.expectedCount}) | Zero Contradictions (S_cons=${cat.sCons.toFixed(4)}) | Mirror Parity (S_sync=${cat.sSync.toFixed(4)}) | PASS=${cat.pass}`);
    if (cat.missingSymbols.length) console.log('   Missing symbols:', cat.missingSymbols);
    if (cat.contradictions.length) console.log('   Contradictions:', cat.contradictions);
    if (cat.mirrorDiffs.length) console.log('   Mirror diffs:', cat.mirrorDiffs);
    console.log(`3. Static Auditor Confusion Matrix (N=${cm.corpusSize}): TP=${cm.tp}, FN=${cm.fn}, TN=${cm.tn}, FP=${cm.fp}`);
    console.log(`   Precision=${cm.precision.toFixed(4)} | Recall=${cm.recall.toFixed(4)} | F1=${cm.f1.toFixed(4)} | Specificity=${cm.specificity.toFixed(4)} | MCC=${cm.mcc.toFixed(4)} | PASS=${cm.pass}`);
    if (cm.failures.length) console.log('   Failures:', JSON.stringify(cm.failures, null, 2));
    console.log(`4. Empirical Repo Cohorts: Reference rho=${cohorts.referenceCohort.densityPerKloc}/KLOC vs Legacy rho=${cohorts.legacyCohort.densityPerKloc}/KLOC | PASS=${cohorts.separationPass}`);
    console.log(`5. Governance Integration (S_gov=${gov.sGov.toFixed(4)}, ${gov.targetsChecked - gov.missingWiring.length}/${gov.targetsChecked}) | PASS=${gov.pass}`);
    if (gov.missingWiring.length) console.log('   Missing wiring:', gov.missingWiring);
    console.log(`OVERALL GATE: ${summary.allGatesPassed ? 'PASS' : 'FAIL'}`);
  }

  process.exit(summary.allGatesPassed ? 0 : 1);
}
