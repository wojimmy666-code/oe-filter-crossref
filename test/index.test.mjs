import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import {
  API_BASE_URL, OPENAPI_URL, normalizeCode, getDatasetMeta, getStats, getBySku,
  findByOe, findByCrossRef, listByBrand, lookup
} from 'oe-filter-crossref';

const skus = items => items.map(item => item.sku);
const cli = (...args) => execFileSync(process.execPath, ['bin/cli.mjs', ...args], { encoding: 'utf8' });

test('dataset metadata and endpoints', () => {
  const meta = getDatasetMeta();
  assert.equal(meta.count, 1014);
  assert.equal(meta.license, 'CC BY 4.0');
  assert.equal(meta.attribution_url, 'https://www.dasherfilter.com/lookup/');
  assert.match(meta.disclaimer, /physical sample/);
  assert.equal(API_BASE_URL, 'https://www.dasherfilter.com/api/v1');
  assert.equal(OPENAPI_URL, API_BASE_URL + '/openapi.json');
});

test('statistics count each reference and distinct marque', () => {
  assert.deepEqual(getStats(), {
    totalSkus: 1014, vehicleBrandCount: 66,
    categories: { 'Cabin air': 322, 'Engine air': 543, Oil: 149 },
    makers: { MAHLE: 1750, BOSCH: 1230, 'MANN-FILTER': 189, HENGST: 87, SOFIMA: 60 }
  });
});

test('both packages ship identical data', () => {
  assert.deepEqual(readFileSync('data/skus-index.json'),
    readFileSync('python/oe_filter_crossref/data/skus-index.json'));
});

test('catalogue includes photographed SKU pages and English fitments', () => {
  const { items } = JSON.parse(readFileSync('data/skus-index.json', 'utf8'));
  assert.equal(items.length, 1014);
  assert.equal(new Set(skus(items)).size, 1014);
  const pages = items.filter(item => item.spec_url.startsWith(
    'https://www.dasherfilter.com/products/oe-reference-catalogue/sku/'
  ));
  assert.equal(pages.length, 1011);
  assert.equal(new Set(pages.map(item => item.spec_url)).size, 1011);
  for (const item of pages) {
    assert.match(item.spec_url, /\/sku\/[^/]+\/$/);
    assert.ok(item.photo_url);
  }
  const fitments = items.flatMap(item => item.applications_en);
  assert.equal(fitments.length, 1194);
  for (const fitment of fitments) assert.doesNotMatch(fitment, /\p{Script=Han}/u);
});

test('normalization preserves leading zeros', () => {
  assert.equal(normalizeCode(' 00-a.b / c '), '00ABC');
  assert.equal(normalizeCode(null), '');
});

test('exact SKU and isolated results', () => {
  const item = getBySku('DC-2039C');
  assert.equal(item.primary_oe, '87139-0N010');
  assert.equal(item.dimensions_mm, '214 × 193 × 28');
  assert.deepEqual(getBySku('dc2039c'), item);
  item.oe_numbers.pop();
  assert.equal(getBySku('DC-2039C').oe_numbers.length, 1);
  assert.equal(getBySku('DC-2039'), null);
});

test('primary and secondary OE matches', () => {
  const items = findByOe('87139-0N010');
  assert.deepEqual(skus(items), ['DC-2039C', 'DC-2039M', 'DC-2039N']);
  assert.deepEqual(findByOe('871390n010'), items);
  assert.deepEqual(skus(findByOe('95021102')), ['DA-1122']);
  assert.deepEqual(findByOe('87139'), []);
});

test('cross-references and maker alias', () => {
  assert.deepEqual(skus(findByCrossRef('LX4714')), ['DA-1249']);
  assert.deepEqual(findByCrossRef('LX4714', 'BOSCH'), []);
  const items = findByCrossRef('CUK 2141', 'MANN');
  assert.deepEqual(skus(items), ['DC-2008C']);
  assert.deepEqual(findByCrossRef('cuk2141', 'mann-filter'), items);
});

test('case-insensitive full marques', () => {
  assert.equal(listByBrand('BYD').length, 19);
  assert.deepEqual(listByBrand('byd'), listByBrand('BYD'));
  for (const brand of ['Toyota', 'Mercedes-Benz', 'Land Rover', 'Lynk & Co']) {
    assert.ok(listByBrand(brand).length);
  }
  assert.deepEqual(listByBrand('Land'), []);
});

test('lookup ranks exact, prefix and substring matches', () => {
  assert.equal(lookup('LA120', { mode: 'crossref' })[0].sku, 'DC-2046C');
  assert.equal(lookup('1', { mode: 'crossref' })[0].sku, 'DC-2002C');
  assert.equal(lookup('LX4714')[0].sku, 'DA-1249');
  assert.equal(lookup('LX4714', { mode: 'crossref' })[0].sku, 'DA-1249');
  assert.deepEqual(lookup('LX4714', { mode: 'oe' }), []);
  assert.deepEqual(lookup('871390n010', { mode: 'oe' }), findByOe('87139-0N010'));
  assert.equal(lookup('DC-2039', { mode: 'sku', limit: 1 })[0].sku, 'DC-2039C');
  assert.ok(lookup('Camry', { mode: 'vehicle' }).length);
  assert.equal(lookup('DC').length, 20);
});

test('empty queries, limits and invalid options', () => {
  assert.deepEqual(lookup(' -./ '), []);
  assert.deepEqual(lookup('BYD', { limit: 0 }), []);
  assert.throws(() => lookup('BYD', { limit: -1 }), RangeError);
  assert.throws(() => lookup('BYD', { mode: 'unknown' }), RangeError);
});

test('CLI stats and help', () => {
  assert.match(cli('--stats'), /Cross-references: 3316/);
  assert.deepEqual(JSON.parse(cli('--stats', '--json')), getStats());
  assert.match(cli('--help'), /--maker/);
});

test('CLI JSON lookup modes', () => {
  for (const [args, expected] of [
    [['LX4714'], lookup('LX4714')],
    [['--sku', 'DC-2039C'], [getBySku('DC-2039C')]],
    [['--oe', '871390n010'], findByOe('871390n010')],
    [['--brand', 'BYD', '--limit', '2'], listByBrand('BYD').slice(0, 2)],
    [['--crossref', 'CUK 2141', '--maker', 'MANN'], findByCrossRef('CUK 2141', 'MANN')]
  ]) assert.deepEqual(JSON.parse(cli(...args, '--json')), expected);
});

test('CLI human output and missing SKU', () => {
  assert.match(cli('LX4714'), /Matched Cross-Refs: MAHLE: LX4714\n/);
  const output = cli('--crossref', 'CUK 2141', '--maker', 'MANN');
  assert.match(output, /Matched Cross-Refs: MANN-FILTER: CUK 2141/);
  assert.match(output, /spec_url: https:/);
  assert.equal(cli('--sku', 'missing').trim(), 'No matches.');
});

test('CLI rejects invalid arguments', () => {
  for (const args of [[], ['--limit', '-1', 'BYD'], ['--maker', 'MANN', 'BYD']]) {
    assert.equal(spawnSync(process.execPath, ['bin/cli.mjs', ...args]).status, 2);
  }
});
