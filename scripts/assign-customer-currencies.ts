import 'dotenv/config';
import mongoose from 'mongoose';
import dns from 'node:dns';

dns.setServers(['1.1.1.1', '1.0.0.1']);

const externalDbId = '6a892d05836908e566a2227a';
const demoKey = 'customer-grouping-demo-2026-09';
const mongoUri = process.env.MONGO_URI;
const tenantClusterUri = process.env.TENANT_CLUSTER_URI;

if (!mongoUri || !tenantClusterUri) {
  throw new Error('MONGO_URI y TENANT_CLUSTER_URI son obligatorias');
}

const externalDbObjectId = new mongoose.Types.ObjectId(externalDbId);
const central = await mongoose.createConnection(mongoUri).asPromise();

try {
  const externalDb = await central.db
    .collection('externaldbs')
    .findOne({ _id: externalDbObjectId });
  if (!externalDb?.companyId) throw new Error(`No se encontró la fuente ${externalDbId}`);

  const company = await central.db.collection('companies').findOne({ _id: externalDb.companyId });
  const dataDbName = company?.dataDbName;
  if (typeof dataDbName !== 'string' || !dataDbName) {
    throw new Error(`La empresa de ${externalDbId} no tiene dataDbName`);
  }

  const [beforeQuery, query] = tenantClusterUri.split('?');
  const tenantUri = `${beforeQuery!.replace(/\/+$/, '')}/${dataDbName}${query ? `?${query}` : ''}`;
  const tenant = await mongoose.createConnection(tenantUri).asPromise();
  try {
    const collection = tenant.db.collection(`customer_${externalDbId}`);
    const demoFilter = { demoGroupingKey: demoKey };
    const customers = await collection.find(demoFilter, { projection: { _id: 1 } }).toArray();
    const operations = customers.map(customer => ({
      updateOne: {
        filter: { _id: customer._id },
        update: { $set: { CurrencyName: Math.random() < 0.5 ? 'CRC' : 'USD' } },
      },
    }));

    if (operations.length > 0) await collection.bulkWrite(operations);

    const counts = await collection
      .aggregate<{ _id: string; count: number }>([
        { $match: demoFilter },
        { $group: { _id: '$CurrencyName', count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ])
      .toArray();

    console.log(`Actualizados ${operations.length} clientes en ${collection.collectionName}`);
    console.log('Distribución de monedas:', counts);
  } finally {
    await tenant.close();
  }
} finally {
  await central.close();
}
