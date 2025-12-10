import SyncLockManager from './syncLockManager.ts';
import { DataSourceStatusEnum } from '@ikxvxn/databi-sharedtypes';

export function getExternalDbStatusText(db: {
  _id: any;
  status: DataSourceStatusEnum;
}): keyof typeof DataSourceStatusEnum {
  const lockManager = SyncLockManager.getInstance();
  const isSyncing = lockManager.isLocked(String(db._id));
  if (isSyncing) return DataSourceStatusEnum[2] as keyof typeof DataSourceStatusEnum;
  return DataSourceStatusEnum[db.status] as keyof typeof DataSourceStatusEnum;
}
