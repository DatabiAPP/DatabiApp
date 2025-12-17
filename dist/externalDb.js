"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TypeOfOriginEnum = exports.AutomaticSyncModeEnum = exports.SyncModeEnum = exports.DataSourceStatusEnum = void 0;
var DataSourceStatusEnum;
(function (DataSourceStatusEnum) {
    DataSourceStatusEnum[DataSourceStatusEnum["inactive"] = 0] = "inactive";
    DataSourceStatusEnum[DataSourceStatusEnum["active"] = 1] = "active";
    DataSourceStatusEnum[DataSourceStatusEnum["syncing"] = 2] = "syncing";
    DataSourceStatusEnum[DataSourceStatusEnum["error"] = 3] = "error";
    DataSourceStatusEnum[DataSourceStatusEnum["incomplete"] = 4] = "incomplete";
    DataSourceStatusEnum[DataSourceStatusEnum["unknown"] = 5] = "unknown";
})(DataSourceStatusEnum || (exports.DataSourceStatusEnum = DataSourceStatusEnum = {}));
var SyncModeEnum;
(function (SyncModeEnum) {
    SyncModeEnum[SyncModeEnum["inactive"] = 0] = "inactive";
    SyncModeEnum[SyncModeEnum["manual"] = 1] = "manual";
    SyncModeEnum[SyncModeEnum["automatic"] = 2] = "automatic";
})(SyncModeEnum || (exports.SyncModeEnum = SyncModeEnum = {}));
var AutomaticSyncModeEnum;
(function (AutomaticSyncModeEnum) {
    AutomaticSyncModeEnum[AutomaticSyncModeEnum["daily"] = 0] = "daily";
    AutomaticSyncModeEnum[AutomaticSyncModeEnum["weekly"] = 1] = "weekly";
    AutomaticSyncModeEnum[AutomaticSyncModeEnum["monthly"] = 2] = "monthly";
})(AutomaticSyncModeEnum || (exports.AutomaticSyncModeEnum = AutomaticSyncModeEnum = {}));
// Enum para origen de datos
var TypeOfOriginEnum;
(function (TypeOfOriginEnum) {
    TypeOfOriginEnum[TypeOfOriginEnum["quickbooks_desktop"] = 0] = "quickbooks_desktop";
})(TypeOfOriginEnum || (exports.TypeOfOriginEnum = TypeOfOriginEnum = {}));
