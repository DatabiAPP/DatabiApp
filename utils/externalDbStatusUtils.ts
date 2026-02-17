import SyncLockManager from './syncLockManager.ts';
import { DataSourceStatusEnum, type ITable } from '@ikxvxn/databi-sharedtypes';

export function getExternalDbStatusText(db: {
  _id: unknown;
  status: DataSourceStatusEnum;
  tables?: ITable[];
}): keyof typeof DataSourceStatusEnum {
  const lockManager = SyncLockManager.getInstance();
  const isLocked = lockManager.isLocked(String(db._id));
  const hasUnsyncedTables = db.tables?.some((t) => !t.initiallySynced) ?? false;

  if (isLocked || hasUnsyncedTables) {
    return DataSourceStatusEnum[DataSourceStatusEnum.syncing] as keyof typeof DataSourceStatusEnum;
  }

  return DataSourceStatusEnum[db.status] as keyof typeof DataSourceStatusEnum;
}
