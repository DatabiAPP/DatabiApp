# DATABI server

When this repository is opened independently, read [workspace agreements](../AGENTS.md) if present. Feature specifications live in the [global documentation](../../docs/README.md) and are the shared source of truth for FE and BE; update the same feature spec across layers instead of creating app-local copies. Use the [spec-generator skill](../../.github/skills/spec-generator/SKILL.md) to draft or update one and the [spec-implementer skill](../../.github/skills/spec-implementer/SKILL.md) to implement an approved spec. Follow the [constitution](./constitución.md) and [contribution guidance](./CONTRIBUTING.md) for implementation.

Regardless of parent availability, reuse existing services, adapters and shared contracts. Keep user-facing messages in `i18n/es.ts` through `getServerTexts()`. Do not bypass company authorization or publish/deploy implicitly.
