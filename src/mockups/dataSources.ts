import { DataSource } from '@/config/pagesSchema';

export const mockDataSources: DataSource[] = [
  {
    id: '1',
    name: 'Conexión QuickBooks Ventas',
    type: 'QuickBooks',
    status: 'active',
    lastSync: '2023-10-27 02:00:15',
  },
  {
    id: '2',
    name: 'Integración SAP Inventario',
    type: 'SAP Business One',
    status: 'syncing',
    lastSync: '2023-10-27 01:00:00',
  },
  {
    id: '3',
    name: 'NetSuite CRM (Clientes)',
    type: 'Oracle NetSuite',
    status: 'error',
    lastSync: '2023-10-26 11:30:05',
  },
  {
    id: '4',
    name: 'Conexión MySQL Históricos',
    type: 'MySQL',
    status: 'inactive',
    lastSync: '2023-09-15 10:00:00',
  },
  {
    id: '5',
    name: 'PostgreSQL Analytics',
    type: 'PostgreSQL',
    status: 'active',
    lastSync: '2023-10-27 03:15:30',
  },
  {
    id: '6',
    name: 'MongoDB Logs del Sistema',
    type: 'MongoDB',
    status: 'syncing',
    lastSync: '2023-10-27 02:45:00',
  },
];
