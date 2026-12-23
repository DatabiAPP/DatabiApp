import assert from 'node:assert/strict';
import test from 'node:test';
import { createZipArchive } from '../utils/zipArchive.js';

test('creates a zip archive with all entries and a central directory', () => {
  const archive = createZipArchive([
    { name: 'ventas.xlsx', content: Buffer.from('xlsx') },
    { name: 'resumen.pdf', content: Buffer.from('pdf') },
  ]);

  assert.equal(archive.readUInt32LE(0), 0x04034b50);
  assert.equal(archive.readUInt32LE(archive.length - 22), 0x06054b50);
  assert.equal(archive.readUInt16LE(archive.length - 12), 2);
  assert.match(archive.toString('utf8'), /ventas\.xlsx/);
  assert.match(archive.toString('utf8'), /resumen\.pdf/);
});
