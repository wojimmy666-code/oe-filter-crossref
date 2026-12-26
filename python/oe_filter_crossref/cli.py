import argparse
import json
from . import (FilterSku, find_by_cross_ref, find_by_oe, get_by_sku, get_stats,
               list_by_brand, lookup, normalize_code)


def _print_item(item: FilterSku, query: str, maker: str, exact: bool) -> None:
    key = normalize_code(query)
    matches = []
    for name, codes in item["cross_references"].items():
        if maker and name != maker:
            continue
        selected = [value for value in codes
                    if (normalize_code(value) == key if exact else key in normalize_code(value))]
        if selected:
            matches.append(name + ": " + ", ".join(selected))
    print(f"SKU: {item['sku']}")
    print(f"Category: {item['category']}")
    print(f"Primary OE: {item['primary_oe']}")
    print(f"Dimensions (mm): {item['dimensions_mm']}")
    print("Matched Cross-Refs: " + (" | ".join(matches) or "—"))
    print("Applications: " + "; ".join(item["applications_en"]))
    print(f"spec_url: {item['spec_url']}")


def main() -> None:
    parser = argparse.ArgumentParser(
        prog="oe-filter-crossref", allow_abbrev=False,
        description="Search SKU, OE, aftermarket codes and vehicle applications."
    )
    parser.add_argument("query", nargs="?")
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--sku")
    group.add_argument("--oe")
    group.add_argument("--crossref")
    group.add_argument("--brand")
    group.add_argument("--stats", action="store_true")
    parser.add_argument("--maker", help="Restrict --crossref by maker (MANN aliases MANN-FILTER)")
    parser.add_argument("--limit", help="Maximum results (default 20 for a general query)")
    parser.add_argument("--json", action="store_true", help="Print structured output")
    args = parser.parse_args()
    queries = [value for value in (args.query, args.sku, args.oe, args.crossref, args.brand)
               if value is not None]
    if args.stats:
        queries.append("--stats")
    if len(queries) != 1 or not queries[0].strip():
        parser.error("Provide exactly one query, lookup option or --stats")
    maker = (args.maker or "").strip().upper()
    if args.maker is not None and (not args.crossref or not maker):
        parser.error("--maker requires a name and --crossref")
    if maker == "MANN":
        maker = "MANN-FILTER"
    limit = 20 if args.query else 2**53 - 1
    if args.limit is not None:
        if not args.limit.isascii() or not args.limit.isdecimal() or int(args.limit) > 2**53 - 1:
            parser.error("--limit must be a non-negative integer")
        limit = int(args.limit)
    if args.stats:
        stats = get_stats()
        if args.json:
            print(json.dumps(stats))
        else:
            print("Total SKUs:", stats["totalSkus"])
            print("Vehicle brands:", stats["vehicleBrandCount"])
            print("Cross-references:", sum(stats["makers"].values()))
            for label, count in {**stats["categories"], **stats["makers"]}.items():
                print(f"{label}: {count}")
        return

    if args.sku:
        item = get_by_sku(args.sku)
        results = [item] if item else []
    elif args.oe:
        results = find_by_oe(args.oe)
    elif args.crossref:
        results = find_by_cross_ref(args.crossref, maker)
    elif args.brand:
        results = list_by_brand(args.brand)
    else:
        results = lookup(args.query, limit=limit)
    results = results[:limit]
    if args.json:
        print(json.dumps(results))
    elif not results:
        print("No matches.")
    else:
        for index, item in enumerate(results):
            if index:
                print()
            _print_item(item, args.crossref or args.query, maker, bool(args.crossref))
