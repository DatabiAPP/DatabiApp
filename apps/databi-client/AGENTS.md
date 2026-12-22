# DATABI client

When this repository is opened independently, read [workspace agreements](../../AGENTS.md) if present. Feature specifications live in the [global documentation](../../docs/README.md) and are the shared source of truth for FE and BE; update the same feature spec across layers instead of creating app-local copies. Use the [spec-generator skill](../../.github/skills/spec-generator/SKILL.md) to draft or update one and the [spec-implementer skill](../../.github/skills/spec-implementer/SKILL.md) to implement an approved spec. Follow the [constitution](./constitución.md) and [contribution guidance](./CONTRIBUTING.md) for implementation.

Regardless of parent availability, reuse existing components, hooks and design tokens; keep user-facing strings in `src/i18n/es.ts` through `getLocaleTexts()` or translated props. Do not create a second design or translation system.
