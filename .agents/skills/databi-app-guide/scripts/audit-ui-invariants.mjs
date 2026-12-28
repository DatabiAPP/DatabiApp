#!/usr/bin/env node
/**
 * Deterministic static auditor for DATABI UI invariants + bidirectional `.github/skills/` mirror sync.
 *
 * Usage:
 *   node .github/skills/databi-app-guide/scripts/audit-ui-invariants.mjs --diff
 *   node .github/skills/databi-app-guide/scripts/audit-ui-invariants.mjs <path1> [path2 ...]
 *   node .github/skills/databi-app-guide/scripts/audit-ui-invariants.mjs --diff --json
 *   node .github/skills/databi-app-guide/scripts/audit-ui-invariants.mjs --sync-mirror
 */

import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SKILL_ROOT = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(SKILL_ROOT, '..', '..', '..');
const AGENTS_SKILL_ROOT = path.join(REPO_ROOT, '.agents', 'skills', 'databi-app-guide');
const GITHUB_SKILL_ROOT = path.join(REPO_ROOT, '.github', 'skills', 'databi-app-guide');

function normalizeRel(filePath) {
  return filePath.replaceAll('\\', '/');
}

function lineNumberAt(content, index) {
  let line = 1;
  for (let i = 0; i < index; i += 1) {
    if (content.charCodeAt(i) === 10) line += 1;
  }
  return line;
}

function collectRegexMatches(content, regex, mapMatch) {
  const results = [];
  const flags = regex.flags.includes('g') ? regex.flags : `${regex.flags}g`;
  const re = new RegExp(regex.source, flags);
  let match;
  while ((match = re.exec(content)) !== null) {
    const entry = mapMatch(match, lineNumberAt(content, match.index));
    if (entry) results.push(entry);
    if (match.index === re.lastIndex) re.lastIndex += 1;
  }
  return results;
}

const VERBOSE_PRIMARY_PHRASES = [
  'Aplicar filtros',
  'Imprimir reporte actual',
  'Enviar por correo',
  'Guardar cambios',
  'Guardar configuración',
  'Crear empresa',
  'Gestionar empresa',
];

/**
 * Audits a source file against DATABI UI/a11y/i18n/performance invariants.
 * Exported for mathematical Precision/Recall/F1 verification.
 */
