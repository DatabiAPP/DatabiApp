import 'dotenv/config';
import dns from 'node:dns';
import mongoose from 'mongoose';
import { User } from '../models/userModel.js';
import { Organization } from '../models/organizationModel.js';
import { createOrganizationForAccount } from '../services/authorizationService.js';

dns.setServers(['1.1.1.1', '1.0.0.1']);

async function main() {
  const uri = process.env.MONGO_URI;
  const email = process.argv[2]?.trim().toLowerCase();
  const confirm = process.argv.includes('--confirm');
  const allowUnverifiedInitialAccount = process.argv.includes('--allow-unverified-initial-account');
  if (!uri) throw new Error('MONGO_URI no está definida');
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error(
      'Uso: npm run bootstrap:authorization-admin -- <email> [--allow-unverified-initial-account] [--confirm]'
    );
  }

  await mongoose.connect(uri);
  try {
    const user = await User.findOne({ email })
      .select('_id name emailVerified provider passwordHash organizationId')
      .lean();
    if (!user) throw new Error('La cuenta indicada no existe.');
    if (user.provider !== 'local' || !user.passwordHash) {
      throw new Error('La cuenta no tiene una contraseña local configurada.');
    }
    if (user.emailVerified !== true && !allowUnverifiedInitialAccount) {
      throw new Error(
        'La cuenta no está verificada. Para la excepción inicial se requiere --allow-unverified-initial-account.'
      );
    }

    const existingOrg = await Organization.findOne({ ownerUserId: user._id }).select('_id').lean();
    if (!confirm) {
      console.log(
        existingOrg
          ? `DRY RUN: la cuenta ${String(user._id)} ya posee la organización ${String(existingOrg._id)}.`
          : `DRY RUN: se creará y vinculará una compañía para el propietario ${String(user._id)}.`
      );
      if (user.emailVerified !== true) {
        console.log('El correo también se marcará como verificado mediante la excepción inicial autorizada.');
      }
      console.log('Repite con --confirm para aplicar el cambio.');
      return;
    }

    const now = new Date();
    if (user.emailVerified !== true) {
      const verification = await User.updateOne(
        {
          _id: user._id,
          emailVerified: { $ne: true },
          provider: 'local',
          passwordHash: { $type: 'string', $ne: '' },
        },
        {
          $set: {
            emailVerified: true,
            emailVerifiedAt: now,
            sessionsValidAfter: now,
          },
          $unset: { emailVerification: 1 },
        },
        { runValidators: true }
      ).exec();
      if (verification.modifiedCount !== 1) {
        throw new Error('La cuenta cambió durante el bootstrap; no se modificó la organización.');
      }
    }
    if (!existingOrg) {
      const org = await createOrganizationForAccount(user.name || 'Compañía', String(user._id));
      await User.updateOne(
        { _id: user._id, organizationId: { $exists: false } },
        { $set: { organizationId: org._id } }
      ).exec();
    }
    console.log(`Bootstrap de propietario de compañía completado para el usuario ${String(user._id)}.`);
  } finally {
    await mongoose.disconnect();
  }
}

main().catch(error => {
  console.error('[authorization-bootstrap] No se pudo completar el bootstrap:', error);
  process.exitCode = 1;
});
