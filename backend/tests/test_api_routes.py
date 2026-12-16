import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.main import app


class DatasetApiRouteTests(unittest.TestCase):
    def test_all_dataset_routes_are_registered(self) -> None:
        paths = set(app.openapi()["paths"])

        self.assertTrue(
            {
                "/api/v1/products",
                "/api/v1/inventory/batches",
                "/api/v1/inventory/history",
                "/api/v1/recommendations/discount-scenarios",
                "/api/v1/calendar",
                "/api/v1/sell-prices",
            }.issubset(paths)
        )


if __name__ == "__main__":
    unittest.main()
