"""Offline lookup for HDASHER passenger-car filters."""
import json
import re
from copy import deepcopy
from functools import lru_cache
from importlib.resources import files
from typing import Literal, Optional, TypedDict, Union

API_BASE_URL = "https://www.dasherfilter.com/api/v1"
OPENAPI_URL = API_BASE_URL + "/openapi.json"


class FilterSku(TypedDict):
    sku: str
    category: str
    construction: str
    primary_oe: str
    oe_numbers: list[str]
    cross_references: dict[str, list[str]]
    dimensions_mm: str
    thread: str
    planning_moq: int
    applications_en: list[str]
    photo_url: Optional[str]
    spec_url: str
    rfq_url: str


class DatasetMeta(TypedDict):
    license: str
    attribution_url: str
    disclaimer: str
    count: int


class Stats(TypedDict):
    totalSkus: int
    categories: dict[str, int]
    makers: dict[str, int]
    vehicleBrandCount: int


class _Dataset(DatasetMeta):
    items: list[FilterSku]


@lru_cache(maxsize=1)
def _load() -> _Dataset:
    path = files("oe_filter_crossref").joinpath("data/skus-index.json")
    return json.loads(path.read_text(encoding="utf-8"))


def normalize_code(value: Union[str, int, None]) -> str:
    return re.sub(r"[\s./-]", "", str(value).upper()) if value is not None else ""


def _marque(application: str) -> str:
    match = re.match(r"Land Rover|Great Wall|Alfa Romeo|Lynk & Co|\S+", application, re.I)
    return match.group().upper() if match else ""


def get_dataset_meta() -> DatasetMeta:
    data = _load()
    return DatasetMeta(license=data["license"], attribution_url=data["attribution_url"],
                       disclaimer=data["disclaimer"], count=data["count"])


def get_stats() -> Stats:
    categories: dict[str, int] = {}
    makers: dict[str, int] = {}
    brands = set()
    items = _load()["items"]
    for item in items:
        category = item["category"]
        categories[category] = categories.get(category, 0) + 1
        for maker, codes in item["cross_references"].items():
            makers[maker] = makers.get(maker, 0) + len(codes)
        brands.update(_marque(app) for app in item["applications_en"])
    return Stats(totalSkus=len(items), categories=categories, makers=makers,
                 vehicleBrandCount=len(brands))


def get_by_sku(sku: str) -> Optional[FilterSku]:
    key = normalize_code(sku)
    for item in _load()["items"]:
        if normalize_code(item["sku"]) == key:
            return deepcopy(item)
    return None


def _oe_codes(item: FilterSku) -> list[str]:
    return [item["primary_oe"], *item["oe_numbers"]]


def find_by_oe(oe: str) -> list[FilterSku]:
    key = normalize_code(oe)
    return deepcopy([item for item in _load()["items"]
                     if key and any(normalize_code(code) == key for code in _oe_codes(item))])


def find_by_cross_ref(code: str, maker: Optional[str] = None) -> list[FilterSku]:
    key = normalize_code(code)
    brand = (maker or "").strip().upper()
    if brand == "MANN":
        brand = "MANN-FILTER"
    return deepcopy([
        item for item in _load()["items"]
        if key and any((not brand or source == brand)
                       and any(normalize_code(value) == key for value in codes)
                       for source, codes in item["cross_references"].items())
    ])


def list_by_brand(brand: str) -> list[FilterSku]:
    name = brand.strip().upper()
    return deepcopy([item for item in _load()["items"]
                     if any(_marque(app) == name for app in item["applications_en"])])


def lookup(query: str, mode: Literal["all", "sku", "oe", "crossref", "vehicle"] = "all",
           limit: int = 20) -> list[FilterSku]:
    if mode not in ("all", "sku", "oe", "crossref", "vehicle"):
        raise ValueError("Invalid lookup mode")
    if type(limit) is not int or limit < 0 or limit > 2**53 - 1:
        raise ValueError("Limit must be a non-negative integer")
    key = normalize_code(query)
    if not key or not limit:
        return []

    ranks: list[list[FilterSku]] = [[], [], []]
    for item in _load()["items"]:
        fields = {
            "sku": [item["sku"]],
            "oe": _oe_codes(item),
            "crossref": [code for codes in item["cross_references"].values() for code in codes],
            "vehicle": item["applications_en"],
        }
        values = fields[mode] if mode != "all" else [v for group in fields.values() for v in group]
        codes = [normalize_code(value) for value in values]
        if key in codes:
            ranks[0].append(item)
        elif any(code.startswith(key) for code in codes):
            ranks[1].append(item)
        elif any(key in code for code in codes):
            ranks[2].append(item)
    return deepcopy([item for group in ranks for item in group][:limit])
