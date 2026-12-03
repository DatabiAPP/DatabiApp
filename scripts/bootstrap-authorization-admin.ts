import 'dotenv/config';
import dns from 'node:dns';
import mongoose from 'mongoose';
import { User } from '../models/userModel.js';
import { PlatformAdmin } from '../models/authorizationModels.js';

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
      .select('_id emailVerified provider passwordHash')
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

    const capabilities = [
      'users:manage',
      'policy:manage',
      'companies:create',
      'company_required_parameters:manage',
      'memberships:manage:any_company',
    ];
    if (!confirm) {
      console.log(`DRY RUN: se otorgarán ${capabilities.length} capacidades al usuario ${String(user._id)}.`);
      if (user.emailVerified !== true) {
        console.log('El correo también se marcará como verificado mediante la excepción inicial autorizada.');
      }
      console.log('Repite con --confirm para aplicar el cambio.');
      return;
    }

    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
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
            { session, runValidators: true }
          ).exec();
          if (verification.modifiedCount !== 1) {
            throw new Error('La cuenta cambió durante el bootstrap; no se otorgaron capacidades.');
          }
        }
        await PlatformAdmin.updateOne(
          { userId: user._id },
          {
            $set: { capabilities, createdBy: user._id },
            $setOnInsert: { createdAt: now },
          },
          { upsert: true, runValidators: true, session }
        ).exec();
      });
    } finally {
      await session.endSession();
    }
    console.log(`Bootstrap de administrador completado para el usuario ${String(user._id)}.`);
  } finally {
    await mongoose.disconnect();
  }
}

main().catch(error => {
  console.error('[authorization-bootstrap] No se pudo otorgar el acceso inicial:', error);
  process.exitCode = 1;
});
