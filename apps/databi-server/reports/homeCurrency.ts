import {
  sumReportHomeCurrencyRows,
  type ReportHomeCurrencyValues,
} from '@ikxvxn/databi-sharedtypes';

export function canonicalizeReportDecimal(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 128) return null;
  const match = /^(-?)(\d+)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(value);
  if (!match || match[0] !== value) return null;
  const exponent = Number(match[4] ?? 0);
  if (!Number.isSafeInteger(exponent) || Math.abs(exponent) > 128) return null;
  const digits = match[2] + (match[3] ?? '');
  const point = match[2].length + exponent;
  const integer = (
    point <= 0 ? '0' : digits.slice(0, point) + '0'.repeat(Math.max(0, point - digits.length))
  ).replace(/^0+(?=\d)/, '');
  const fraction = (point <= 0 ? '0'.repeat(-point) + digits : digits.slice(point)).replace(
    /0+$/,
    ''
  );
  const sign = match[1] && (integer !== '0' || fraction) ? '-' : '';
  const result = sign + integer + (fraction ? '.' + fraction : '');
  return fraction.length > 30 || result.length > 128 ? null : result;
}

export function normalizeReportHomeCurrencyValues(
  metadata: ReportHomeCurrencyValues
): ReportHomeCurrencyValues {
  const values = Object.fromEntries(
    Object.entries(metadata.values).map(([key, value]) => [key, canonicalizeReportDecimal(value)])
  );
  const reasons = new Map(Object.entries(metadata.reasons ?? {}));
  for (const [key, value] of Object.entries(metadata.values)) {
    if (value !== null && values[key] === null) reasons.set(key, 'invalid-data');
  }
  return sumReportHomeCurrencyRows([
    { _homeCurrency: { ...metadata, values, reasons: Object.fromEntries(reasons) } },
  ])!;
}

export function getCompleteHomeCurrencyAmount(
  metadata: ReportHomeCurrencyValues,
  key: string
): number | null {
  const value = metadata.values[key];
  if (value === null || metadata.reasons?.[key]) return null;
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : null;
}

export function homeCurrencyFailureReason(rank: unknown) {
  return {
    $switch: {
      branches: [
        { case: { $eq: [rank, 3] }, then: 'invalid-data' },
        { case: { $eq: [rank, 2] }, then: 'unsupported' },
      ],
      default: 'missing-data',
    },
  };
}

export function buildHomeCurrencyGroupFields(keys: readonly string[]) {
  // Sumar valores ya convertidos por documento; contar ausencias evita presentar cero como dato.
  return Object.fromEntries(
    keys.flatMap(key => [
      [`home_${key}`, { $sum: `$_home_${key}` }],
      [`validHome_${key}`, { $sum: { $cond: [{ $ne: [`$_home_${key}`, null] }, 1, 0] } }],
      [`missingHome_${key}`, { $sum: { $cond: [{ $eq: [`$_home_${key}`, null] }, 1, 0] } }],
      [
        `homeFailure_${key}`,
        { $max: { $cond: [{ $eq: [`$_home_${key}`, null] }, `$_homeFailure_${key}`, 0] } },
      ],
    ])
  );
}

export function buildHomeCurrencyProjection(
  keys: readonly string[],
  currency: 'CRC' | 'USD' | 'EUR' = 'CRC'
) {
  // Si quedan importes recuperables, conservar su suma y motivo de parcial; ninguno valido => null.
  return {
    currency,
    values: Object.fromEntries(
      keys.map(key => [
        key,
        {
          $cond: [
            { $and: [{ $eq: [`$validHome_${key}`, 0] }, { $gt: [`$missingHome_${key}`, 0] }] },
            null,
            { $toString: `$home_${key}` },
          ],
        },
      ])
    ),
    reasons: Object.fromEntries(
      keys.map(key => [
        key,
        {
          $cond: [
            { $gt: [`$missingHome_${key}`, 0] },
            homeCurrencyFailureReason(`$homeFailure_${key}`),
            '$$REMOVE',
          ],
        },
      ])
    ),
  };
}

export function buildHomeCurrencyRowProjection(
  keys: readonly string[],
  currency: 'CRC' | 'USD' | 'EUR' = 'CRC'
) {
  return {
    currency,
    values: Object.fromEntries(
      keys.map(key => [
        key,
        { $convert: { input: `$_home_${key}`, to: 'string', onError: null, onNull: null } },
      ])
    ),
    reasons: Object.fromEntries(
      keys.map(key => [
        key,
        {
          $cond: [
            { $eq: [`$_home_${key}`, null] },
            homeCurrencyFailureReason(`$_homeFailure_${key}`),
            '$$REMOVE',
          ],
        },
      ])
    ),
  };
}
