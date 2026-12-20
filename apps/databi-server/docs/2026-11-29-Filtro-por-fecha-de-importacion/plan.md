# Plan: Data import date filter

[Requirements](requerimientos.md) · [Validation](validacion.md) · [Constitution](../../constitución.md)

## Implementation and rollout

1. Attach metadata in the [existing import pipeline](../../externalDbHelpers/externalDbGenericMaster.ts). Populate it on insert only, using the [metadata helper](../../utils/importDateMetadata.ts); preserve the timestamp on upserts and reject caller-supplied values.
2. Extend SharedTypes and the [table data service](../../services/tableDataService.ts). Use the [date utility](../../utils/dateUtils.ts) for time-zone validation and local-day bounds. Use an indexed range query in the tenant collection; check query plans and latency on representative populated tables before promotion.
3. Enable the Viewer controls after write support and indexes are available. Keep labels localized and use `getServerTexts()` for Server validation errors. During rollback, disable the filter without removing collected timestamps.

## One-time synthetic seed

The [backfill script](../../scripts/backfill-import-dates.ts) only visits tracked QuickBooks rows with no `importedAt`. In deterministic tenant database, collection, and `_id` order, assign the first half to 2026-11-27 and the remainder to 2026-11-28 at noon in `America/Costa_Rica`. Preserve existing timestamps. Run `npm run backfill:import-dates` to inspect counts without writes. The `-- --apply` form writes data and requires pausing QuickBooks syncs. These are synthetic seed dates, not reconstructed historical import dates.
