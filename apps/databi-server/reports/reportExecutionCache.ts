import type { Response } from 'express';
import { type ClientSession, Types } from 'mongoose';
import { stableSerializeQuery } from '@ikxvxn/databi-sharedtypes';
import { Company } from '../models/companyModel.js';
import { logger } from '../utils/logger.js';

export const REPORT_DATA_REVISION_HEADER = 'X-Databi-Report-Rev';

const DEFAULT_CACHE_TTL_MS = 45_000;
const DEFAULT_MAX_ENTRIES = 64;
const DEFAULT_MAX_TOTAL_BYTES = 64 * 1024 * 1024;
const DEFAULT_MAX_ENTRY_BYTES = 10 * 1024 * 1024;

const VIEW_ONLY_FILTER_KEYS = new Set([
  'page',
  'pageSize',
  'search',
  'sortBy',
  'sortDirection',
  'currency',
  'comparison',
]);

function envPositiveInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function isCacheDisabled(): boolean {
  return process.env.REPORT_CACHE_DISABLED === 'true';
}

export interface ReportCacheStats {
  entries: number;
  inFlight: number;
  totalBytes: number;
  hits: number;
  misses: number;
  evictions: number;
  oversizedSkips: number;
}

export interface ReportCacheEntryMeta {
  companyId: string;
  ttlMs?: number;
}

export interface ReportExecutionCacheStore {
  get<T>(key: string): T | undefined;
  set<T>(key: string, value: T, meta: ReportCacheEntryMeta): void;
  getOrCompute<T>(
    key: string,
    compute: () => Promise<T>,
    meta: ReportCacheEntryMeta
  ): Promise<T>;
  invalidateCompany(companyId: string): void;
  clear(): void;
  getStats(): ReportCacheStats;
}

interface StoredCacheEntry {
  companyId: string;
  value: unknown;
  bytes: number;
  expiresAt: number;
}

/**
 * Fast approximate heap-size estimator that short-circuits as soon as `limit`
 * is exceeded, avoiding full JSON serialization on oversized report outputs.
 */
function estimateApproxBytes(value: unknown, limit: number): number {
  const seen = new Set<object>();
  let total = 0;
  const visit = (node: unknown): void => {
    if (total > limit || node === null || node === undefined) return;
    const type = typeof node;
    if (type === 'string') {
      total += 16 + (node as string).length * 2;
      return;
    }
    if (type === 'number' || type === 'boolean') {
      total += 8;
      return;
    }
    if (type !== 'object') {
      total += 16;
      return;
    }
    if (node instanceof Date) {
      total += 32;
      return;
    }
    const obj = node as object;
    if (seen.has(obj)) return;
    seen.add(obj);
    const approxHint = (obj as { __approxBytes?: unknown }).__approxBytes;
    if (typeof approxHint === 'number' && Number.isFinite(approxHint) && approxHint > 0) {
      total += approxHint;
    }
    if (Array.isArray(obj)) {
      total += 32 + obj.length * 8;
      for (let i = 0; i < obj.length && total <= limit; i += 1) {
        visit(obj[i]);
      }
      return;
    }
    if (obj instanceof Map) {
      total += 48 + obj.size * 16;
      for (const [k, v] of obj) {
        if (total > limit) break;
        visit(k);
        visit(v);
      }
      return;
    }
    if (obj instanceof Set) {
      total += 48 + obj.size * 8;
      for (const v of obj) {
        if (total > limit) break;
        visit(v);
      }
      return;
    }
    total += 32;
    for (const [k, v] of Object.entries(obj)) {
      if (total > limit) break;
      total += 16 + k.length * 2;
      visit(v);
    }
  };
  visit(value);
  return total;
}

export class InMemoryReportExecutionCacheStore implements ReportExecutionCacheStore {
  private readonly entries = new Map<string, StoredCacheEntry>();
  private readonly inFlight = new Map<string, Promise<unknown>>();
  private totalBytes = 0;
  private hits = 0;
  private misses = 0;
  private evictions = 0;
  private oversizedSkips = 0;

