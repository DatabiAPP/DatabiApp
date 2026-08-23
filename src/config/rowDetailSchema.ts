import { TypeOfOriginEnum } from '@ikxvxn/databi-sharedtypes';

/** Un campo regular del row (columna de la tabla). Su etiqueta se resuelve vía sourceAliases. */
export interface GeneralInfoFieldSpec {
  kind: 'field';
  key: string;
}

/** Un VirtualParam completo (no geolocation). Su etiqueta se resuelve vía sourceAliases. */
export interface GeneralInfoParamSpec {
  kind: 'param';
  name: string;
}

/** Una parte (provincia/cantón/distrito) resuelta de un VirtualParam de tipo geolocation. */
export interface GeneralInfoGeoPartSpec {
  kind: 'geoPart';
  paramName: string;
  part: 'provincia' | 'canton' | 'distrito';
  label: string;
}

export type GeneralInfoSpecItem =
  | GeneralInfoFieldSpec
  | GeneralInfoParamSpec
  | GeneralInfoGeoPartSpec;

type TableGeneralInfoMap = Record<string, GeneralInfoSpecItem[]>;

/**
 * Curación manual de "Información General" por origen/tabla: qué campos y VirtualParams
 * mostrar y en qué orden. Las etiquetas de campos/params se resuelven con
 * `getFieldAliasForSource`/`getParamAliasForSource` (fuente única: `tableAliasesByExternalDb`
 * de @ikxvxn/databi-sharedtypes), no se duplican aquí. Las tablas sin entrada aquí caen al
 * comportamiento genérico (todas las columnas visibles del schema, sin VirtualParams mezclados).
 */
const generalInfoByOrigin: Partial<Record<TypeOfOriginEnum, TableGeneralInfoMap>> = {
  [TypeOfOriginEnum.quickbooks_desktop]: {
    Customer: [
      { kind: 'field', key: 'Id' },
      { kind: 'field', key: 'TimeCreated' },
      { kind: 'field', key: 'Name' },
      { kind: 'param', name: 'alias' },
      { kind: 'field', key: 'FullName' },
      { kind: 'param', name: 'economicGroup' },
      { kind: 'param', name: 'country' },
      { kind: 'geoPart', paramName: 'location', part: 'provincia', label: 'Provincia' },
      { kind: 'geoPart', paramName: 'location', part: 'canton', label: 'Cantón' },
      { kind: 'geoPart', paramName: 'location', part: 'distrito', label: 'Distrito' },
      { kind: 'param', name: 'postalCode' },
      { kind: 'field', key: 'Phone' },
      { kind: 'field', key: 'Email' },
      { kind: 'field', key: 'TermsName' },
      { kind: 'field', key: 'Balance' },
      { kind: 'field', key: 'CreditLimit' },
      { kind: 'field', key: 'CurrencyName' },
      { kind: 'field', key: 'IsActive' },
      { kind: 'field', key: 'Sublevel' },
    ],
  },
};

/** Devuelve la curación de "Información General" para un origen/tabla, o null si no existe. */
export function getGeneralInfoSpec(
  origin: TypeOfOriginEnum | undefined,
  tableName: string
): GeneralInfoSpecItem[] | null {
  if (origin === undefined) return null;
  return generalInfoByOrigin[origin]?.[tableName] ?? null;
}

/** Nombres de VirtualParams ya cubiertos por la curación (para excluirlos del tab "Parámetros"). */
export function getMergedParamNames(spec: GeneralInfoSpecItem[]): Set<string> {
  const names = new Set<string>();
  for (const item of spec) {
    if (item.kind === 'param') names.add(item.name);
    if (item.kind === 'geoPart') names.add(item.paramName);
  }
  return names;
}
