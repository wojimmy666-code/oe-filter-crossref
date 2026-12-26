export const API_BASE_URL: string;
export const OPENAPI_URL: string;

export interface FilterSku {
  sku: string;
  category: string;
  construction: string;
  primary_oe: string;
  oe_numbers: string[];
  cross_references: Record<string, string[]>;
  dimensions_mm: string;
  thread: string;
  planning_moq: number;
  applications_en: string[];
  photo_url: string | null;
  spec_url: string;
  rfq_url: string;
}

export interface DatasetMeta {
  license: string;
  attribution_url: string;
  disclaimer: string;
  count: number;
}

export interface Stats {
  totalSkus: number;
  categories: Record<string, number>;
  makers: Record<string, number>;
  vehicleBrandCount: number;
}

export interface LookupOptions {
  mode?: 'all' | 'sku' | 'oe' | 'crossref' | 'vehicle';
  limit?: number;
}

export function normalizeCode(value: string | number | null | undefined): string;
export function getDatasetMeta(): DatasetMeta;
export function getStats(): Stats;
export function getBySku(sku: string): FilterSku | null;
export function findByOe(oe: string): FilterSku[];
export function findByCrossRef(code: string, maker?: string): FilterSku[];
export function listByBrand(brand: string): FilterSku[];
export function lookup(query: string, options?: LookupOptions): FilterSku[];
