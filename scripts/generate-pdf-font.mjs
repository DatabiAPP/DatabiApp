// Regenera reports/fonts/dejavuSansBase64.ts a partir de un DejaVuSans.ttf.
// Uso: node scripts/generate-pdf-font.mjs <ruta/a/DejaVuSans.ttf>
// (el TTF sale del paquete npm `dejavu-fonts-ttf`: node_modules/dejavu-fonts-ttf/ttf/DejaVuSans.ttf)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const source = process.argv[2];
if (!source) {
  console.error('Falta la ruta al archivo DejaVuSans.ttf');
  process.exit(1);
}

const base64 = readFileSync(source).toString('base64');
const target = fileURLToPath(new URL('../reports/fonts/dejavuSansBase64.ts', import.meta.url));
writeFileSync(
  target,
  `// Generado por scripts/generate-pdf-font.mjs a partir de DejaVuSans.ttf (licencia: reports/fonts/DEJAVU-LICENSE.txt).\n` +
    `// Se embebe en el código para que el PDF no dependa de archivos sueltos en el despliegue.\n` +
    `export const DEJAVU_SANS_BASE64 =\n  '${base64}';\n`
);
console.log(`Fuente escrita en ${target} (${Math.round(base64.length / 1024)} KB en base64)`);