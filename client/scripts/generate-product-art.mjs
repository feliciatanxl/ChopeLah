/**
 * Generates ChopeLah's studio product renders into public/images/equipment.
 * Run: npm run art
 *
 * These are original illustrations (no third-party imagery). Swap any file for
 * licensed product photography by keeping the same file name, or set
 * `photos` on the equipment record in the staff inventory screen.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PRODUCTS_A } from './product-art/products-a.mjs';
import { PRODUCTS_B } from './product-art/products-b.mjs';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const out = join(root, 'public', 'images', 'equipment');
mkdirSync(out, { recursive: true });

const all = { ...PRODUCTS_A, ...PRODUCTS_B };
let bytes = 0;
for (const [name, draw] of Object.entries(all)) {
  const svg = draw().replace(/\n\s+/g, '\n').trim();
  writeFileSync(join(out, `${name}.svg`), svg);
  bytes += svg.length;
}
console.log(`Wrote ${Object.keys(all).length} renders (${(bytes / 1024).toFixed(0)} KB) to ${out}`);
