import 'dotenv/config';
import dns from 'node:dns';
import { isDeepStrictEqual } from 'node:util';
import mongoose, { Types, type Connection } from 'mongoose';
import { Company } from '../models/companyModel.js';
import ExternalDb from '../models/externalDbModel.js';
import VirtualParamModel from '../models/virtualParamModel.js';
import DynamicModelRegistry from '../utils/dynamicModelRegistry.js';
import { getTenantConnection } from '../utils/tenantConnection.js';

dns.setServers(['1.1.1.1', '1.0.0.1']);

type MongoRecord = Record<string, unknown>;

interface CompanyInfo {
  id: Types.ObjectId;
  name: string;
  dataDbName: string;
  externalDbIds: Types.ObjectId[];
}

interface TableInfo {
  name: string;
  raw: MongoRecord;
}

interface CollectionCopy {
  tableName: string;
  sourceCollectionName: string;
  sourceCount: number;
  sourceExists: boolean;
  targets: {
    companyId: string;
    companyName: string;
    externalDbId: Types.ObjectId;
    collectionName: string;
    collection: ReturnType<NonNullable<Connection['db']>['collection']>;
    existingCount: number;
  }[];
}

interface VirtualParamPlan {
  companyId: Types.ObjectId;
  companyName: string;
  externalDbId: Types.ObjectId;
  documentsToInsert: MongoRecord[];
  referenceUpdates: Record<string, string[]>;
}

function isRecord(value: unknown): value is MongoRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function record(value: unknown, label: string): MongoRecord {
  if (!isRecord(value)) throw new Error(`${label} no tiene un formato válido.`);
  return value;
}

function requiredString(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`${label} no tiene un valor válido.`);
  }
  return value;
}

function objectId(value: unknown, label: string): Types.ObjectId {
  if (value instanceof Types.ObjectId) return value;
  if (typeof value === 'string' && Types.ObjectId.isValid(value)) {
    return new Types.ObjectId(value);
  }
  throw new Error(`${label} no tiene un identificador válido.`);
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function readTables(value: unknown, label: string): TableInfo[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error(`${label} no tiene tablas configuradas.`);
  }

  const tables = value.map((entry, index) => {
    const raw = record(entry, `${label}, tabla ${index + 1}`);
    return {
      name: requiredString(raw.name, `${label}, tabla ${index + 1}`),
      raw,
    };
  });

  if (new Set(tables.map(table => table.name)).size !== tables.length) {
    throw new Error(`${label} tiene nombres de tabla duplicados.`);
  }
  return tables;
}

function assertSameTables(source: TableInfo[], target: TableInfo[], companyName: string) {
  if (
    source.length !== target.length ||
    source.some((table, index) => table.name !== target[index].name)
  ) {
    throw new Error(
      `Las tablas de la fuente clonada en "${companyName}" no coinciden con el origen.`
    );
  }
}

function assertCompanyReferences(company: CompanyInfo, externalDbId: Types.ObjectId) {
  if (!company.externalDbIds.some(id => String(id) === String(externalDbId))) {
    throw new Error(`La fuente ${externalDbId} no está enlazada a "${company.name}".`);
  }
}

async function findCompany(idValue: string): Promise<CompanyInfo> {
  const id = objectId(idValue, 'La empresa');
  const rawCompany = await Company.collection.findOne({ _id: id });
  if (!rawCompany) throw new Error(`No se encontró la empresa ${idValue}.`);

  const company = record(rawCompany, `La empresa ${idValue}`);
  const refs = company.externalDbs;
  if (refs !== undefined && !Array.isArray(refs)) {
    throw new Error(`Las fuentes enlazadas a "${company.name}" no tienen un formato válido.`);
  }

  return {
    id: objectId(company._id, `La empresa ${idValue}`),
    name: requiredString(company.name, `La empresa ${idValue}`),
    dataDbName: requiredString(company.dataDbName, `La empresa "${company.name}"`),
    externalDbIds: (refs ?? []).map((ref, index) =>
      objectId(ref, `La fuente ${index + 1} de "${company.name}"`)
    ),
  };
}

