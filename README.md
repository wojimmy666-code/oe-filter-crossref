# oe-filter-crossref

Search 1,014 passenger-car cabin, engine air and oil filter SKUs offline. Both packages include the same HDASHER catalogue with 3,316 aftermarket references across five makers and 1,194 English fitments for 66 vehicle marques. The first lookup reads the bundled JSON into memory.

## JavaScript and TypeScript

Node.js 18 or newer. The ESM package includes TypeScript declarations.

```sh
npm install oe-filter-crossref
```

```js
import { getBySku, findByOe, findByCrossRef, lookup } from 'oe-filter-crossref'

console.log(getBySku('DC-2039C')?.dimensions_mm)
console.log(findByOe('871390n010').map(item => item.sku))
console.log(findByCrossRef('CUK 2141', 'MANN')[0]?.sku)
console.log(lookup('Camry', { mode: 'vehicle', limit: 3 }))
```

## Python

Python 3.9 or newer. The package uses the standard library and includes type hints.

```sh
python -m pip install oe-filter-crossref
```

```python
from oe_filter_crossref import get_by_sku, find_by_oe, find_by_cross_ref, lookup

print(get_by_sku("DC-2039C")["dimensions_mm"])
print([item["sku"] for item in find_by_oe("871390n010")])
print(find_by_cross_ref("CUK 2141", "MANN")[0]["sku"])
print(lookup("Camry", mode="vehicle", limit=3))
```

## CLI

Both installations provide `oe-filter-crossref`. For a local npm installation use `npx oe-filter-crossref`. Python also supports `python -m oe_filter_crossref`.

```sh
oe-filter-crossref "Toyota Camry" --limit 3
oe-filter-crossref --sku DC-2039C
oe-filter-crossref --oe 87139-0N010 --json
oe-filter-crossref --crossref "CUK 2141" --maker MANN
oe-filter-crossref --brand BYD --limit 5
oe-filter-crossref --stats
oe-filter-crossref --help
```

Choose one query, lookup flag or `--stats`. The `--maker` filter applies to `--crossref`. General queries return up to 20 records by default. Exact searches return all matches unless capped with `--limit`. Use `--json` for a record array or a statistics object. An empty result prints `No matches.` or `[]`. Invalid arguments exit with status 2.

## API

| JavaScript | Python | Result |
| --- | --- | --- |
| `normalizeCode(value)` | `normalize_code(value)` | Uppercase text with whitespace, hyphens, slashes and dots removed. Pass codes as strings to preserve leading zeros. |
| `getDatasetMeta()` | `get_dataset_meta()` | `license`, `attribution_url`, `disclaimer`, `count` |
| `getStats()` | `get_stats()` | `totalSkus`, `categories`, `makers` (reference counts), `vehicleBrandCount` |
| `getBySku(sku)` | `get_by_sku(sku)` | One exact normalized SKU or `null` / `None` |
| `findByOe(oe)` | `find_by_oe(oe)` | Records matching a primary or secondary OE number |
| `findByCrossRef(code, maker?)` | `find_by_cross_ref(code, maker=None)` | Exact aftermarket code matches. Maker names ignore case and `MANN` aliases `MANN-FILTER`. |
| `listByBrand(brand)` | `list_by_brand(brand)` | Records for a full vehicle marque, ignoring case |
| `lookup(query, { mode, limit })` | `lookup(query, mode="all", limit=20)` | Ranked search results |

The optional lookup mode selects `sku`, `oe`, `crossref`, `vehicle` (application text) or `all` (default). Exact matches come first, followed by prefixes and then substrings. Ties follow catalogue order. Each SKU appears once. Empty normalized queries and a zero limit produce empty lists. The limit must be a non-negative safe integer.

Records use the original fields `sku`, `category`, `construction`, `primary_oe`, `oe_numbers`, `cross_references` (maker to code list), `dimensions_mm`, `thread`, `planning_moq`, `applications_en`, `photo_url` (nullable), `spec_url` and `rfq_url`.

Both libraries export `API_BASE_URL` and `OPENAPI_URL` for online integrations. See the [developer guide](https://www.dasherfilter.com/developers/), [OpenAPI definition](https://www.dasherfilter.com/api/v1/openapi.json) and [catalogue](https://www.dasherfilter.com/lookup/).

## Cross-reference hubs

[MAHLE](https://www.dasherfilter.com/products/oe-reference-catalogue/cross-reference/mahle/) · [BOSCH](https://www.dasherfilter.com/products/oe-reference-catalogue/cross-reference/bosch/) · [MANN-FILTER](https://www.dasherfilter.com/products/oe-reference-catalogue/cross-reference/mann-filter/) · [HENGST](https://www.dasherfilter.com/products/oe-reference-catalogue/cross-reference/hengst/) · [SOFIMA](https://www.dasherfilter.com/products/oe-reference-catalogue/cross-reference/sofima/)

## Guides, Tools & Regional Editions

- [Batch OE / MANN / MAHLE Matcher](https://www.dasherfilter.com/tools/batch-oe-matcher/) — Paste up to 200 codes to check cross-references in one batch.
- [Filter size chart for BYD, MG, Chery, Geely, Haval, Changan and Tesla](https://www.dasherfilter.com/products/ev-chinese-export-filter-size-chart/) — Compare dimensions across 106 SKUs.
- [OE reference catalogue](https://www.dasherfilter.com/products/oe-reference-catalogue/) — Browse 1,011 dedicated SKU specification pages with product photos.
- [Cabin filter sizes and OE numbers for BYD Atto 3, Dolphin and Seal U](https://www.dasherfilter.com/guides/byd-atto-3-dolphin-seal-u-cabin-filter-size-oe-guide/)
- [MANN-FILTER, MAHLE and private-label cabin filters compared](https://www.dasherfilter.com/guides/mann-filter-vs-mahle-vs-private-label-cabin-filters/)
- [HEPA and activated carbon cabin filters for EVs](https://www.dasherfilter.com/guides/ev-hepa-vs-activated-carbon-cabin-filters/)

Regional editions are available in [Deutsch](https://www.dasherfilter.com/de/), [Français](https://www.dasherfilter.com/fr/) and [Português](https://www.dasherfilter.com/pt/).

## Data and fitment

The software is MIT licensed. The bundled catalogue is provided by [HDASHER](https://www.dasherfilter.com/lookup/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The original data is distributed unchanged. Credit HDASHER, link to the source and license, and indicate changes when redistributing the data.

HDASHER is an independent manufacturer. OE and aftermarket references are for catalogue lookup only. Before production, verify dimensions, sealing and fit on a physical sample for the exact vehicle.

## Development

Run `npm test` and `npm pack --dry-run` with Node 24. For Python, install the project with `python -m pip install -e .` and run `python -m unittest discover -s test -v`. Maintainers can refresh both data copies with `node scripts/sync-data.mjs` and review the counts and test fixtures before release.

To sync from a local website build, pass the path to its SKU index.

```sh
node scripts/sync-data.mjs ../hdasher-filter/website/dist/api/v1/skus/index.json
```
