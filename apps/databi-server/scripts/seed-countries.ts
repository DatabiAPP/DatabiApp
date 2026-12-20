import 'dotenv/config';
import mongoose from 'mongoose';
import { COUNTRY_SEED_DATA } from '../data/countries.js';
import CountryModel from '../models/countryModel.js';

const confirmed = process.argv.includes('--confirm');
const mongoUri = process.env.MONGO_URI;

if (!mongoUri) {
  throw new Error('MONGO_URI no está definida');
}

async function main(): Promise<void> {
  await mongoose.connect(mongoUri);

  if (!confirmed) {
    const existing = await CountryModel.countDocuments();
    console.log(
      JSON.stringify(
        {
          dryRun: true,
          existing,
          toUpsert: COUNTRY_SEED_DATA.length,
          message: 'Ejecuta con --confirm para cargar el catálogo de países.',
        },
        null,
        2
      )
    );
    return;
  }

  const operations = COUNTRY_SEED_DATA.map(country => ({
    updateOne: {
      filter: { code: country.code },
      update: { $set: country },
      upsert: true,
    },
  }));
  const result = await CountryModel.bulkWrite(operations);
  console.log(
    JSON.stringify(
      {
        dryRun: false,
        total: COUNTRY_SEED_DATA.length,
        inserted: result.upsertedCount,
        modified: result.modifiedCount,
      },
      null,
      2
    )
  );
}

main()
  .catch(error => {
    console.error('[countries] No se pudo cargar el catálogo:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