async function findUniqueExternalDb(company: CompanyInfo, name: string): Promise<MongoRecord> {
  const matches = await ExternalDb.collection
    .find({
      companyId: company.id,
      name: new RegExp(`^${escapeRegExp(name.trim())}$`, 'i'),
    })
    .limit(2)
    .toArray();

  if (matches.length !== 1) {
    throw new Error(
      `La fuente "${name}" debe existir una sola vez en "${company.name}"; se encontraron ${matches.length}.`
    );
  }
  return record(matches[0], `La fuente "${name}"`);
}

function virtualParamIdentity(param: MongoRecord): string {
  const tableName = requiredString(param.tableName, 'Un VirtualParam');
  const name = requiredString(param.name, `Un VirtualParam de ${tableName}`);
  return `${tableName}\u0000${name}`;
}

function comparableVirtualParam(param: MongoRecord): MongoRecord {
  const comparable = { ...param };
  delete comparable._id;
  delete comparable.externalDbId;
  delete comparable.createdAt;
  delete comparable.updatedAt;
  delete comparable.__v;
  return comparable;
}

function getVirtualParamIds(value: unknown, label: string): string[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new Error(`${label} no tiene referencias válidas.`);

  return value.map((entry, index) => {
    if (typeof entry === 'string') return entry;
    if (entry instanceof Types.ObjectId) return String(entry);
    throw new Error(`${label}, referencia ${index + 1}, no tiene un formato válido.`);
  });
}

function prepareVirtualParamPlan(
  company: CompanyInfo,
  externalDbId: Types.ObjectId,
  targetTables: TableInfo[],
  sourceVirtualParams: MongoRecord[],
  targetVirtualParams: MongoRecord[]
): VirtualParamPlan {
  const tablesByName = new Map(targetTables.map((table, index) => [table.name, index]));
  const existingByIdentity = new Map<string, MongoRecord>();

  for (const param of targetVirtualParams) {
    const identity = virtualParamIdentity(param);
    if (existingByIdentity.has(identity)) {
      throw new Error(`Hay VirtualParams duplicados en la fuente clonada de "${company.name}".`);
    }
    existingByIdentity.set(identity, param);
  }

  const idsByTable = new Map<string, string[]>();
  const documentsToInsert: MongoRecord[] = [];
  const sourceIdentities = new Set<string>();

  for (const sourceParam of sourceVirtualParams) {
    const identity = virtualParamIdentity(sourceParam);
    if (sourceIdentities.has(identity)) {
      throw new Error('La fuente de origen tiene VirtualParams duplicados.');
    }
    sourceIdentities.add(identity);

    const tableName = requiredString(sourceParam.tableName, 'Un VirtualParam de origen');
    if (!tablesByName.has(tableName)) {
      throw new Error(`Hay un VirtualParam de origen asociado a una tabla inexistente.`);
    }

    const existing = existingByIdentity.get(identity);
    let targetParamId: Types.ObjectId;
    if (existing) {
      if (
        !isDeepStrictEqual(comparableVirtualParam(sourceParam), comparableVirtualParam(existing))
      ) {
        throw new Error(
          `El VirtualParam "${requiredString(sourceParam.name, 'Un VirtualParam')}" de "${
            company.name
          }" ya existe con otra configuración.`
        );
      }
      targetParamId = objectId(existing._id, 'Un VirtualParam destino');
    } else {
      targetParamId = new Types.ObjectId();
      documentsToInsert.push({
        ...sourceParam,
        _id: targetParamId,
        externalDbId: String(externalDbId),
      });
    }

    const ids = idsByTable.get(tableName) ?? [];
    ids.push(String(targetParamId));
    idsByTable.set(tableName, ids);
  }

  const referenceUpdates: Record<string, string[]> = {};
  targetTables.forEach((table, index) => {
    const existingIds = getVirtualParamIds(
      table.raw.virtualParamIds,
      `Las referencias de ${table.name} en "${company.name}"`
    );
    const combinedIds = [...new Set([...existingIds, ...(idsByTable.get(table.name) ?? [])])];
    if (
      combinedIds.length !== existingIds.length ||
      combinedIds.some((id, idIndex) => id !== existingIds[idIndex])
    ) {
      referenceUpdates[`tables.${index}.virtualParamIds`] = combinedIds;
    }
  });

  return {
    companyId: company.id,
    companyName: company.name,
    externalDbId,
    documentsToInsert,
    referenceUpdates,
  };
}

