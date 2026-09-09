import { Warehouse, Truck, Users, ShieldCheck, Bell, FileText, LucideIcon } from 'lucide-react';
import { REPORTS_PATH } from './navbarSchema';

export type ReportItem = {
  key: string;
  icon: LucideIcon;
  href: string;
  disabled?: boolean;
};

export const reportsSchema: ReportItem[] = [
  {
    key: 'clients',
    icon: Users,
    href: `${REPORTS_PATH}/clientes`,
  },
  {
    key: 'inventory',
    icon: Warehouse,
    href: `${REPORTS_PATH}/articulos`,
    disabled: true,
  },
  {
    key: 'providers',
    icon: Truck,
    href: `${REPORTS_PATH}/proveedores`,
    disabled: true,
  },
];
