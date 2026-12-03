import { randomUUID } from 'node:crypto';
import { waitUntil } from '@vercel/functions';
import type { LogActor, LogChange } from '@ikxvxn/databi-sharedtypes';
import { getCompanyIdsForUser } from './authorizationService.js';
import { recordCompanyLog } from './logService.js';
import { logger } from '../utils/logger.js';

type UserActivityInput = {
  targetUserId: string;
  actor?: LogActor;
  actionCode: string;
  result?: 'success' | 'failure';
  correlationId?: string;
  changes?: readonly LogChange[];
  companyId?: string;
  resourceId?: string;
  resourceLabel?: string;
};

/**
 * Queue company-scoped account activity after the account mutation has committed.
 * Each event belongs to one Company tenant; all businesses associated with that Company share
 * its `logs` collection. Accounts in multiple Companies are recorded once in each Company tenant.
 */
export function recordUserActivity(input: UserActivityInput): Promise<void> {
  const write = async () => {
    const companyIds = input.companyId
      ? [input.companyId]
      : await getCompanyIdsForUser(input.targetUserId);
    if (!companyIds.length) return;
    const eventId = randomUUID();
    await Promise.allSettled([...new Set(companyIds)].map(async companyId => {
      try {
        await recordCompanyLog({
          eventId,
          companyId,
          category: 'users',
          actionCode: input.actionCode,
          result: input.result ?? 'success',
          actor: input.actor ?? { type: 'system' },
          entity: {
            type: 'managed_user',
            id: input.resourceId ?? input.targetUserId,
            ...(input.resourceLabel ? { label: input.resourceLabel } : {}),
          },
          ...(input.correlationId ? { correlationId: input.correlationId } : {}),
          ...(input.changes?.length ? { changes: input.changes } : {}),
        });
      } catch (error) {
        reportFailure(error, companyId);
      }
    }));
  };

  const reportFailure = (error: unknown, companyId?: string) => {
    logger.error({
      event: 'company_activity.account_write_failed',
      companyId,
      actionCode: input.actionCode,
      correlationId: input.correlationId,
      code: (error as { code?: string })?.code,
    });
  };
  const work = () => write().catch(reportFailure);
  if (process.env.VERCEL) {
    const task = work();
    waitUntil(task);
    return task;
  }
  return new Promise(resolve => {
    setImmediate(() => void work().then(resolve));
  });
}
