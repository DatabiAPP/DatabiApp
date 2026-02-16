import { TypeOfOriginEnum } from '@ikxvxn/databi-sharedtypes';
import { formatOrigin } from '@/utils/formatOrigin';
import { createEnumMap } from '@/lib/utils';

// Build labels from enum keys
const originLabels: Record<string, string> = {};
for (const key of Object.keys(TypeOfOriginEnum)) {
  if (Number.isNaN(Number(key))) {
    originLabels[key] = formatOrigin(key);
  }
}

export const originTypeMap = createEnumMap(TypeOfOriginEnum, originLabels);

export default originTypeMap;
