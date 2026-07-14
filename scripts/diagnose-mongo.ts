import 'dotenv/config';
import mongoose from 'mongoose';
import dns from 'node:dns';
import { promisify } from 'util';

dns.setServers(['1.1.1.1', '1.0.0.1']);

const resolveSrv = promisify(dns.resolveSrv);
const resolve4 = promisify(dns.resolve4);

async function diagnose() {
  try {
    console.log('🔍 === DIAGNÓSTICO DE MONGODB ATLAS === \n');

    const mongoUri = process.env.MONGO_URI;
    if (!mongoUri) {
      console.error('❌ MONGO_URI no está definida');
      return;
    }

    console.log('📋 URI Configurada:');
    console.log(`   ${mongoUri.substring(0, 80)}...\n`);

    // Extraer el host SRV de la URI
    const match = mongoUri.match(/mongodb\+srv:\/\/[^@]+@([^/]+)/);
    if (!match) {
      console.error('❌ No se puede extraer el host de la URI');
      return;
    }
    const srvHost = match[1];
    console.log(`📍 SRV Host: ${srvHost}\n`);

    // Intentar resolver DNS SRV
    console.log('🔗 Resolviendo SRV Record...');
    try {
      const srvRecords = await resolveSrv(`_mongodb._tcp.${srvHost}`);
      console.log(`✓ SRV Records encontrados: ${srvRecords.length}`);
      srvRecords.forEach((record, i) => {
        console.log(`  [${i + 1}] ${record.name}:${record.port}`);
      });
    } catch (err) {
      console.warn(`⚠️ No se pudo resolver SRV: ${(err as Error).message}`);
    }

    console.log('\n⏳ Intentando conectar a MongoDB...');
    const start = Date.now();

    const conn = await mongoose.connect(mongoUri, {
      serverApi: { version: '1' as const, strict: true, deprecationErrors: true },
      serverSelectionTimeoutMS: 30000,
      socketTimeoutMS: 45000,
      connectTimeoutMS: 15000,
    });

    const elapsed = Date.now() - start;
    console.log(`✓ Conexión exitosa en ${elapsed}ms\n`);

    // Obtener info del replica set
    console.log('📊 Información del Cluster:');
    const admin = conn.connection.db?.admin();
    if (admin) {
      const serverStatus = await admin.serverStatus();
      console.log(`✓ Estado del servidor: ${serverStatus.ok === 1 ? 'OK' : 'ERROR'}`);

      const listDbs = await admin.listDatabases();
      console.log(`✓ Bases de datos disponibles: ${listDbs.databases.length}`);
      console.log(`✓ Tamaño total: ${(listDbs.totalSize / 1024 / 1024 / 1024).toFixed(2)} GB\n`);

      // Listar bases de datos importantes
      console.log('📚 Bases de datos:');
      listDbs.databases
        .sort((a, b) => (b.sizeOnDisk || 0) - (a.sizeOnDisk || 0))
        .slice(0, 10)
        .forEach(db => {
          const sizeGb = ((db.sizeOnDisk || 0) / 1024 / 1024 / 1024).toFixed(2);
          console.log(`  - ${db.name} (${sizeGb} GB)`);
        });
    }

    await mongoose.disconnect();
    console.log('\n✅ Diagnóstico completado exitosamente');
  } catch (err: any) {
    console.error('\n❌ Error durante diagnóstico:');
    console.error(`   ${err.message}`);

    if (err.reason) {
      console.error('\n📍 Detalles del Topology:');
      const reason = err.reason;
      console.error(`   Tipo: ${reason.type}`);
      console.error(`   Compatible: ${reason.compatible}`);
      if (reason.servers) {
        console.error(`   Servidores:`);
        for (const [host, desc] of reason.servers) {
          console.error(`     - ${host}: ${desc.type}`);
        }
      }
    }

    console.error('\n💡 Posibles soluciones:');
    console.error('   1. Verifica que MongoDB Atlas está en línea (https://cloud.mongodb.com)');
    console.error('   2. Revisa el IP whitelist en MongoDB Atlas (Security → Network Access)');
    console.error('   3. Verifica que las credenciales sean correctas');
    console.error('   4. Prueba en otra red (el firewall podría bloquear)');
    console.error(
      '   5. Verifica que DNS puede resolver: nslookup _mongodb._tcp.<cluster>.mongodb.net'
    );

    process.exit(1);
  }
}

diagnose();
