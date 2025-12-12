"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TypeOfOriginEnum = exports.DataSourceStatusEnum = void 0;
var DataSourceStatusEnum;
(function (DataSourceStatusEnum) {
    DataSourceStatusEnum[DataSourceStatusEnum["inactive"] = 0] = "inactive";
    DataSourceStatusEnum[DataSourceStatusEnum["active"] = 1] = "active";
    DataSourceStatusEnum[DataSourceStatusEnum["syncing"] = 2] = "syncing";
    DataSourceStatusEnum[DataSourceStatusEnum["error"] = 3] = "error";
    DataSourceStatusEnum[DataSourceStatusEnum["incomplete"] = 4] = "incomplete";
    DataSourceStatusEnum[DataSourceStatusEnum["unknown"] = 5] = "unknown";
})(DataSourceStatusEnum || (exports.DataSourceStatusEnum = DataSourceStatusEnum = {}));
// Enum para origen de datos
var TypeOfOriginEnum;
(function (TypeOfOriginEnum) {
    TypeOfOriginEnum[TypeOfOriginEnum["quickbooks_desktop"] = 0] = "quickbooks_desktop";
})(TypeOfOriginEnum || (exports.TypeOfOriginEnum = TypeOfOriginEnum = {}));