function getArguments() {
  const args = process.argv.slice(2);
  const allowedFlags = new Set(['--confirm']);
  const unknownFlags = args.filter(arg => arg.startsWith('--') && !allowedFlags.has(arg));
  if (unknownFlags.length > 0) {
    throw new Error(`Opción no reconocida: ${unknownFlags.join(', ')}`);
  }

  const positional = args.filter(arg => !arg.startsWith('--'));
  if (positional.length !== 4) {
    throw new Error(
      'Uso: npx tsx scripts/copy-external-db-data-to-companies.ts "<ID empresa origen>" "<fuente>" "<ID empresa destino 1>" "<ID empresa destino 2>" [--confirm]'
    );
  }

  const [sourceCompanyId, sourceConnectionName, ...targetCompanyIds] = positional;
  if (new Set(targetCompanyIds).size !== targetCompanyIds.length) {
    throw new Error('Las empresas destino deben ser distintas.');
  }
  return {
    sourceCompanyId,
    sourceConnectionName,
    targetCompanyIds,
    confirm: args.includes('--confirm'),
  };
}

function safeErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : 'Error desconocido.';
  return message.replace(/(mongodb(?:\+srv)?:\/\/)[^/\s@]+@/gi, '$1[credenciales]@');
}

function getDb(connection: Connection, label: string) {
  if (!connection.db) throw new Error(`No se pudo abrir la BD de datos de "${label}".`);
  return connection.db;
}

async function copyCollection(
  sourceCollection: ReturnType<NonNullable<Connection['db']>['collection']>,
  targets: CollectionCopy['targets'],
  onInserted: (targetName: string, count: number) => void,
  onPreserved: (targetName: string, count: number) => void
) {
  const cursor = sourceCollection.find({}, { batchSize: 500 });
  let batch: MongoRecord[] = [];

  const flush = async () => {
    if (batch.length === 0) return;
    const operations = batch.map(document => {
      const { _id, ...fields } = document;
      if (_id === undefined) throw new Error('Se encontró un registro de origen sin _id.');
      return {
        updateOne: {
          filter: { _id },
          update: { $setOnInsert: fields },
          upsert: true,
        },
      };
    });

    for (const target of targets) {
      const result = await target.collection.bulkWrite(operations, { ordered: false });
      onInserted(target.companyId, result.upsertedCount);
      onPreserved(target.companyId, result.matchedCount);
    }
    batch = [];
  };

  try {
    for await (const document of cursor) {
      batch.push(record(document, 'Un registro de origen'));
      if (batch.length >= 500) await flush();
    }
    await flush();
  } finally {
    await cursor.close();
  }
}

