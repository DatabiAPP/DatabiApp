import { DataSource } from '@/config/pagesSchema';

export const mockDataSources: DataSource[] = [
  {
    id: '691a6340fb8f9654ce33afa0',
    name: 'External DB - Finanzas',
    typeOfOrigin: 'quickbooks_desktop',
    endpointUrl: 'https://connect.skyvia.com/4v65xnl0',
    status: 'active',
    tables: [
      {
        name: 'Invoice',
        params: [
          { name: 'RefNumber', alias: 'Num. Referencia', type: 'string', isKey: false },
          { name: 'TimeModified', type: 'date', isKey: false },
          { name: 'Id', alias: 'Origin Id', type: 'String', isKey: true },
          { name: 'TxnDate', alias: 'Fecha de Transacción', type: 'date', isKey: false },
          { name: 'CustomerName', alias: 'Cliente', type: 'string', isKey: false },
        ],
        initiallySynced: true,
        progressiveSyncField: 'TimeModified',
        lastSync: '2025-11-17T21:54:35.000Z',
      },
    ],
    createdAt: '2025-11-16T23:50:24.290Z',
  },
  {
    id: '691a6341fb8f9654ce33afa1',
    name: 'SAP Inventario',
    typeOfOrigin: 'sap_business_one',
    endpointUrl: 'https://connect.sap.com/inventario',
    status: 'error',
    tables: [
      {
        name: 'Stock',
        params: [
          { name: 'ItemCode', type: 'string', isKey: true },
          { name: 'Warehouse', type: 'string', isKey: false },
        ],
        initiallySynced: false,
        progressiveSyncField: 'LastUpdate',
        lastSync: '2025-11-17T20:00:00.000Z',
      },
    ],
    createdAt: '2025-11-16T23:51:24.290Z',
  },
  {
    id: '691a6342fb8f9654ce33afa2',
    name: 'NetSuite CRM',
    typeOfOrigin: 'oracle_netsuite',
    endpointUrl: 'https://connect.netsuite.com/crm',
    status: 'inactive',
    tables: [
      {
        name: 'Customer',
        params: [
          { name: 'CustomerId', type: 'string', isKey: true },
          { name: 'Name', type: 'string', isKey: false },
        ],
        initiallySynced: true,
        progressiveSyncField: 'LastContact',
        lastSync: '2025-11-16T18:30:05.000Z',
      },
    ],
    createdAt: '2025-11-16T23:52:24.290Z',
  },
  {
    id: '691a6343fb8f9654ce33afa3',
    name: 'MySQL Históricos',
    typeOfOrigin: 'mysql',
    endpointUrl: 'https://connect.mysql.com/historicos',
    status: 'syncing',
    tables: [
      {
        name: 'Historial',
        params: [
          { name: 'RecordId', type: 'string', isKey: true },
          { name: 'Date', type: 'date', isKey: false },
        ],
        initiallySynced: false,
        progressiveSyncField: 'Date',
        lastSync: '2025-09-15T10:00:00.000Z',
      },
    ],
    createdAt: '2025-11-16T23:53:24.290Z',
  },
  {
    id: '691a6344fb8f9654ce33afa4',
    name: 'PostgreSQL Analytics',
    typeOfOrigin: 'postgresql',
    endpointUrl: 'https://connect.postgresql.com/analytics',
    status: 'active',
    tables: [
      {
        name: 'Analytics',
        params: [
          { name: 'SessionId', type: 'string', isKey: true },
          { name: 'Timestamp', type: 'date', isKey: false },
        ],
        initiallySynced: true,
        progressiveSyncField: 'Timestamp',
        lastSync: '2025-11-17T03:15:30.000Z',
      },
    ],
    createdAt: '2025-11-16T23:54:24.290Z',
  },
  {
    id: '691a6345fb8f9654ce33afa5',
    name: 'MongoDB Logs',
    typeOfOrigin: 'mongodb',
    endpointUrl: 'https://connect.mongodb.com/logs',
    status: 'error',
    tables: [
      {
        name: 'Logs',
        params: [
          { name: 'LogId', type: 'string', isKey: true },
          { name: 'Level', type: 'string', isKey: false },
        ],
        initiallySynced: false,
        progressiveSyncField: 'LogId',
        lastSync: '2025-11-17T02:45:00.000Z',
      },
    ],
    createdAt: '2025-11-16T23:55:24.290Z',
  },
];
