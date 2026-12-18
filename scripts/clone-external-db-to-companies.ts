import 'dotenv/config';
import dns from 'node:dns';
import mongoose, { Types } from 'mongoose';
import { SyncModeEnum } from '@ikxvxn/databi-sharedtypes';
import { Company } from '../models/companyModel.js';
import ExternalDb from '../models/externalDbModel.js';

dns.setServers(['1.1.1.1', '1.0.0.1']);

type MongoRecord = Record<string, unknown>;

interface CompanyTarget {
  id: Types.ObjectId;
  name: string;
  externalDbIds: Types.ObjectId[];
}

function isRecord(value: unknown): value is MongoRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function record(value: unknown, label: string): MongoRecord {
  if (!isRecord(value)) throw new Error(`${label} no tiene un formato válido.`);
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

function resetTableSyncState(value: unknown): MongoRecord[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error('La fuente de origen no tiene tablas configuradas.');
  }

  return value.map((entry, index) => {
    const table = { ...record(entry, `La tabla ${index + 1}`) };
    delete table.lastSync;
    delete table.importCheckpoints;
    table.initiallySynced = false;
    table.virtualParamIds = [];
    return table;
  });
}

function cloneExternalDb(
  source: MongoRecord,
  sourceTables: MongoRecord[],
  companyId: Types.ObjectId
): MongoRecord {
  // Mantiene endpointUrl cifrado en Mongo sin desencriptarlo ni volver a cifrarlo.
  const clone = {
    ...source,
    _id: new Types.ObjectId(),
    companyId,
    createdAt: new Date(),
    syncMode: SyncModeEnum.inactive,
    tables: sourceTables,
    __v: 0,
  };
  delete clone.automaticSyncMode;
  return clone;
}

async function findUniqueCompany(name: string): Promise<CompanyTarget> {
  let matches;
  if (Types.ObjectId.isValid(name)) {
    const company = await Company.findById(name)
      .select('name externalDbs')
      .lean()
      .exec();
    matches = company ? [company] : [];
  } else {
    matches = await Company.find({ name })
      .select('name externalDbs')
      .lean()
      .exec();
    if (matches.length === 0) {
      matches = await Company.find({
        name: new RegExp(`^${escapeRegExp(name.trim())}$`, 'i'),
      })
        .select('name externalDbs')
        .lean()
        .exec();
    }
    if (matches.length === 0) {
      matches = await Company.find({ 'businesses.name': name })
        .select('name externalDbs')
        .lean()
        .exec();
    }
    if (matches.length === 0) {
      matches = await Company.find({
        'businesses.name': new RegExp(`^${escapeRegExp(name.trim())}$`, 'i'),
      })
        .select('name externalDbs')
        .lean()
        .exec();
    }
  }
  if (matches.length !== 1) {
    throw new Error(`La empresa "${name}" debe coincidir con una sola empresa; se encontraron ${matches.length}.`);
  }

  const company = matches[0];
  return {
    id: objectId(company._id, `La empresa "${name}"`),
    name: company.name,
    externalDbIds: (company.externalDbs ?? []).map(id => objectId(id, `La empresa "${name}"`)),
  };
}

async function findUniqueSourceConnection(
  companyId: Types.ObjectId,
  name: string
): Promise<MongoRecord> {
  let matches = await ExternalDb.collection
    .find({ companyId, name })
    .limit(2)
    .toArray();
  if (matches.length === 0) {
    matches = await ExternalDb.collection
      .find({ companyId, name: new RegExp(`^${escapeRegExp(name.trim())}$`, 'i') })
      .limit(2)
      .toArray();
  }
  if (matches.length !== 1) {
    throw new Error(
      `La fuente "${name}" debe existir una sola vez en la empresa; se encontraron ${matches.length}.`
    );
  }
  return record(matches[0], `La fuente "${name}"`);
}

async function assertCompanyHasNoSources(company: CompanyTarget) {
  const sourceCount = await ExternalDb.countDocuments({ companyId: company.id }).exec();
  if (company.externalDbIds.length > 0 || sourceCount > 0) {
    throw new Error(
      `La empresa "${company.name}" ya tiene fuentes de datos; no se modificó ni eliminó nada.`
    );
  }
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
      'Uso: npx tsx scripts/clone-external-db-to-companies.ts "<ID o nombre empresa origen>" "<fuente>" "<ID o nombre empresa destino 1>" "<ID o nombre empresa destino 2>" [--confirm]'
    );
  }

  const [sourceCompanyName, sourceConnectionName, ...targetNames] = positional;
  if (new Set(targetNames).size !== targetNames.length) {
    throw new Error('Las empresas destino deben ser distintas.');
  }

  return {
    sourceCompanyName,
    sourceConnectionName,
    targetNames,
    confirm: args.includes('--confirm'),
  };
}

function safeErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : 'Error desconocido.';
  return message.replace(/(mongodb(?:\+srv)?:\/\/)[^/\s@]+@/gi, '$1[credenciales]@');
}

async function main() {
  const {
    sourceCompanyName,
    sourceConnectionName,
    targetNames,
    confirm,
  } = getArguments();

  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri) throw new Error('MONGO_URI no está definida.');

  await mongoose.connect(mongoUri);
  try {
    const sourceCompany = await findUniqueCompany(sourceCompanyName);
    const source = await findUniqueSourceConnection(sourceCompany.id, sourceConnectionName);
    const sourceId = objectId(source._id, `La fuente "${sourceConnectionName}"`);
    const actualSourceName =
      typeof source.name === 'string' ? source.name : sourceConnectionName;
    if (!sourceCompany.externalDbIds.some(id => String(id) === String(sourceId))) {
      throw new Error(`La fuente "${sourceConnectionName}" no está enlazada a la empresa de origen.`);
    }
    resetTableSyncState(source.tables);
    const targets = await Promise.all(targetNames.map(findUniqueCompany));
    if (targets.some(target => String(target.id) === String(sourceCompany.id))) {
      throw new Error('La empresa de origen no puede ser también una empresa destino.');
    }
    for (const target of targets) await assertCompanyHasNoSources(target);

    console.log(`DRY RUN: se copiará "${actualSourceName}" desde "${sourceCompany.name}".`);
    console.log(`Destinos: ${targets.map(target => target.name).join(', ')}.`);
    console.log(`Se crearán ${targets.length} conexiones nuevas, sin sobrescribir ni borrar datos.`);
    console.log('Las copias quedarán inactivas; no se consultará el origen ni se ejecutará una sincronización.');
    if (!confirm) {
      console.log('No se escribió nada en Mongo. Repite con --confirm para aplicar la copia.');
      return;
    }

    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const currentSourceRaw = await ExternalDb.collection.findOne(
          { _id: sourceId, companyId: sourceCompany.id },
          { session }
        );
        if (!currentSourceRaw) throw new Error('La fuente de origen cambió o fue eliminada.');
        const currentSource = record(currentSourceRaw, `La fuente "${sourceConnectionName}"`);
        const currentTables = resetTableSyncState(currentSource.tables);

        for (const target of targets) {
          const currentTarget = await Company.findById(target.id)
            .select('externalDbs')
            .session(session)
            .lean()
            .exec();
          if (!currentTarget) throw new Error(`La empresa destino "${target.name}" ya no existe.`);

          const currentRefs = currentTarget.externalDbs ?? [];
          const currentSourceCount = await ExternalDb.countDocuments({ companyId: target.id })
            .session(session)
            .exec();
          if (currentRefs.length > 0 || currentSourceCount > 0) {
            throw new Error(
              `La empresa "${target.name}" ya tiene fuentes de datos; no se modificó ni eliminó nada.`
            );
          }

          const clone = cloneExternalDb(currentSource, currentTables, target.id);
          const cloneId = objectId(clone._id, 'La copia de la fuente');
          await ExternalDb.collection.insertOne(clone, { session });
          const updated = await Company.updateOne(
            { _id: target.id },
            { $addToSet: { externalDbs: cloneId }, $inc: { advancedSettingsRevision: 1 } },
            { session }
          ).exec();
          if (updated.matchedCount !== 1) {
            throw new Error(`No se pudo asociar la fuente a "${target.name}".`);
          }
        }
      });
    } finally {
      await session.endSession();
    }

    console.log(`Copia completada en Mongo para ${targets.length} empresas. No se inició ninguna sincronización.`);
  } finally {
    await mongoose.disconnect();
  }
}

main().catch(error => {
  console.error('[clone-external-db-to-companies] No se completó la copia:', safeErrorMessage(error));
  process.exitCode = 1;
});
