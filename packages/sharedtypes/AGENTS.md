# DATABI shared types

When this repository is opened independently, read [workspace agreements](../AGENTS.md) if present. Feature specifications live in the [global documentation](../../docs/README.md) and are the shared source of truth for FE, BE and public contracts; update the same feature spec across layers instead of creating package-local copies. Use the [spec-generator skill](../../.github/skills/spec-generator/SKILL.md) to draft or update one and the [spec-implementer skill](../../.github/skills/spec-implementer/SKILL.md) to implement an approved spec. Follow the [constitution](./constitución.md) and [contribution guidance](./CONTRIBUTING.md) for implementation.

Regardless of parent availability, preserve public contracts and trace affected client/server consumers when available. Run focused existing tests. Package release scripts publish externally: do not run them without explicit authorization.
