"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.defaultTablesByExternalDb = void 0;
const externalDb_1 = require("./externalDb");
exports.defaultTablesByExternalDb = {
    [externalDb_1.TypeOfOriginEnum.quickbooks_desktop]: [
        {
            table: 'Customer',
            progressiveSyncField: 'TimeModified',
            fields: [
                { name: 'ListID', type: 'string', isKey: true },
                { name: 'Name', type: 'string' },
                { name: 'FullName', type: 'string' },
                { name: 'IsActive', type: 'boolean' },
                { name: 'Balance', type: 'number' },
                { name: 'OpenBalance', type: 'number' },
                { name: 'CompanyName', type: 'string' },
                { name: 'Phone', type: 'string' },
                { name: 'Email', type: 'string' },
                { name: 'TimeModified', type: 'date' },
            ],
        },
        {
            table: 'Invoice',
            progressiveSyncField: 'TimeModified',
            fields: [
                { name: 'TxnID', type: 'string', isKey: true },
                { name: 'RefNumber', type: 'string' },
                { name: 'CustomerRef_ListID', type: 'string' },
                { name: 'TxnDate', type: 'date' },
                { name: 'DueDate', type: 'date' },
                { name: 'AmountDue', type: 'number' },
                { name: 'BalanceRemaining', type: 'number' },
                { name: 'IsPaid', type: 'boolean' },
                { name: 'Memo', type: 'string' },
                { name: 'TimeModified', type: 'date' },
            ],
        },
        {
            table: 'Item',
            progressiveSyncField: 'TimeModified',
            fields: [
                { name: 'ListID', type: 'string', isKey: true },
                { name: 'Name', type: 'string' },
                { name: 'FullName', type: 'string' },
                { name: 'IsActive', type: 'boolean' },
                { name: 'SalesDesc', type: 'string' },
                { name: 'SalesPrice', type: 'number' },
                { name: 'PurchaseDesc', type: 'string' },
                { name: 'PurchaseCost', type: 'number' },
                { name: 'IncomeAccountRef_ListID', type: 'string' },
                { name: 'TimeModified', type: 'date' },
            ],
        },
        {
            table: 'Account',
            progressiveSyncField: 'TimeModified',
            fields: [
                { name: 'ListID', type: 'string', isKey: true },
                { name: 'Name', type: 'string' },
                { name: 'FullName', type: 'string' },
                { name: 'AccountType', type: 'string' },
                { name: 'AccountNumber', type: 'string' },
                { name: 'IsActive', type: 'boolean' },
                { name: 'Balance', type: 'number' },
                { name: 'OpenBalance', type: 'number' },
                { name: 'Description', type: 'string' },
                { name: 'TimeModified', type: 'date' },
            ],
        },
        {
            table: 'Vendor',
            progressiveSyncField: 'TimeModified',
            fields: [
                { name: 'ListID', type: 'string', isKey: true },
                { name: 'Name', type: 'string' },
                { name: 'FullName', type: 'string' },
                { name: 'IsActive', type: 'boolean' },
                { name: 'CompanyName', type: 'string' },
                { name: 'Phone', type: 'string' },
                { name: 'Email', type: 'string' },
                { name: 'Balance', type: 'number' },
                { name: 'OpenBalance', type: 'number' },
                { name: 'TimeModified', type: 'date' },
            ],
        },
    ],
};