  private readonly defaultTtlMs: number;
  private readonly maxEntries: number;
  private readonly maxTotalBytes: number;
  private readonly maxEntryBytes: number;

  constructor(options: {
    ttlMs?: number;
    maxEntries?: number;
    maxTotalBytes?: number;
    maxEntryBytes?: number;
  } = {}) {
    this.defaultTtlMs = options.ttlMs ?? envPositiveInt('REPORT_CACHE_TTL_MS', DEFAULT_CACHE_TTL_MS);
    this.maxEntries = options.maxEntries ?? envPositiveInt('REPORT_CACHE_MAX_ENTRIES', DEFAULT_MAX_ENTRIES);
    this.maxTotalBytes = options.maxTotalBytes ?? envPositiveInt('REPORT_CACHE_MAX_TOTAL_BYTES', DEFAULT_MAX_TOTAL_BYTES);
    this.maxEntryBytes = options.maxEntryBytes ?? envPositiveInt('REPORT_CACHE_MAX_ENTRY_BYTES', DEFAULT_MAX_ENTRY_BYTES);
  }

  private removeEntry(key: string): void {
    const existing = this.entries.get(key);
    if (!existing) return;
    this.entries.delete(key);
    this.totalBytes = Math.max(0, this.totalBytes - existing.bytes);
  }

  get<T>(key: string): T | undefined {
    if (isCacheDisabled()) return undefined;
    const entry = this.entries.get(key);
    if (!entry) {
      this.misses += 1;
      return undefined;
    }
    if (entry.expiresAt <= Date.now()) {
      this.removeEntry(key);
      this.misses += 1;
      return undefined;
    }
    // Promote to most-recently-used position.
    this.entries.delete(key);
    this.entries.set(key, entry);
    this.hits += 1;
    return entry.value as T;
  }

  set<T>(key: string, value: T, meta: ReportCacheEntryMeta): void {
    if (isCacheDisabled()) return;
    const ttlMs = meta.ttlMs ?? this.defaultTtlMs;
    if (ttlMs <= 0 || this.maxEntries <= 0 || this.maxTotalBytes <= 0) return;

    const bytes = estimateApproxBytes(value, this.maxEntryBytes);
    if (bytes > this.maxEntryBytes || bytes > this.maxTotalBytes) {
      this.oversizedSkips += 1;
      this.removeEntry(key);
      return;
    }

    this.removeEntry(key);
    while (
      this.entries.size >= this.maxEntries ||
      (this.totalBytes + bytes > this.maxTotalBytes && this.entries.size > 0)
    ) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey === undefined) break;
      this.removeEntry(oldestKey);
      this.evictions += 1;
    }

    this.entries.set(key, {
      companyId: meta.companyId,
      value,
      bytes,
      expiresAt: Date.now() + ttlMs,
    });
    this.totalBytes += bytes;
  }

  async getOrCompute<T>(
    key: string,
    compute: () => Promise<T>,
    meta: ReportCacheEntryMeta
  ): Promise<T> {
    if (isCacheDisabled()) return compute();

    const cached = this.get<T>(key);
    if (cached !== undefined) return cached;

    const active = this.inFlight.get(key) as Promise<T> | undefined;
    if (active) return active;

    let promise: Promise<T> | undefined;
    promise = (async () => {
      try {
        const result = await compute();
        if (this.inFlight.get(key) === promise) {
          this.set(key, result, meta);
        }
        return result;
      } finally {
        if (this.inFlight.get(key) === promise) {
          this.inFlight.delete(key);
        }
      }
    })();

    this.inFlight.set(key, promise);
    return promise;
  }

  invalidateCompany(companyId: string): void {
    const prefix = `["${companyId}",`;
    for (const [key, entry] of this.entries.entries()) {
      if (entry.companyId === companyId || key.startsWith(prefix)) {
        this.removeEntry(key);
      }
    }
    for (const key of this.inFlight.keys()) {
      if (key.includes(`"${companyId}"`)) {
        this.inFlight.delete(key);
      }
    }
  }

  clear(): void {
    this.entries.clear();
    this.inFlight.clear();
    this.totalBytes = 0;
    this.hits = 0;
    this.misses = 0;
    this.evictions = 0;
    this.oversizedSkips = 0;
  }

  getStats(): ReportCacheStats {
    return {
      entries: this.entries.size,
      inFlight: this.inFlight.size,
      totalBytes: this.totalBytes,
      hits: this.hits,
      misses: this.misses,
      evictions: this.evictions,
      oversizedSkips: this.oversizedSkips,
    };
  }
}

