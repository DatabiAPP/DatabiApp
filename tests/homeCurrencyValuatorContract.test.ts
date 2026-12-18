import type { HomeCurrencyAmountValuator } from '../reports/reportTypes.js';

export function acceptsLegacyAndConfiguredValuation(value: HomeCurrencyAmountValuator) {
  value('Invoice', '$amount', '$currency');
  value('Invoice', '$amount', '$currency', 'TotalAmountInHomeCurrency', {
    baseCurrency: 'USD',
    sourceHomeCurrency: 'CRC',
    currencyWasLinked: '$linked',
  });
}
