import { CLIENT_REPORT_SOURCE_TABLE } from '@ikxvxn/databi-sharedtypes';

export interface ClientReportDefinition {
  key: string;
  endpoint: string;
  requiredSourceTable: string;
}

export const clientReports: ClientReportDefinition[] = [
  {
    key: 'prueba',
    endpoint: '/reports/invoices',
    requiredSourceTable: CLIENT_REPORT_SOURCE_TABLE,
  },
];