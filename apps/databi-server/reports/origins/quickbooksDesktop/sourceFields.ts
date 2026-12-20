import { billingSourceFields } from '@ikxvxn/databi-sharedtypes';
import type { BillingSourceFields } from '../../reportTypes.js';
import { quickBooksAmountCompilation } from './homeCurrency.js';

export const quickBooksDesktopBillingSourceFields: BillingSourceFields = {
  amountCompilation: quickBooksAmountCompilation,
  date: billingSourceFields.date,
  currencyName: billingSourceFields.currencyName,
  currencyId: billingSourceFields.currencyId,
};
