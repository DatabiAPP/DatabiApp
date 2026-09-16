import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDistritoModel } from '../models/Geographic.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const POSTAL_CODES_FILE = path.join(__dirname, '../data/codigosPostales.md');

/**
 * El código postal costarricense es el mismo código de 5 dígitos
 * provincia+cantón+distrito que ya se usa como _id del Distrito (ver
 * data/codigosPostales.md: "Provincia Cantón Distrito Código postal"), así
 * que basta con extraer el número al final de cada línea; no hace falta
 * parsear las columnas de nombre.
 */
function parsePostalCodes(raw: string): number[] {
  return raw
    .split('\n')
    .slice(1) // encabezado
    .map(line => line.trim())
    .filter(Boolean)
    .map(line => line.match(/(\d{5})\s*$/)?.[1])
    .filter((code): code is string => Boolean(code))
    .map(Number);
}

export async function syncPostalCodes(): Promise<{
  total: number;
  matched: number;
  unmatched: number[];
}> {
  const raw = fs.readFileSync(POSTAL_CODES_FILE, 'utf-8');
  const codes = parsePostalCodes(raw);

  const Distrito = getDistritoModel();
  const existing = await Distrito.find({ _id: { $in: codes } })
    .select('_id')
    .lean<{ _id: number }[]>();
  const existingIds = new Set(existing.map(d => d._id));

  const matchedCodes = codes.filter(code => existingIds.has(code));
  const unmatched = codes.filter(code => !existingIds.has(code));

  if (matchedCodes.length > 0) {
    await Distrito.bulkWrite(
      matchedCodes.map(code => ({
        updateOne: {
          filter: { _id: code },
          update: { $set: { codigoPostal: code } },
        },
      })),
      { ordered: false }
    );
  }

  return { total: codes.length, matched: matchedCodes.length, unmatched };
}
