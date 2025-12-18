import { TypeOfOriginEnum } from '@ikxvxn/databi-sharedtypes';
import { formatOrigin } from '@/utils/formatOrigin';

export const originTypeMap = new Map<number, string>();
const enumObj = TypeOfOriginEnum as unknown as Record<string, string | number>;
for (const key of Object.keys(enumObj).filter((k) => Number.isNaN(Number(k)))) {
  const val = enumObj[key] as number;
  originTypeMap.set(val, formatOrigin(key));
}

export default originTypeMap;
