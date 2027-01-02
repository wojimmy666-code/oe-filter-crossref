import json
import subprocess
import sys
import unittest
from pathlib import Path

import oe_filter_crossref as filters


def skus(items):
    return [item["sku"] for item in items]


def cli(*args):
    return subprocess.check_output([sys.executable, "-m", "oe_filter_crossref", *args],
                                   encoding="utf-8")


class FilterTests(unittest.TestCase):
    def test_metadata(self):
        meta = filters.get_dataset_meta()
        self.assertEqual(meta["count"], 1014)
        self.assertEqual(meta["license"], "CC BY 4.0")
        self.assertEqual(meta["attribution_url"], "https://www.dasherfilter.com/lookup/")
        self.assertIn("physical sample", meta["disclaimer"])
        self.assertEqual(filters.API_BASE_URL, "https://www.dasherfilter.com/api/v1")
        self.assertEqual(filters.OPENAPI_URL, filters.API_BASE_URL + "/openapi.json")

    def test_stats(self):
        self.assertEqual(filters.get_stats(), {
            "totalSkus": 1014, "vehicleBrandCount": 66,
            "categories": {"Cabin air": 322, "Engine air": 543, "Oil": 149},
            "makers": {"MAHLE": 1750, "BOSCH": 1230, "MANN-FILTER": 189, "HENGST": 87, "SOFIMA": 60}
        })

    def test_identical_data(self):
        self.assertEqual(Path("data/skus-index.json").read_bytes(),
                         Path("python/oe_filter_crossref/data/skus-index.json").read_bytes())

    def test_catalogue_pages_and_english_fitments(self):
        path = Path("python/oe_filter_crossref/data/skus-index.json")
        items = json.loads(path.read_text(encoding="utf-8"))["items"]
        self.assertEqual(len(items), 1014)
        self.assertEqual(len(set(skus(items))), 1014)
        prefix = "https://www.dasherfilter.com/products/oe-reference-catalogue/sku/"
        pages = [item for item in items if item["spec_url"].startswith(prefix)]
        self.assertEqual(len(pages), 1011)
        self.assertEqual(len({item["spec_url"] for item in pages}), 1011)
        for item in pages:
            self.assertRegex(item["spec_url"], r"/sku/[^/]+/$")
            self.assertTrue(item["photo_url"])
        fitments = [app for item in items for app in item["applications_en"]]
        self.assertEqual(len(fitments), 1194)
        for fitment in fitments:
            self.assertNotRegex(fitment, r"[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\U00020000-\U000323af]")

    def test_normalization(self):
        self.assertEqual(filters.normalize_code(" 00-a.b / c "), "00ABC")
        self.assertEqual(filters.normalize_code(None), "")

    def test_sku(self):
        item = filters.get_by_sku("DC-2039C")
        self.assertEqual(item["primary_oe"], "87139-0N010")
        self.assertEqual(item["dimensions_mm"], "214 × 193 × 28")
        self.assertEqual(filters.get_by_sku("dc2039c"), item)
        item["oe_numbers"].pop()
        self.assertEqual(len(filters.get_by_sku("DC-2039C")["oe_numbers"]), 1)
        self.assertIsNone(filters.get_by_sku("DC-2039"))

    def test_oe(self):
        items = filters.find_by_oe("87139-0N010")
        self.assertEqual(skus(items), ["DC-2039C", "DC-2039M", "DC-2039N"])
        self.assertEqual(filters.find_by_oe("871390n010"), items)
        self.assertEqual(skus(filters.find_by_oe("95021102")), ["DA-1122"])
        self.assertEqual(filters.find_by_oe("87139"), [])

    def test_cross_ref(self):
        self.assertEqual(skus(filters.find_by_cross_ref("LX4714")), ["DA-1249"])
        self.assertEqual(filters.find_by_cross_ref("LX4714", "BOSCH"), [])
        items = filters.find_by_cross_ref("CUK 2141", "MANN")
        self.assertEqual(skus(items), ["DC-2008C"])
        self.assertEqual(filters.find_by_cross_ref("cuk2141", "mann-filter"), items)

    def test_brand(self):
        self.assertEqual(len(filters.list_by_brand("BYD")), 19)
        self.assertEqual(filters.list_by_brand("byd"), filters.list_by_brand("BYD"))
        for brand in ("Toyota", "Mercedes-Benz", "Land Rover", "Lynk & Co"):
            self.assertTrue(filters.list_by_brand(brand))
        self.assertEqual(filters.list_by_brand("Land"), [])

    def test_lookup(self):
        self.assertEqual(filters.lookup("LA120", mode="crossref")[0]["sku"], "DC-2046C")
        self.assertEqual(filters.lookup("1", mode="crossref")[0]["sku"], "DC-2002C")
        self.assertEqual(filters.lookup("LX4714")[0]["sku"], "DA-1249")
        self.assertEqual(filters.lookup("LX4714", mode="crossref")[0]["sku"], "DA-1249")
        self.assertEqual(filters.lookup("LX4714", mode="oe"), [])
        self.assertEqual(filters.lookup("871390n010", mode="oe"), filters.find_by_oe("87139-0N010"))
        self.assertEqual(filters.lookup("DC-2039", mode="sku", limit=1)[0]["sku"], "DC-2039C")
        self.assertTrue(filters.lookup("Camry", mode="vehicle"))
        self.assertEqual(len(filters.lookup("DC")), 20)

    def test_limits(self):
        self.assertEqual(filters.lookup(" -./ "), [])
        self.assertEqual(filters.lookup("BYD", limit=0), [])
        with self.assertRaises(ValueError):
            filters.lookup("BYD", limit=-1)
        with self.assertRaises(ValueError):
            filters.lookup("BYD", mode="unknown")

    def test_cli_stats(self):
        self.assertIn("Cross-references: 3316", cli("--stats"))
        self.assertEqual(json.loads(cli("--stats", "--json")), filters.get_stats())
        self.assertIn("--maker", cli("--help"))

    def test_cli_json(self):
        for args, expected in [
            (["LX4714"], filters.lookup("LX4714")),
            (["--sku", "DC-2039C"], [filters.get_by_sku("DC-2039C")]),
            (["--oe", "871390n010"], filters.find_by_oe("871390n010")),
            (["--brand", "BYD", "--limit", "2"], filters.list_by_brand("BYD")[:2]),
            (["--crossref", "CUK 2141", "--maker", "MANN"], filters.find_by_cross_ref("CUK 2141", "MANN"))
        ]:
            self.assertEqual(json.loads(cli(*args, "--json")), expected)

    def test_cli_human(self):
        self.assertIn("Matched Cross-Refs: MAHLE: LX4714\n", cli("LX4714"))
        output = cli("--crossref", "CUK 2141", "--maker", "MANN")
        self.assertIn("Matched Cross-Refs: MANN-FILTER: CUK 2141", output)
        self.assertIn("spec_url: https:", output)
        self.assertEqual(cli("--sku", "missing").strip(), "No matches.")

    def test_cli_errors(self):
        for args in ([], ["--limit", "-1", "BYD"], ["--maker", "MANN", "BYD"]):
            result = subprocess.run([sys.executable, "-m", "oe_filter_crossref", *args],
                                    capture_output=True)
            self.assertEqual(result.returncode, 2)