export function auditContent(filePath, content) {
  const rel = normalizeRel(filePath);
  const ext = path.extname(rel).toLowerCase();
  const isTsx = ext === '.tsx';
  const isCss = ext === '.css';
  const isI18n = rel.endsWith('/i18n/es.ts') || rel === 'es.ts';
  const isUiPrimitive = rel.includes('/components/ui/');
  const isModalFile =
    isTsx &&
    (/(?:Modal|Dialog|FilesList|TemplatesList)\.tsx$/i.test(rel) ||
      content.includes('<DialogContent') ||
      content.includes('<SearchableListModalContent') ||
      content.includes('<StandardModalContent') ||
      content.includes('<ReportDialogContent'));
  const isDashboardPage = isTsx && /\/app\/\(dashboard\)\/.*\/page\.tsx$/i.test(rel);

  const violations = [];
  const push = (rule, severity, line, message) => {
    violations.push({ file: rel, rule, severity, line, message });
  };

  if (isTsx) {
    // 1. Native <select>
    for (const m of collectRegexMatches(content, /<select\b/g, (_match, line) => ({ line }))) {
      push('no-native-select', 'error', m.line, 'Use <Select> from ui/select.tsx instead of native <select>.');
    }

    // 2. Native <input type="checkbox">
    if (!rel.endsWith('/ui/checkbox.tsx')) {
      for (const m of collectRegexMatches(
        content,
        /<input\b[^>]*\btype\s*=\s*["']checkbox["']/g,
        (_match, line) => ({ line })
      )) {
        push('no-native-checkbox', 'error', m.line, 'Use <Checkbox> from ui/checkbox.tsx instead of native <input type="checkbox">.');
      }
    }

    // 3. Native <input type="date">
    if (!rel.endsWith('/ui/date-picker.tsx')) {
      for (const m of collectRegexMatches(
        content,
        /<input\b[^>]*\btype\s*=\s*["']date["']/g,
        (_match, line) => ({ line })
      )) {
        push('no-native-date-input', 'error', m.line, 'Use <DatePicker> from ui/date-picker.tsx instead of native <input type="date">.');
      }
    }

    // 4. transition-all (violates compositor-only animation rule)
    for (const m of collectRegexMatches(content, /\btransition-all\b/g, (_match, line) => ({ line }))) {
      push('no-transition-all', 'error', m.line, 'Avoid transition-all; animate only opacity/transform or explicit visual properties.');
    }

    // 5. Modal width must be sm:max-w-4xl (scoped strictly to <DialogContent ...> tags)
    if (isModalFile) {
      for (const m of collectRegexMatches(
        content,
        /<DialogContent\b[^>]*\b((?:sm:)?max-w-(?:md|lg|xl|2xl|3xl|5xl))\b/g,
        (match, line) => ({ line, token: match[1] })
      )) {
        push('modal-standard-width', 'error', m.line, `Non-standard modal width "${m.token}"; use sm:max-w-4xl.`);
      }
    }

    // 6. DialogContent without DialogTitle (Radix ConsoleError)
    if (content.includes('<DialogContent') && !rel.endsWith('/ui/dialog.tsx') && !content.includes('DialogTitle')) {
      const idx = content.indexOf('<DialogContent');
      push('dialog-requires-title', 'error', lineNumberAt(content, idx), 'DialogContent requires <DialogTitle> (visible or sr-only).');
    }

    // 7. SeccionTitleGroup balancedSpacing strictly inside <DialogHeader>...</DialogHeader>
    if (isModalFile && content.includes('<DialogHeader')) {
      for (const m of collectRegexMatches(
        content,
        /<DialogHeader\b[\s\S]*?<\/DialogHeader>/g,
        (match) => {
          const innerIdx = match[0].search(/<SeccionTitleGroup\b[^>]*\bbalancedSpacing\b/);
          if (innerIdx === -1) return null;
          return { line: lineNumberAt(content, match.index + innerIdx) };
        }
      )) {
        push(
          'modal-header-no-balanced-spacing',
          'error',
          m.line,
          'Modal headers must render SeccionTitleGroup without balancedSpacing (Plantillas standard).'
        );
      }

      // 7b. Modal headers must not pass action={...} to SeccionTitleGroup (collides with top-right X; move to ModalFooter)
      for (const m of collectRegexMatches(
        content,
        /<DialogHeader\b[\s\S]*?<\/DialogHeader>/g,
        (match) => {
          const innerIdx = match[0].search(/<SeccionTitleGroup\b[\s\S]*?\baction\s*=/);
          if (innerIdx === -1) return null;
          return { line: lineNumberAt(content, match.index + innerIdx) };
        }
      )) {
        push(
          'no-modal-header-action',
          'error',
          m.line,
          'Do not pass action={...} to SeccionTitleGroup inside DialogHeader; move modal actions ("Editar") to pinned ModalFooter.'
        );
      }
    }

    // 8. ColumnSelectionChecklist inside full-height modal without fillHeight
    if (
      isModalFile &&
      !content.includes('ExpandableReportSection') &&
      !content.includes('ExpandableListItem')
    ) {
      for (const m of collectRegexMatches(
        content,
        /<ColumnSelectionChecklist\b[\s\S]*?\/>/g,
        (match, line) => (/\bfillHeight\b/.test(match[0]) ? null : { line })
      )) {
        push(
          'modal-checklist-fill-height',
          'error',
          m.line,
          'ColumnSelectionChecklist inside a modal must pass fillHeight to stretch 100% vertically.'
        );
      }
    }

    // 9. font-semibold on Label / SelectTrigger / Checkbox
    if (!isUiPrimitive) {
      for (const m of collectRegexMatches(
        content,
        /<(?:Label|SelectTrigger|Checkbox)\b[^>]*\bfont-semibold\b/g,
        (_match, line) => ({ line })
      )) {
        push(
          'no-semibold-controls',
          'error',
          m.line,
          'Avoid font-semibold on <Label>, <SelectTrigger>, or <Checkbox>; preserve DATABI light/normal typography.'
        );
      }
    }

    // 10. Unstable inline `= new Set()` default prop in destructuring/params (breaks React.memo / useMemo in DataTable)
    for (const m of collectRegexMatches(
      content,
      /(?:[{,]\s*[a-zA-Z_$][\w$]*)\s*=\s*new\s+Set\s*(?:<[^>]+>)?\s*\(\s*\)/g,
      (_match, line) => ({ line })
    )) {
      push(
        'no-inline-default-set',
        'error',
        m.line,
        'Do not use inline `= new Set()` default props; extract a module-level constant (e.g., EMPTY_SET).'
      );
    }

    // 11. Oversized StatItem skeleton (`size-4` icon paired with `Skeleton h-4`)
    for (const m of collectRegexMatches(
      content,
      /<(?:ListChecks|RefreshCw)\b[^>]*\bsize-4\b[\s\S]{0,160}<Skeleton\b[^>]*\bh-4\b/g,
      (_match, line) => ({ line })
    )) {
      push(
        'statitem-skeleton-size-match',
        'error',
        m.line,
        'Wrap <Skeleton className="my-0.5 h-3 …" /> inside <StatItem> instead of size-4 + Skeleton h-4.'
      );
    }

    // 12. Raw <iframe> PDF preview in modal
    if (isModalFile && /preview/i.test(rel)) {
      for (const m of collectRegexMatches(content, /<iframe\b/g, (_match, line) => ({ line }))) {
        push(
          'no-iframe-pdf-preview',
          'error',
          m.line,
          'Do not render PDF previews with <iframe>; use PdfCanvasViewer with pdfjs-dist.'
        );
      }
    }

    // 13. Non-interactive container with tabIndex={0} without role
    for (const m of collectRegexMatches(
      content,
      /<div\b(?![^>]*\brole=)[^>]*\btabIndex=\{0\}/g,
      (_match, line) => ({ line })
    )) {
      push(
        'no-static-tabindex-zero',
        'error',
        m.line,
        'Do not attach tabIndex={0} to static <div> containers without an interactive ARIA role.'
      );
    }

    // 14. ActivityLogDetail must pass omitHiddenColumns: true to buildReportConfigurationSummary
    if (rel.endsWith('ActivityLogDetail.tsx') && content.includes('buildReportConfigurationSummary(')) {
      for (const m of collectRegexMatches(
        content,
        /buildReportConfigurationSummary\([\s\S]*?\);/g,
        (match, line) => (match[0].includes('omitHiddenColumns: true') ? null : { line })
      )) {
        push(
          'logger-omit-hidden-columns',
          'error',
          m.line,
          'ActivityLogDetail must pass `omitHiddenColumns: true` to buildReportConfigurationSummary.'
        );
      }
    }

    // 16. Centered loading section inside modals (use <TableState> + size-8 <Spinner> instead of <LoadingState flex-1>)
    if (isModalFile) {
      for (const m of collectRegexMatches(
        content,
        /<LoadingState\b[^>]*\bflex-1\b[^>]*\/>/g,
        (_match, line) => ({ line })
      )) {
        push(
          'modal-centered-loading',
          'error',
          m.line,
          'Use centered <TableState icon={<Spinner className="size-8 text-muted-foreground" />} className="min-h-0 flex-1" /> for modal loading sections.'
        );
      }
    }

    // 18. Dashboard pages must use DataViewer instead of hand-rolled <TableHeader>
    if (isDashboardPage) {
      for (const m of collectRegexMatches(content, /<TableHeader\b/g, (_match, line) => ({ line }))) {
        push(
          'no-raw-page-table',
          'error',
          m.line,
          'Use DataViewerProvider + DataViewer (DataTable) instead of hand-rolled <TableHeader> on dashboard pages.'
        );
      }
    }

    // 19. Raw HTML <table> outside ui/table.tsx and dedicated print/preview renderers
    if (!rel.endsWith('/ui/table.tsx') && !/print|preview/i.test(rel)) {
      for (const m of collectRegexMatches(content, /<table\b/g, (_match, line) => ({ line }))) {
        push(
          'no-raw-html-table',
          'error',
          m.line,
          'Avoid raw HTML <table>; use DataViewer (pages) or Table / RolePermissionGroups (modals).'
        );
      }
    }

    // 20. TabsList must stay single-row horizontal (never flex-wrap)
    if (rel.endsWith('/ui/tabs.tsx')) {
      for (const m of collectRegexMatches(
        content,
        /role="tablist"[\s\S]{0,120}\bflex-wrap\b/g,
        (_match, line) => ({ line })
      )) {
        push(
          'no-tabslist-wrap',
          'error',
          m.line,
          'TabsList must use flex-nowrap overflow-x-auto instead of flex-wrap so mobile tabs stay on one row.'
        );
      }
    }
    for (const m of collectRegexMatches(
      content,
      /<TabsList\b[^>]*\bflex-wrap\b/g,
      (_match, line) => ({ line })
    )) {
      push(
        'no-tabslist-wrap',
        'error',
        m.line,
        'TabsList must stay single-row horizontal (avoid flex-wrap).'
      );
    }

    // 20b. Performance guardrails (TSX-only: ui/dialog.tsx, ui/tooltip.tsx)
    if (rel.endsWith('/ui/dialog.tsx')) {
      for (const m of collectRegexMatches(content, /\bbackdrop-blur(?:-[a-z0-9]+)?\b/g, (_match, line) => ({ line }))) {
        push(
          'no-backdrop-blur-dialog-overlay',
          'error',
          m.line,
          'Avoid backdrop-blur on DialogOverlay over dense tables; use a solid translucent scrim (bg-black/50).'
        );
      }
    }
    if (rel.endsWith('/ui/tooltip.tsx')) {
      for (const m of collectRegexMatches(content, /<TooltipPrimitive\.Provider\b/g, (_match, line) => ({ line }))) {
        push(
          'no-nested-tooltip-provider',
          'error',
          m.line,
          'Do not wrap every <Tooltip> in its own TooltipProvider; mount a single root provider instead.'
        );
      }
    }

    // 20c. Save modal footer must explicitly pass primaryDisabled (dirty-state gate)
    for (const m of collectRegexMatches(
      content,
      /<ModalFooter\b[\s\S]*?\/>/g,
      (match, line) => {
        const tag = match[0];
        const isSaveCta = /primaryText\s*=\s*(?:\{[^}]*\bsave\b[^}]*\}|["']Guardar["'])/i.test(tag);
        if (!isSaveCta || /\bprimaryDisabled\b/.test(tag)) return null;
        return { line };
      }
    )) {
      push(
        'save-modal-requires-disabled-gate',
        'error',
        m.line,
        'ModalFooter with a "Guardar" CTA must pass primaryDisabled gated by dirty state (useHasChanges / !hasChanges).'
      );
    }

    // 20d. ModalFooter primary CTA must not render primaryIcon (ReportTemplateDialog pixel contract)
    for (const m of collectRegexMatches(
      content,
      /<ModalFooter\b[\s\S]*?\/>/g,
      (match, line) => (/\bprimaryIcon\s*=/.test(match[0]) ? { line } : null)
    )) {
      push(
        'no-modal-footer-primary-icon',
        'error',
        m.line,
        'Do not pass primaryIcon to ModalFooter; modal primary CTAs ("Crear"/"Guardar"/"Cerrar") render plain 1-word text matching ReportTemplateDialog.'
      );
    }

    // 20e. SelectTrigger must not pass bare h-7 (use size="xs" + TableColumn.compactCell so row height stays 37px)
    if (!isUiPrimitive) {
      for (const m of collectRegexMatches(
        content,
        /<SelectTrigger\b[\s\S]*?>/g,
        (match, line) => {
          const tag = match[0];
          const classMatch = tag.match(/\bclassName\s*=\s*["'][^"']*\bh-7\b[^"']*["']/);
          if (!classMatch || /\bsize\s*=\s*["']xs["']/.test(tag)) return null;
          return { line };
        }
      )) {
        push(
          'no-bare-h7-select-trigger',
          'error',
          m.line,
          'Do not pass bare h-7 to SelectTrigger; use size="xs" (h-7 py-0) + TableColumn.compactCell so inline table rows keep 37px height.'
        );
      }
    }

    // 20f. SelectTrigger / SelectItem must inherit body weight (250); never pass font-normal/medium/semibold/bold
    if (!rel.endsWith('/ui/select.tsx')) {
      for (const m of collectRegexMatches(
        content,
        /<(?:SelectTrigger|SelectItem)\b[^>]*\bclassName\s*=\s*(?:"[^"]*\bfont-(?:normal|medium|semibold|bold)\b[^"]*"|'[^']*\bfont-(?:normal|medium|semibold|bold)\b[^']*'|\{[^}]*\bfont-(?:normal|medium|semibold|bold)\b[^}]*\})/g,
        (match, line) => ({ line, tag: match[0].startsWith('<SelectItem') ? 'SelectItem' : 'SelectTrigger' })
      )) {
        push(
          'no-weighted-select',
          'error',
          m.line,
          `Avoid explicit font-weight utilities on <${m.tag}>; inherit DATABI body font-weight (250).`
        );
      }
    }

    // 20g. Direct parent wrapping <SubseccionTitleGroup> must not stack uncompensated gap-*/space-y-* over its built-in mb-5 (20px)
    for (const m of collectRegexMatches(
      content,
      /<(?:div|section|search|form)\b([^>]*\bclassName\s*=\s*(?:"[^"]*\b(?:gap-(?:[1-9]|1[0-2])|gap-y-(?:[1-9]|1[0-2])|space-y-(?:[1-9]|1[0-2]))\b[^"]*"|'[^']*\b(?:gap-(?:[1-9]|1[0-2])|gap-y-(?:[1-9]|1[0-2])|space-y-(?:[1-9]|1[0-2]))\b[^']*'))[^>]*>\s*<SubseccionTitleGroup\b/g,
      (match, line) => (match[1].includes('data-slot=subsection-title') ? null : { line })
    )) {
      push(
        'no-subsection-title-double-gap',
        'error',
        m.line,
        'Avoid stacking uncompensated gap-*/space-y-* on a direct parent of SubseccionTitleGroup; preserve its 20px (mb-5) standard gap or compensate via [&>[data-slot=subsection-title]]:mb-*.'
      );
    }

    // 20e. Route-level loading.tsx must not render generic full-page Skeleton chrome
    if (/\/app\/.*\/loading\.tsx$/i.test(rel)) {
      for (const m of collectRegexMatches(content, /<Skeleton\b/g, (_match, line) => ({ line }))) {
        push(
          'no-route-chrome-skeleton',
          'error',
          m.line,
          'Do not render generic full-page <Skeleton> chrome inside loading.tsx; keep static page chrome real on frame 1 (CompanyAdvancedSettingsTab standard).'
        );
      }
    }

    // 21. Hardcoded verbose button text in JSX (outside aria-label)
    for (const phrase of VERBOSE_PRIMARY_PHRASES) {
      const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      for (const m of collectRegexMatches(
        content,
        new RegExp(`>\\s*${escaped}\\s*<`, 'g'),
        (_match, line) => ({ line })
      )) {
        push(
          'no-verbose-action-copy',
          'warning',
          m.line,
          `Avoid verbose button text "${phrase}"; use a 1-word verb from es.ts.`
        );
      }
    }
  }

  if (isTsx || ext === '.ts') {
    for (const m of collectRegexMatches(content, /\b(?:withMinDelay|applyMinDelay)\s*\(/g, (_match, line) => ({ line }))) {
      push(
        'no-with-min-delay',
        'warning',
        m.line,
        'Avoid artificial post-response sleep delays (withMinDelay/applyMinDelay); delay showing spinners instead.'
      );
    }
    for (const m of collectRegexMatches(
      content,
      /useAppSelector\(\s*\(?state\)?\s*=>\s*state\.[a-zA-Z0-9_]+\s*\)/g,
      (_match, line) => ({ line })
    )) {
      push(
        'no-whole-slice-selector',
        'warning',
        m.line,
        'Select narrow primitives or createSelector outputs instead of an entire Redux slice.'
      );
    }
  }

  if (isCss) {
    for (const m of collectRegexMatches(content, /\btransition-all\b/g, (_match, line) => ({ line }))) {
      push('no-transition-all', 'error', m.line, 'Avoid transition-all in CSS; use compositor-only properties.');
    }
    for (const m of collectRegexMatches(content, /animation-duration\s*:\s*0\.01ms/g, (_match, line) => ({ line }))) {
      push(
        'no-001ms-reduced-motion-hack',
        'error',
        m.line,
        'Avoid global animation-duration: 0.01ms hacks; use motion-reduce:animate-none or 100ms fade.'
      );
    }
  }

  if (isI18n) {
    // 16. ASCII "..." inside quoted string literals in es.ts (must be typographic ellipsis …)
    for (const m of collectRegexMatches(
      content,
      /(['"])(?:(?!\1|\\).|\\.)*\.\.\.(?:(?!\1|\\).|\\.)*\1/g,
      (match, line) => ({ line, text: match[0] })
    )) {
      push(
        'use-typographic-ellipsis',
        'error',
        m.line,
        `Use typographic ellipsis "…" instead of "..." in ${m.text}.`
      );
    }
  }

  return violations;
}

function collectFilesFromTarget(targetPath) {
  const abs = path.isAbsolute(targetPath) ? targetPath : path.resolve(REPO_ROOT, targetPath);
  if (!fs.existsSync(abs)) return [];
  const stat = fs.statSync(abs);
  if (stat.isFile()) return [abs];
  const out = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name.startsWith('.next')) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(tsx|ts|css)$/.test(entry.name)) out.push(full);
    }
  };
  walk(abs);
  return out;
}

function collectGitDiffFiles() {
  const output = execSync('git status --porcelain', { cwd: REPO_ROOT, encoding: 'utf8' });
  const files = [];
  for (const rawLine of output.split(/\r?\n/)) {
    if (!rawLine.trim()) continue;
    const status = rawLine.slice(0, 2);
    if (status.includes('D')) continue;
    let rel = rawLine.slice(3).trim();
    if (rel.includes(' -> ')) rel = rel.split(' -> ').pop().trim();
    rel = rel.replace(/^"(.*)"$/, '$1');
    if (rel.startsWith('apps/databi-client/src/') && /\.(tsx|ts|css)$/.test(rel)) {
      const abs = path.join(REPO_ROOT, rel);
      if (fs.existsSync(abs)) files.push(abs);
    }
  }
  return files;
}

export function syncSkillMirror() {
  const srcRoot = AGENTS_SKILL_ROOT;
  const destRoot = GITHUB_SKILL_ROOT;

  const copyRecursive = (srcDir, destDir) => {
    fs.mkdirSync(destDir, { recursive: true });
    const srcEntries = new Set(fs.readdirSync(srcDir));
    if (fs.existsSync(destDir)) {
      for (const existing of fs.readdirSync(destDir)) {
        if (!srcEntries.has(existing)) {
          fs.rmSync(path.join(destDir, existing), { recursive: true, force: true });
        }
      }
    }
    for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
      const srcPath = path.join(srcDir, entry.name);
      const destPath = path.join(destDir, entry.name);
      if (entry.isDirectory()) {
        copyRecursive(srcPath, destPath);
      } else {
        fs.copyFileSync(srcPath, destPath);
      }
    }
  };
  copyRecursive(srcRoot, destRoot);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  const args = process.argv.slice(2);
  if (args.includes('--sync-mirror')) {
    syncSkillMirror();
    console.log(`Synced skill mirror: ${normalizeRel(path.relative(REPO_ROOT, GITHUB_SKILL_ROOT))}`);
    process.exit(0);
  }

  const asJson = args.includes('--json');
  const useDiff = args.includes('--diff');
  const targets = args.filter((arg) => !arg.startsWith('--'));
  const files = useDiff
    ? collectGitDiffFiles()
    : targets.flatMap((target) => collectFilesFromTarget(target));

  if (files.length === 0) {
    console.log(asJson ? JSON.stringify({ filesChecked: 0, violations: [] }) : 'No matching files to audit.');
    process.exit(0);
  }

  const allViolations = [];
  let totalLines = 0;
  for (const absFile of files) {
    const content = fs.readFileSync(absFile, 'utf8');
    totalLines += content.split(/\r?\n/).length;
    const relFile = normalizeRel(path.relative(REPO_ROOT, absFile));
    allViolations.push(...auditContent(relFile, content));
  }

  const errors = allViolations.filter((v) => v.severity === 'error');
  const warnings = allViolations.filter((v) => v.severity === 'warning');
  const kloc = Math.max(totalLines / 1000, 0.001);
  const density = Number((allViolations.length / kloc).toFixed(2));

  if (asJson) {
    console.log(
      JSON.stringify(
        {
          filesChecked: files.length,
          totalLines,
          errorCount: errors.length,
          warningCount: warnings.length,
          violationDensityPerKloc: density,
          violations: allViolations,
        },
        null,
        2
      )
    );
  } else {
    console.log(
      `DATABI UI Invariant Audit: ${files.length} files (${totalLines} lines) -> ${errors.length} errors, ${warnings.length} warnings (density: ${density}/KLOC)`
    );
    for (const v of allViolations) {
      console.log(`  [${v.severity.toUpperCase()}] ${v.file}:${v.line} (${v.rule}) ${v.message}`);
    }
  }

  process.exit(errors.length > 0 ? 1 : 0);
}
