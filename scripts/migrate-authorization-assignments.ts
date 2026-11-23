import 'dotenv/config';
import mongoose from 'mongoose';
import { readFile } from 'node:fs/promises';
import { AuthorizationAssignment, AuthorizationRole } from '../models/authorizationModels.js';
import { Company } from '../models/companyModel.js';
import { User } from '../models/userModel.js';
import { getPolicyResponse } from '../services/authorizationService.js';

interface AssignmentRow {
  email: string;
  companyId: string;
  roleKey: string;
}

async function main() {
  const uri = process.env.MONGO_URI;
  const mappingPath = process.argv[2];
  const confirm = process.argv.includes('--confirm');
  if (!uri) throw new Error('MONGO_URI no está definida');
  if (!mappingPath) {
    throw new Error(
      'Uso: npm run migrate:authorization-assignments -- <mapping.json> [--confirm]'
    );
  }

  const parsed: unknown = JSON.parse(await readFile(mappingPath, 'utf8'));
  if (!Array.isArray(parsed)) throw new Error('El mapa debe ser un arreglo JSON.');
  const rows = parsed as AssignmentRow[];
  if (
    rows.some(
      row =>
        !row ||
        typeof row.email !== 'string' ||
        typeof row.companyId !== 'string' ||
        typeof row.roleKey !== 'string'
    )
  ) {
    throw new Error('Cada asignación debe incluir email, companyId y roleKey.');
  }

  await mongoose.connect(uri);
  try {
    await getPolicyResponse();
    const [users, roles] = await Promise.all([
      User.find({ companyIds: { $exists: true, $ne: [] } }).select('_id email companyIds').lean(),
      AuthorizationRole.find({ active: true }).select('key').lean(),
    ]);
    const usersByEmail = new Map(users.map(user => [user.email.toLowerCase(), user]));
    const roleKeys = new Set(roles.map(role => role.key));
    const expected = new Set<string>();
    const seen = new Set<string>();
    const normalizedRows = rows.map(row => ({
      email: row.email.trim().toLowerCase(),
      companyId: row.companyId,
      roleKey: row.roleKey,
    }));

    for (const row of normalizedRows) {
      const user = usersByEmail.get(row.email);
      if (!user || !mongoose.isValidObjectId(row.companyId) || !roleKeys.has(row.roleKey)) {
        throw new Error('El mapa contiene una cuenta, empresa o rol inexistente.');
      }
      if (!user.companyIds.some(id => String(id) === row.companyId)) {
        throw new Error('El mapa incluye una empresa no asociada a la cuenta indicada.');
      }
      const key = `${String(user._id)}:${row.companyId}`;
      if (seen.has(key)) throw new Error('El mapa contiene asignaciones duplicadas.');
      seen.add(key);
      expected.add(key);
    }

    for (const user of users) {
      for (const companyId of user.companyIds.map(String)) {
        if (!expected.has(`${String(user._id)}:${companyId}`)) {
          throw new Error('El mapa no incluye todas las asociaciones actuales usuario/empresa.');
        }
      }
    }

    const companyIds = [...new Set(normalizedRows.map(row => row.companyId))];
    const existingCompanies = await Company.find({ _id: { $in: companyIds } }).select('_id').lean();
    if (existingCompanies.length !== companyIds.length) {
      throw new Error('El mapa contiene una empresa que no existe.');
    }

    const operations = normalizedRows.map(row => {
      const user = usersByEmail.get(row.email)!;
      return {
        updateOne: {
          filter: { userId: user._id, companyId: row.companyId },
          update: {
            $setOnInsert: {
              userId: user._id,
              companyId: row.companyId,
              roleKey: row.roleKey,
              createdAt: new Date(),
              updatedAt: new Date(),
            },
          },
          upsert: true,
        },
      };
    });

    const conflicts = await Promise.all(
      normalizedRows.map(async row => {
        const user = usersByEmail.get(row.email)!;
        const current = await AuthorizationAssignment.findOne({
          userId: user._id,
          companyId: row.companyId,
        })
          .select('roleKey')
          .lean();
        return current && current.roleKey !== row.roleKey;
      })
    );
    if (conflicts.some(Boolean)) {
      throw new Error('El mapa contradice una asignación ya existente; no se sobrescribió.');
    }

    console.log(
      `Mapa validado: ${operations.length} asignaciones para ${users.length} cuentas.`
    );
    if (!confirm) {
      console.log('DRY RUN: repite con --confirm para insertar las asignaciones faltantes.');
      return;
    }
    if (operations.length > 0) await AuthorizationAssignment.bulkWrite(operations, { ordered: true });
    console.log('Migración completada; no se infirieron roles del campo User.roles.');
  } finally {
    await mongoose.disconnect();
  }
}

main().catch(error => {
  console.error('[authorization-migration] No se pudo completar la migración:', error);
  process.exitCode = 1;
});
