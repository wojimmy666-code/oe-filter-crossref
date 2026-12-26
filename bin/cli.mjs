#!/usr/bin/env node
import { parseArgs } from 'node:util';
import {
  findByCrossRef, findByOe, getBySku, getStats, listByBrand, lookup, normalizeCode
} from '../src/index.mjs';

const help = `Usage: oe-filter-crossref <query> [--limit N] [--json]
       oe-filter-crossref --sku ID | --oe CODE | --crossref CODE [--maker NAME] | --brand MARQUE
       oe-filter-crossref --stats [--json]
       oe-filter-crossref --help

Search SKU, OE, aftermarket codes and vehicle applications.
Use --limit N to cap results (default 20 for a general query).
Use --json for structured output. MANN is an alias for MANN-FILTER.`;

function printItem(item, query, maker, exact) {
  const key = normalizeCode(query);
  const matches = [];
  for (const [name, codes] of Object.entries(item.cross_references)) {
    if (maker && name !== maker) continue;
    const selected = codes.filter(value => {
      const code = normalizeCode(value);
      return exact ? code === key : code.includes(key);
    });
    if (selected.length) matches.push(name + ': ' + selected.join(', '));
  }
  console.log([
    'SKU: ' + item.sku,
    'Category: ' + item.category,
    'Primary OE: ' + item.primary_oe,
    'Dimensions (mm): ' + item.dimensions_mm,
    'Matched Cross-Refs: ' + (matches.join(' | ') || '—'),
    'Applications: ' + item.applications_en.join('; '),
    'spec_url: ' + item.spec_url
  ].join('\n'));
}

function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      sku: { type: 'string' }, oe: { type: 'string' }, crossref: { type: 'string' },
      maker: { type: 'string' }, brand: { type: 'string' }, limit: { type: 'string' },
      json: { type: 'boolean' }, stats: { type: 'boolean' }, help: { type: 'boolean' }
    }
  });
  if (values.help) return console.log(help);
  const { sku, oe, crossref, brand, stats, json } = values;
  const queries = [...positionals, sku, oe, crossref, brand, stats].filter(v => v !== undefined);
  if (queries.length !== 1 || !String(queries[0]).trim()) {
    throw new Error('Provide exactly one query, lookup option or --stats');
  }
  if (values.maker !== undefined && (!crossref || !values.maker.trim())) {
    throw new Error('--maker requires a name and --crossref');
  }
  const limit = Number(values.limit ?? (positionals.length ? 20 : Number.MAX_SAFE_INTEGER));
  if (!Number.isSafeInteger(limit) || !/^\d+$/.test(String(values.limit ?? limit))) {
    throw new Error('--limit must be a non-negative integer');
  }
  if (stats) {
    const data = getStats();
    if (json) return console.log(JSON.stringify(data));
    console.log('Total SKUs: ' + data.totalSkus);
    console.log('Vehicle brands: ' + data.vehicleBrandCount);
    console.log('Cross-references: ' + Object.values(data.makers).reduce((sum, n) => sum + n, 0));
    for (const [label, count] of Object.entries({ ...data.categories, ...data.makers })) {
      console.log(label + ': ' + count);
    }
    return;
  }
  let maker = values.maker?.trim().toUpperCase();
  if (maker === 'MANN') maker = 'MANN-FILTER';
  let results;
  if (sku) results = [getBySku(sku)].filter(Boolean);
  else if (oe) results = findByOe(oe);
  else if (crossref) results = findByCrossRef(crossref, maker);
  else if (brand) results = listByBrand(brand);
  else results = lookup(positionals[0], { limit });
  results = results.slice(0, limit);
  if (json) return console.log(JSON.stringify(results));
  if (!results.length) return console.log('No matches.');
  results.forEach((item, index) => {
    if (index) console.log();
    printItem(item, crossref ?? positionals[0], maker, Boolean(crossref));
  });
}

try {
  main();
} catch (error) {
  console.error(error.message + '\nUse --help for usage.');
  process.exitCode = 2;
}
