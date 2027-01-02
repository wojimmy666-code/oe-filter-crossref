import { readFile, writeFile } from 'node:fs/promises';
import { API_BASE_URL } from '../src/index.mjs';

const paths = [
  new URL('../data/skus-index.json', import.meta.url),
  new URL('../python/oe_filter_crossref/data/skus-index.json', import.meta.url)
];
async function downloadCatalogue() {
  const response = await fetch(API_BASE_URL + '/skus/index.json', {
    signal: AbortSignal.timeout(30000)
  });
  if (!response.ok) throw new Error('Catalogue request failed with HTTP ' + response.status);
  return Buffer.from(await response.arrayBuffer());
}

const source = process.argv[2];
const bytes = source ? await readFile(source) : await downloadCatalogue();
const data = JSON.parse(bytes.toString('utf8'));
if (data.license !== 'CC BY 4.0' || !data.attribution_url || !data.disclaimer ||
    !Array.isArray(data.items) || !data.items.length || data.items.length !== data.count) {
  throw new Error('Invalid catalogue metadata');
}
const strings = value => Array.isArray(value) && value.every(s => typeof s === 'string');
for (const item of data.items) {
  if (!item.sku || !item.category || !item.primary_oe || !strings(item.oe_numbers) ||
      !strings(item.applications_en) || item.applications_en.some(app => /\p{Script=Han}/u.test(app)) ||
      !item.spec_url || !item.cross_references ||
      !Object.values(item.cross_references).every(strings)) {
    throw new Error('Invalid catalogue record');
  }
}

const original = await Promise.all(paths.map(path => readFile(path)));
try {
  for (const path of paths) await writeFile(path, bytes);
} catch (error) {
  await Promise.all(paths.map((path, index) => writeFile(path, original[index])));
  throw error;
}
console.log('Updated both catalogues with ' + data.count + ' SKUs.');
