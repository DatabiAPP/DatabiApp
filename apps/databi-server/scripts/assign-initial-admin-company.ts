import 'dotenv/config';
import dns from 'node:dns';
import mongoose from 'mongoose';
import { User } from '../models/userModel.js';
import { Company } from '../models/companyModel.js';
import { AuthorizationAssignment } from '../models/authorizationModels.js';
import { assignInitialCompanyAdmin, ensureCompanyOrganization } from '../services/authorizationService.js';

dns.setServers(['1.1.1.1', '1.0.0.1']);

async function main() {
  const uri = process.env.MONGO_URI;
  const email = process.argv[2]?.trim().toLowerCase();
  const confirm = process.argv.includes('--confirm');
  if (!uri) throw new Error('MONGO_URI no está definida');
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Uso: npm run assign:initial-admin-company -- <email> [--confirm]');
  }

  await mongoose.connect(uri);
  try {
    const user = await User.findOne({ email })
      .select('_id companyIds emailVerified provider passwordHash')
      .lean();
    if (!user) throw new Error('La cuenta indicada no existe.');
    if (user.emailVerified !== true || user.provider !== 'local' || !user.passwordHash) {
      throw new Error('La cuenta debe estar verificada y tener contraseña local.');
    }
    if ((user.companyIds ?? []).length !== 1) {
      throw new Error('Se esperaba exactamente una empresa heredada para esta asignación inicial.');
    }

    const companyId = String(user.companyIds?.[0]);
    const [company, assignment] = await Promise.all([
      Company.exists({ _id: companyId }),
      AuthorizationAssignment.findOne({ userId: user._id, companyId }).select('roleKey').lean(),
    ]);
    if (!company) throw new Error('La empresa heredada ya no existe.');
    if (assignment && assignment.roleKey !== 'admin') {
      throw new Error('Ya existe una asignación distinta de Admin; no se sobrescribió.');
    }

    if (!confirm) {
      console.log(
        `DRY RUN: se asignará Administrador a una empresa heredada para el usuario ${String(user._id)}.`
      );
      console.log('Repite con --confirm para aplicar el cambio.');
      return;
    }

    await ensureCompanyOrganization(companyId);
    await assignInitialCompanyAdmin(String(user._id), companyId);
    console.log(`Asignación inicial de Administrador aplicada al usuario ${String(user._id)}.`);
  } finally {
    await mongoose.disconnect();
  }
}

main().catch(error => {
  console.error('[authorization-initial-assignment] No se pudo asignar el rol inicial:', error);
  process.exitCode = 1;
});
