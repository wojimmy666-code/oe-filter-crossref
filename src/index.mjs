import { readFileSync } from 'node:fs';

export const API_BASE_URL = 'https://www.dasherfilter.com/api/v1';
export const OPENAPI_URL = API_BASE_URL + '/openapi.json';

let dataset;
function load() {
  if (!dataset) {
    const path = new URL('../data/skus-index.json', import.meta.url);
    dataset = JSON.parse(readFileSync(path, 'utf8'));
  }
  return dataset;
}

export function normalizeCode(value) {
  return String(value ?? '').toUpperCase().replace(/[\s./-]/g, '');
}

function marque(application) {
  return application.match(/^(Land Rover|Great Wall|Alfa Romeo|Lynk & Co|\S+)/i)?.[0];
}

export function getDatasetMeta() {
  const { license, attribution_url, disclaimer, count } = load();
  return { license, attribution_url, disclaimer, count };
}

export function getStats() {
  const categories = {};
  const makers = {};
  const brands = new Set();
  const { items } = load();
  for (const item of items) {
    categories[item.category] = (categories[item.category] ?? 0) + 1;
    for (const [maker, codes] of Object.entries(item.cross_references)) {
      makers[maker] = (makers[maker] ?? 0) + codes.length;
    }
    for (const application of item.applications_en) {
      brands.add(marque(application)?.toUpperCase());
    }
  }
  return { totalSkus: items.length, categories, makers, vehicleBrandCount: brands.size };
}

export function getBySku(sku) {
  const key = normalizeCode(sku);
  const item = load().items.find(row => normalizeCode(row.sku) === key);
  return item ? structuredClone(item) : null;
}

function oeCodes(item) {
  return [item.primary_oe, ...item.oe_numbers];
}

export function findByOe(oe) {
  const key = normalizeCode(oe);
  return structuredClone(load().items.filter(item =>
    key && oeCodes(item).some(code => normalizeCode(code) === key)
  ));
}

export function findByCrossRef(code, maker) {
  const key = normalizeCode(code);
  const name = maker?.trim().toUpperCase();
  const brand = name === 'MANN' ? 'MANN-FILTER' : name;
  return structuredClone(load().items.filter(item =>
    key && Object.entries(item.cross_references).some(([source, codes]) =>
      (!brand || source === brand) && codes.some(value => normalizeCode(value) === key)
    )
  ));
}

export function listByBrand(brand) {
  const name = brand.trim().toUpperCase();
  return structuredClone(load().items.filter(item =>
    item.applications_en.some(application => marque(application)?.toUpperCase() === name)
  ));
}

export function lookup(query, { mode = 'all', limit = 20 } = {}) {
  if (!['all', 'sku', 'oe', 'crossref', 'vehicle'].includes(mode)) {
    throw new RangeError('Invalid lookup mode');
  }
  if (!Number.isSafeInteger(limit) || limit < 0) {
    throw new RangeError('Limit must be a non-negative integer');
  }
  const key = normalizeCode(query);
  if (!key || !limit) return [];

  const ranks = [[], [], []];
  for (const item of load().items) {
    const fields = {
      sku: [item.sku],
      oe: oeCodes(item),
      crossref: Object.values(item.cross_references).flat(),
      vehicle: item.applications_en
    };
    const values = mode === 'all' ? Object.values(fields).flat() : fields[mode];
    let rank = Infinity;
    for (const value of values) {
      const code = normalizeCode(value);
      if (code === key) {
        rank = 0;
        break;
      }
      if (code.startsWith(key)) rank = 1;
      else if (rank > 2 && code.includes(key)) rank = 2;
    }
    if (rank < Infinity) ranks[rank].push(item);
  }
  return structuredClone(ranks.flat().slice(0, limit));
}