let activeStore: ReportExecutionCacheStore = new InMemoryReportExecutionCacheStore();

export function getReportExecutionCache(): ReportExecutionCacheStore {
  return activeStore;
}

/** Allows swapping the default in-memory LRU for a Redis/Valkey adapter in multi-instance deployments. */
export function setReportExecutionCacheStore(store: ReportExecutionCacheStore): void {
  activeStore = store;
}

export function stripViewOnlyReportFilters(
  filters: Record<string, unknown>
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(filters)) {
    if (!VIEW_ONLY_FILTER_KEYS.has(key) && value !== undefined) {
      result[key] = value;
    }
  }
  return result;
}

export function buildReportCacheKey(input: {
  companyId: string;
  reportDataRevision: number;
  reportKey: string;
  externalDbId: string;
  filters: Record<string, unknown>;
  companySettings?: unknown;
  lang?: string;
}): string {
  return `rpt:${stableSerializeQuery([
    input.companyId,
    input.reportDataRevision,
    input.reportKey,
    input.externalDbId,
    stripViewOnlyReportFilters(input.filters),
    input.companySettings ?? null,
    input.lang ?? 'es',
  ])}`;
}

export function buildCustomerMetadataCacheKey(input: {
  companyId?: string;
  reportDataRevision?: number;
  externalDbId: string;
}): string {
  return `custmeta:${stableSerializeQuery([
    input.companyId ?? '',
    input.reportDataRevision ?? 0,
    input.externalDbId,
  ])}`;
}

export function formatReportRevision(companyId: string, revision: number): string {
  const safeRevision = Number.isInteger(revision) && revision >= 0 ? revision : 0;
  return `${companyId}:${safeRevision}`;
}

export function setReportRevisionHeader(
  res: Response,
  companyId: string,
  revision: number
): string {
  const formatted = formatReportRevision(companyId, revision);
  if (typeof res.setHeader === 'function') {
    res.setHeader(REPORT_DATA_REVISION_HEADER, formatted);
  }
  if (res.locals) {
    res.locals.reportDataRevision = formatted;
  }
  return formatted;
}

export async function bumpCompanyReportDataRevision(
  companyId: string | Types.ObjectId | undefined | null,
  session?: ClientSession
): Promise<number> {
  const id = companyId ? String(companyId) : '';
  if (!Types.ObjectId.isValid(id)) return 0;
  const updated = await Company.findOneAndUpdate(
    { _id: id },
    { $inc: { reportDataRevision: 1 } },
    { new: true, ...(session ? { session } : {}), projection: { reportDataRevision: 1 } }
  )
    .lean<{ reportDataRevision?: number } | null>()
    .exec();
  activeStore.invalidateCompany(id);
  return updated?.reportDataRevision ?? 0;
}

export async function resolveCompanyReportDataRevision(
  companyId: string
): Promise<number | null> {
  if (!Types.ObjectId.isValid(companyId)) return null;
  const company = await Company.findById(companyId)
    .select('reportDataRevision')
    .lean<{ reportDataRevision?: number } | null>()
    .exec();
  if (!company) return null;
  return company.reportDataRevision ?? 0;
}

export async function attachReportRevisionHeader(
  res: Response,
  companyId: string | undefined | null
): Promise<string | undefined> {
  if (!companyId) return undefined;
  try {
    const revision = await resolveCompanyReportDataRevision(companyId);
    if (revision === null) return undefined;
    return setReportRevisionHeader(res, companyId, revision);
  } catch (error) {
    logger.warn({
      event: 'report.revision_header.failed',
      companyId,
      error: error instanceof Error ? error.message : String(error),
    });
    return undefined;
  }
}
