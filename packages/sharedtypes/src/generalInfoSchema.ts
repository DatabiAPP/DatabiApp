import { TypeOfOriginEnum } from "./externalDb";
import { defaultTablesByExternalDb } from "./defaultTablesByExternalDb";
import { CUSTOMER_CONTACT_EMAIL_PARAM } from "./emailFormat";

/**
 * Composición y orden de la vista "Información General" de una fila, por origen
 * (`TypeOfOriginEnum`) y nombre de tabla. NO define labels/textos — esos ya se
 * resuelven con `getTableAliasEntry` de `tableAliases.ts` (`fields`/`paramAliases`).
 * Este archivo solo dice QUÉ campos/params mostrar y en QUÉ orden.
 */
export interface IGeneralInfoFieldItem {
  kind: "field";
  key: string; // nombre físico del campo, ej. "Id", "FullName"
}

export interface IGeneralInfoParamItem {
  kind: "param";
  name: string; // nombre del VirtualParam, ej. "alias", "country"
}

export interface IGeneralInfoGeoPartItem {
  kind: "geoPart";
  paramName: string; // nombre del VirtualParam de tipo geolocation, ej. "location"
  part: "provincia" | "canton" | "distrito";
}

export type IGeneralInfoItem =
  IGeneralInfoFieldItem | IGeneralInfoParamItem | IGeneralInfoGeoPartItem;

export type GeneralInfoByOrigin = Partial<
  Record<TypeOfOriginEnum, Record<string, IGeneralInfoItem[]>>
>;

export const generalInfoSchemaByOrigin: GeneralInfoByOrigin = {
  [TypeOfOriginEnum.quickbooks_desktop]: {
    Customer: [
      { kind: "field", key: "Id" },
      { kind: "field", key: "TimeCreated" },
      { kind: "field", key: "Name" },
      { kind: "field", key: "FullName" },
      { kind: "param", name: "alias" },
      { kind: "param", name: "consolidatedCustomer" },
      { kind: "param", name: "economicGroup" },
      { kind: "param", name: "country" },
      { kind: "geoPart", paramName: "location", part: "provincia" },
      { kind: "geoPart", paramName: "location", part: "canton" },
      { kind: "geoPart", paramName: "location", part: "distrito" },
      { kind: "param", name: "location" },
      { kind: "param", name: "postalCode" },
      { kind: "field", key: "Phone" },
      { kind: "field", key: "Email" },
      { kind: "param", name: CUSTOMER_CONTACT_EMAIL_PARAM },
      { kind: "param", name: "contact" },
      { kind: "param", name: "observations" },
      { kind: "param", name: "personalIdType" },
      { kind: "param", name: "personalId" },
      { kind: "param", name: "personalEmail" },
      { kind: "param", name: "clientType" },
      { kind: "param", name: "geoZone" },
      { kind: "param", name: "segment" },
      { kind: "param", name: "zone" },
      { kind: "param", name: "route" },
      { kind: "param", name: "category" },
      { kind: "param", name: "executive" },
      { kind: "param", name: "activeAnalysis" },
      { kind: "field", key: "TermsName" },
      { kind: "field", key: "Balance" },
      { kind: "field", key: "CreditLimit" },
      { kind: "field", key: "CurrencyName" },
      { kind: "field", key: "IsActive" },
      { kind: "field", key: "Sublevel" },
    ],
    Items: [
      { kind: "field", key: "Id" },
      { kind: "field", key: "TimeCreated" },
      { kind: "field", key: "Name" },
      { kind: "field", key: "FullName" },
      { kind: "field", key: "SalesTaxCodeName" },
      { kind: "param", name: "productType" },
      { kind: "field", key: "UnitOfMeasureSetName" },
      { kind: "field", key: "SalesDesc" },
      { kind: "field", key: "PurchaseDesc" },
      { kind: "field", key: "IncomeAccountName" },
      { kind: "field", key: "SalesPrice" },
      { kind: "field", key: "COGSAccountName" },
      { kind: "field", key: "PurchaseCost" },
      { kind: "field", key: "AssetAccountName" },
      { kind: "field", key: "AverageCost" },
      { kind: "field", key: "QuantityOnHand" },
      { kind: "field", key: "QuantityOnOrder" },
      { kind: "param", name: "businessLine" },
      { kind: "param", name: "family" },
      { kind: "param", name: "category" },
      { kind: "param", name: "brand" },
      { kind: "param", name: "supplier" },
      { kind: "param", name: "activeAnalysis" },
      { kind: "param", name: "publicPrice" },
      { kind: "param", name: "totalQuantity" },
      { kind: "field", key: "ReorderPoint" },
      { kind: "field", key: "IsActive" },
      { kind: "field", key: "Sublevel" },
      { kind: "param", name: "VATRate" },
      { kind: "param", name: "clientMargin" },
    ],
  },
};

/** Devuelve el orden de "Información General" para una tabla, o undefined si no hay curación. */
export function getGeneralInfoSchema(
  origin: TypeOfOriginEnum | undefined,
  tableName: string
): IGeneralInfoItem[] | undefined {
  if (origin === undefined) return undefined;
  return generalInfoSchemaByOrigin[origin]?.[tableName];
}

const NON_REPORTABLE_PARAM_NAMES = new Set(["contact", "observations"]);

/** Devuelve los defaultParams permitidos en agrupaciones y filtros de reportes. */
export function getReportableParamNames(
  origin: TypeOfOriginEnum | undefined,
  tableName: string
): ReadonlySet<string> {
  if (origin === undefined) return new Set();
  const table = defaultTablesByExternalDb[origin]?.find((item) => item.table === tableName);
  const names = new Set(
    (table?.defaultParams ?? [])
      .map((param) => param.name)
      .filter((name): name is string => Boolean(name))
      .filter((name) => !NON_REPORTABLE_PARAM_NAMES.has(name))
  );
  for (const item of generalInfoSchemaByOrigin[origin]?.[tableName] ?? []) {
    if (item.kind === "geoPart") {
      names.add(`${item.paramName}.${item.part}`);
    }
  }
  return names;
}