async function main() {
  const { sourceCompanyId, sourceConnectionName, targetCompanyIds, confirm } = getArguments();
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI no está definida.');
  if (!process.env.TENANT_CLUSTER_URI) throw new Error('TENANT_CLUSTER_URI no está definida.');

  await mongoose.connect(process.env.MONGO_URI);
  const tenantConnections: Connection[] = [];

  try {
    const sourceCompany = await findCompany(sourceCompanyId);
    const source = await findUniqueExternalDb(sourceCompany, sourceConnectionName);
    const sourceExternalDbId = objectId(source._id, `La fuente "${sourceConnectionName}"`);
    assertCompanyReferences(sourceCompany, sourceExternalDbId);

    const targetCompanies = await Promise.all(targetCompanyIds.map(findCompany));
    const allCompanyIds = [sourceCompany.id, ...targetCompanies.map(company => company.id)];
    if (new Set(allCompanyIds.map(String)).size !== allCompanyIds.length) {
      throw new Error('El origen y los destinos deben ser empresas distintas.');
    }
    if (
      new Set([sourceCompany.dataDbName, ...targetCompanies.map(c => c.dataDbName)]).size !==
      targetCompanies.length + 1
    ) {
      throw new Error('Las empresas deben tener bases de datos tenant distintas.');
    }

    const sourceTables = readTables(source.tables, `La fuente "${sourceConnectionName}"`);
    const targetExternalDbs = await Promise.all(
      targetCompanies.map(company => findUniqueExternalDb(company, sourceConnectionName))
    );
    const targetExternalDbIds = targetExternalDbs.map((raw, index) => {
      const id = objectId(raw._id, `La fuente clonada en "${targetCompanies[index].name}"`);
      assertCompanyReferences(targetCompanies[index], id);
      const tables = readTables(
        raw.tables,
        `La fuente clonada en "${targetCompanies[index].name}"`
      );
      assertSameTables(sourceTables, tables, targetCompanies[index].name);
      return id;
    });

    const sourceVirtualParams = (
      await VirtualParamModel.collection
        .find({ externalDbId: String(sourceExternalDbId) })
        .toArray()
    ).map(param => record(param, 'Un VirtualParam de origen'));
    const virtualParamPlans: VirtualParamPlan[] = [];
    for (let index = 0; index < targetCompanies.length; index += 1) {
      const targetVirtualParams = (
        await VirtualParamModel.collection
          .find({ externalDbId: String(targetExternalDbIds[index]) })
          .toArray()
      ).map(param => record(param, 'Un VirtualParam destino'));
      const targetTables = readTables(
        targetExternalDbs[index].tables,
        `La fuente clonada en "${targetCompanies[index].name}"`
      );
      virtualParamPlans.push(
        prepareVirtualParamPlan(
          targetCompanies[index],
          targetExternalDbIds[index],
          targetTables,
          sourceVirtualParams,
          targetVirtualParams
        )
      );
    }

    const registry = DynamicModelRegistry.getInstance();
    const sourceConnection = getTenantConnection(sourceCompany.dataDbName);
    tenantConnections.push(sourceConnection);
    await sourceConnection.asPromise();
    const sourceDb = getDb(sourceConnection, sourceCompany.name);
    const targetConnections = targetCompanies.map(company => {
      const connection = getTenantConnection(company.dataDbName);
      tenantConnections.push(connection);
      return connection;
    });
    await Promise.all(targetConnections.map(connection => connection.asPromise()));

    const sourceCollectionNames = sourceTables.map(table =>
      registry.getCollectionName(table.name, String(sourceExternalDbId))
    );
    if (new Set(sourceCollectionNames).size !== sourceCollectionNames.length) {
      throw new Error('Dos tablas de origen generan el mismo nombre de colección.');
    }

    const collectionCopies: CollectionCopy[] = [];
    for (const [index, table] of sourceTables.entries()) {
      const sourceCollectionName = sourceCollectionNames[index];
      const sourceExists = await sourceDb
        .listCollections({ name: sourceCollectionName }, { nameOnly: true })
        .hasNext();
      const sourceCollection = sourceDb.collection(sourceCollectionName);
      const sourceCount = sourceExists ? await sourceCollection.countDocuments() : 0;
      const targets = [];

      for (const [targetIndex, company] of targetCompanies.entries()) {
        const collectionName = registry.getCollectionName(
          table.name,
          String(targetExternalDbIds[targetIndex])
        );
        const collection = getDb(targetConnections[targetIndex], company.name).collection(
          collectionName
        );
        const targetExists = await getDb(targetConnections[targetIndex], company.name)
          .listCollections({ name: collectionName }, { nameOnly: true })
          .hasNext();
        targets.push({
          companyId: String(company.id),
          companyName: company.name,
          externalDbId: targetExternalDbIds[targetIndex],
          collectionName,
          collection,
          existingCount: targetExists ? await collection.countDocuments() : 0,
        });
      }

      collectionCopies.push({
        tableName: table.name,
        sourceCollectionName,
        sourceCount,
        sourceExists,
        targets,
      });
    }

    const sourceName = requiredString(source.name, `La fuente "${sourceConnectionName}"`);
    console.log(`Origen: ${sourceCompany.name} / ${sourceName} (${sourceCompany.dataDbName}).`);
    for (const [index, company] of targetCompanies.entries()) {
      const plan = virtualParamPlans[index];
      console.log(
        `Destino: ${company.name} (${company.dataDbName}), fuente clonada ${targetExternalDbIds[index]}; ` +
          `VirtualParams nuevos: ${plan.documentsToInsert.length}, existentes: ` +
          `${sourceVirtualParams.length - plan.documentsToInsert.length}.`
      );
    }
    console.log('Colecciones de datos por tabla:');
    for (const copy of collectionCopies) {
      const sourceState = copy.sourceExists
        ? `${copy.sourceCount} registros`
        : 'colección no encontrada';
      const targetStates = copy.targets
        .map(target => `${target.companyName}: ${target.existingCount} existentes`)
        .join('; ');
      console.log(`  ${copy.tableName}: origen ${sourceState}; ${targetStates}.`);
    }
    console.log(
      'No se copiarán plantillas, snapshots ni archivos de reportes. No se consultará QuickBooks.'
    );

    if (!confirm) {
      console.log('DRY RUN: no se modificó Mongo. Repite con --confirm para aplicar la copia.');
      return;
    }

    const insertedByCompany = new Map(targetCompanies.map(company => [String(company.id), 0]));
    const preservedByCompany = new Map(targetCompanies.map(company => [String(company.id), 0]));
    for (const copy of collectionCopies) {
      if (!copy.sourceExists || copy.sourceCount === 0) continue;
      const sourceCollection = sourceDb.collection(copy.sourceCollectionName);
      await copyCollection(
        sourceCollection,
        copy.targets,
        (id, count) => insertedByCompany.set(id, (insertedByCompany.get(id) ?? 0) + count),
        (id, count) => preservedByCompany.set(id, (preservedByCompany.get(id) ?? 0) + count)
      );
    }

    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        for (const plan of virtualParamPlans) {
          if (plan.documentsToInsert.length > 0) {
            await VirtualParamModel.collection.insertMany(plan.documentsToInsert, { session });
          }
          if (Object.keys(plan.referenceUpdates).length > 0) {
            const updated = await ExternalDb.collection.updateOne(
              { _id: plan.externalDbId, companyId: plan.companyId },
              { $set: plan.referenceUpdates },
              { session }
            );
            if (updated.matchedCount !== 1) {
              throw new Error(`No se pudieron enlazar los VirtualParams de "${plan.companyName}".`);
            }
          }
        }
      });
    } finally {
      await session.endSession();
    }

    console.log('Copia de datos completada:');
    for (const company of targetCompanies) {
      console.log(
        `  ${company.name}: ${
          insertedByCompany.get(String(company.id)) ?? 0
        } registros agregados; ` +
          `${preservedByCompany.get(String(company.id)) ?? 0} ya existían y se conservaron.`
      );
    }
    console.log(
      `VirtualParams enlazados: ${sourceVirtualParams.length} por destino. No se eliminó ni sobrescribió información.`
    );
  } finally {
    await Promise.all([...new Set(tenantConnections)].map(connection => connection.close()));
    await mongoose.disconnect();
  }
}

main().catch(error => {
  console.error('[copy-external-db-data] No se completó la copia:', safeErrorMessage(error));
  process.exitCode = 1;
});
