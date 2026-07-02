#!/usr/bin/env node
/**
 * Script post-build para reescribir imports de .ts a .js en archivos compilados
 * Necesario para Serverless Functions en Vercel con ESM nativo
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.join(__dirname, '../dist/api');

function rewriteExtensions(filePath) {
  try {
    let contents = fs.readFileSync(filePath, 'utf8');
    const original = contents;

    // Reescribir imports de rutas locales sin extensión a .js
    // Patrón: from [quotes](relative/path)[quotes] -> from [quotes](relative/path.js)[quotes]
    contents = contents.replace(
      /from\s+(['"`])(\.\.?\/[^'"`.]+?)(?<!\.js)(?<!\.json)(['"`])/g,
      'from $1$2.js$3'
    );

    if (original !== contents) {
      fs.writeFileSync(filePath, contents, 'utf8');
      console.log(`✓ Reescrito: ${filePath}`);
    }
  } catch (error) {
    console.error(`Error procesando ${filePath}:`, error.message);
  }
}

function processDirectory(dir) {
  try {
    const files = fs.readdirSync(dir);
    files.forEach(file => {
      const filePath = path.join(dir, file);
      const stat = fs.statSync(filePath);

      if (stat.isDirectory()) {
        processDirectory(filePath);
      } else if (file.endsWith('.js')) {
        rewriteExtensions(filePath);
      }
    });
  } catch (error) {
    console.error(`Error leyendo directorio ${dir}:`, error.message);
  }
}

// Ejecutar
if (fs.existsSync(distDir)) {
  console.log('📝 Reescribiendo extensiones de imports...');
  processDirectory(distDir);
  console.log('✓ Proceso completado');
} else {
  console.warn(`⚠ Directorio ${distDir} no existe`);
}
