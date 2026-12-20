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
    await collection.deleteMany({ demoGroupingKey: demoKey });

    const provinces = [
      ['San Jose', ['San Jose', 'Escazu', 'Desamparados'], 'Valle Central'],
      ['Alajuela', ['Alajuela', 'San Ramon', 'Grecia'], 'Valle Central'],
      ['Cartago', ['Cartago', 'La Union', 'Turrialba'], 'Valle Central'],
      ['Heredia', ['Heredia', 'Belen', 'Santo Domingo'], 'Valle Central'],
      ['Guanacaste', ['Liberia', 'Nicoya', 'Santa Cruz'], 'Pacifico Norte'],
      ['Puntarenas', ['Puntarenas', 'Garabito', 'Quepos'], 'Pacifico Central'],
      ['Limon', ['Limon', 'Pococi', 'Talamanca'], 'Caribe'],
    ] as const;
    const economicGroups = ['Grupo Norte', 'Grupo Pacifico', 'Grupo Caribe', 'Grupo Corporativo'];
    const clientTypes = ['Mayorista', 'Minorista', 'Institucional'];
    const customerTypes = ['Corporativo', 'Regular', 'Preferente'];
    const segments = ['Premium', 'Base', 'Oportunidad'];
    const executives = ['Ana', 'Bruno', 'Carla', 'Diego', 'Elena'];
    const currencies = ['CRC', 'USD'];
    const documents = Array.from({ length: 70 }, (_, index) => {
      const provinceIndex = Math.floor(index / 10);
      const [provincia, cantons, geoZone] = provinces[provinceIndex]!;
      const canton = cantons[index % cantons.length]!;
      const districtNumber = (index % 4) + 1;
      const economicGroup = economicGroups[index % economicGroups.length]!;
      return {
        Id: `DEMO-GROUP-${String(index + 1).padStart(3, '0')}`,
        FullName: `Cliente demo ${String(index + 1).padStart(2, '0')}`,
        Name: `Cliente demo ${String(index + 1).padStart(2, '0')}`,
        Phone: `8888-${String(index + 1).padStart(4, '0')}`,
        Email: `demo-${index + 1}@example.test`,
        Balance: 1000 + index * 125,
        CreditLimit: 5000 + index * 250,
        CurrencyName: currencies[index % currencies.length],
        alias: `Alias ${(index % 4) + 1}`,
        personalIdType: ['Cedula', 'DIMEX', 'Pasaporte'][index % 3],
        personalId: `DEMO-ID-${index + 1}`,
        personalEmail: `empresa-${(index % 8) + 1}@example.test`,
        country: 'CR',
        postalCode: `${String(1000 + provinceIndex * 100 + (index % 10)).padStart(4, '0')}`,
        economicGroup,
        clientType: clientTypes[index % clientTypes.length],
        customerType: customerTypes[index % customerTypes.length],
        geoZone,
        segment: segments[index % segments.length],
        zone: `${geoZone} ${index % 2 === 0 ? 'Urbana' : 'Rural'}`,
        route: `Ruta ${(index % 6) + 1}`,
        category: index % 2 === 0 ? 'A' : 'B',
        executive: executives[index % executives.length],
        activeAnalysis: index % 5 === 0 ? 'Inactivo' : 'Activo',
        location: { provincia, canton, distrito: `Distrito ${districtNumber}` },
        demoGroupingKey: demoKey,
      };
    });

    await collection.insertMany(documents);
    console.log(`Insertados ${documents.length} clientes demo en ${collection.collectionName}`);
    console.log(
      'Agrupaciones sugeridas: location.provincia, location.canton, economicGroup, clientType, executive, segment'
    );
  } finally {
    await tenant.close();
  }
} finally {
  await central.close();
}
