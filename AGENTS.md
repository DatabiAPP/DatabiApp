# DATABI Monorepo — Workspace Agreements

This workspace coordinates three coupled packages — [`apps/databi-client`](apps/databi-client/AGENTS.md), [`apps/databi-server`](apps/databi-server/AGENTS.md), and [`packages/sharedtypes`](packages/sharedtypes/AGENTS.md) — under a single canonical documentation set.

## Shared Specifications & Constitutions

- Canonical specs live exclusively in [`docs/features/`](docs/README.md), indexed by [Feature Navigation](docs/features/2026-11-28-Navegacion-de-features/requerimientos.md). Never create package-local feature docs.
- **Prospective English-by-default spec rule (2026-12-25 onward):** All newly authored canonical specs — including folder slugs (`YYYY-MM-DD-<english-kebab-slug>`), headings, prose, TODOs, and global index labels — must automatically be written in English without asking. Keep only the three required filenames (`plan.md`, `requerimientos.md`, `validacion.md`) and verbatim quoted Spanish UI strings, routes, and code identifiers.
- Treat each package's `constitución.md` as an immutable contract unless explicitly amended by the user (`apps/databi-client/constitución.md`, `apps/databi-server/constitución.md`, `packages/sharedtypes/constitución.md`).

## Workflow Skills (Repo Coordination)

- **Workday health & Graphify refresh:** [start-workday](.github/skills/start-workday/SKILL.md)
- **Author or update canonical specs:** [spec-generator](.github/skills/spec-generator/SKILL.md)
- **Implement approved specs end-to-end:** [spec-implementer](.github/skills/spec-implementer/SKILL.md)
- **Plan and verify security on changes:** [cybersecurity-code-audit](.github/skills/cybersecurity-code-audit/SKILL.md) (required by both spec workflows)
- **Audit the existing application on demand:** [app-audit](.github/skills/app-audit/SKILL.md)
- **UI design system, component reuse, new sections, modals, loading/motion, & Spanish i18n/audit contracts:** [databi-app-guide](.github/skills/databi-app-guide/SKILL.md) (synced mirror in `.agents/skills/databi-app-guide/SKILL.md`)
- **Minimal diff discipline:** [ponytail](.github/skills/ponytail/SKILL.md)

## Quick Checks (Windows PowerShell)

- SharedTypes build (never `run build`): `pnpm --filter './packages/sharedtypes' exec tsup --clean`
- UI static invariant audit on modified files: `npm --prefix apps/databi-client run audit:ui`
- Skill competence suite: `pnpm run skill:eval`
- Docs integrity across all three packages: run `node --test featureDocs.test.cjs` inside each workspace sequentially.
