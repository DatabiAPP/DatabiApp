import { TypeOfOriginEnum } from "./externalDb";

/**
 * Alias legibles de una tabla: nombre de tabla, campos físicos y VirtualParams.
 * Fuente única de verdad consumida tanto por el cliente (UI) como por el servidor
 * (generación de Excel), evitando duplicar los mismos textos en ambos lados.
 *
 * Los textos son específicos de idioma: están agrupados bajo el código de idioma
 * (`SupportedAliasLang`), igual que los catálogos i18n del cliente y del servidor.
 * Hoy solo existe "es"; agregar otro idioma implica sumar una clave nueva aquí.
 */
export interface ITableAliasEntry {
  alias: string;
  fields?: Record<string, string>;
  paramAliases?: Record<string, string>;
}

export type SupportedAliasLang = "es";
export const DEFAULT_ALIAS_LANG: SupportedAliasLang = "es";

export type TableAliasesByOrigin = Record<TypeOfOriginEnum, Record<string, ITableAliasEntry>>;

export const tableAliasesByExternalDb: Record<SupportedAliasLang, TableAliasesByOrigin> = {
  es: {
    [TypeOfOriginEnum.quickbooks_desktop]: {
      Customer: {
        alias: "Cliente",
        fields: {
          Id: "Id Cliente",
          TimeCreated: "Fecha Creación",
          Name: "Código Cliente",
          FullName: "Nombre Completo",
          IsActive: "Activo",
          Sublevel: "Subnivel",
          Phone: "Teléfono",
          Email: "Correo Facturación",
          TermsName: "Términos",
          Balance: "Saldo",
          CreditLimit: "Límite Crédito",
          CurrencyName: "Moneda",
        },
        paramAliases: {
          country: "País",
          postalCode: "Código postal",
          alias: "Alias",
          economicGroup: "Grupo económico",
          location: "Localización",
          clientType: "Tipo de cliente",
          customerType: "Tipo de Cliente",
          geoZone: "Zona geográfica",
          segment: "Segmento",
          zone: "Zona",
          route: "Ruta",
          category: "Categoría",
          executive: "Ejecutivo",
          activeAnalysis: "Activo Análisis",
          contact: "Contacto",
          observations: "Observaciones",
        },
      },
      ItemInventory: {
        alias: "Inventario",
        fields: {
          Id: "Id Articulo",
          TimeCreated: "Fecha Creación",
          Name: "Código Articulo",
          FullName: "Nombre Completo",
          UnitOfMeasureSetName: "Unidad Medida",
          SalesTaxCodeName: "Gravado",
          SalesDesc: "Descripción de Venta",
          PurchaseDesc: "Descripcion de Compra",
          SalesPrice: "Precio de Venta",
          IncomeAccountName: "Cuenta Contable Ingreso",
          PurchaseCost: "Costo de Compra",
          COGSAccountName: "Cuenta Contable Costo",
          AssetAccountName: "Cuenta Contable Inventario",
          AverageCost: "Costo Promedio",
          ReorderPoint: "Punto de Reorden",
          QuantityOnHand: "Cantidad en Inventario",
          QuantityOnOrder: "Cantidad en Reserva",
          IsActive: "Activo",
          Sublevel: "Subnivel",
        },
        paramAliases: {
          businessLine: "Línea de negocio",
          family: "Familia",
          category: "Categoría",
          productType: "Tipo de producto",
          brand: "Marca",
          supplier: "Proveedor",
          activeAnalysis: "Activo Análisis",
        },
      },
    },
  },
};

function resolveAliasLang(lang?: string): SupportedAliasLang {
  return lang === "es" ? "es" : DEFAULT_ALIAS_LANG;
}

/** Devuelve todas las entradas de alias de un origen para un idioma dado. */
export function getTableAliasesForOrigin(
  origin: TypeOfOriginEnum | undefined,
  lang?: string
): Record<string, ITableAliasEntry> | undefined {
  if (origin === undefined) return undefined;
  return tableAliasesByExternalDb[resolveAliasLang(lang)][origin];
}

/** Devuelve la entrada de alias de una tabla para un idioma y origen dados, o undefined. */
export function getTableAliasEntry(
  origin: TypeOfOriginEnum | undefined,
  tableName: string,
  lang?: string
): ITableAliasEntry | undefined {
  return getTableAliasesForOrigin(origin, lang)?.[tableName];
}
