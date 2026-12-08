import { Package, Truck, Users } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { REPORTS_PATH } from './navbarSchema';

export const reportCategoryKeys = ['clients', 'articles', 'providers'] as const;
export type ReportCategoryKey = (typeof reportCategoryKeys)[number];

export type ReportItem = {
  reportKeys: readonly string[];
  icon: LucideIcon;
  href: string;
  disabled?: boolean;
};

export const reportsSchema: Record<ReportCategoryKey, ReportItem> = {
  clients: {
    reportKeys: [
      'invoices',
      'total-billing',
      'sales',
      'billing-payments-by-customer',
      'customer-list',
      'accounts-receivable-aging',
      'customers-without-sales',
    ],
    icon: Users,
    href: `${REPORTS_PATH}/clientes`,
  },
  articles: {
    reportKeys: ['item-list', 'item-costs', 'items-without-sales'],
    icon: Package,
    href: `${REPORTS_PATH}/articulos`,
  },
  providers: {
    reportKeys: [],
    icon: Truck,
    href: `${REPORTS_PATH}/proveedores`,
    disabled: true,
  },
};
