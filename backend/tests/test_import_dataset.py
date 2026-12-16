import unittest
from datetime import date
from decimal import Decimal

from scripts.import_dataset import DATASETS, convert_row


class DatasetConversionTests(unittest.TestCase):
    def test_calendar_empty_events_are_null(self) -> None:
        spec = DATASETS["calendar"]
        row = dict.fromkeys(spec.columns, "")
        row.update(
            {
                "date": "2011-01-29",
                "wm_yr_wk": "11101",
                "weekday": "Saturday",
                "wday": "1",
                "month": "1",
                "year": "2011",
                "d": "d_1",
                "snap_CA": "0",
                "snap_TX": "0",
                "snap_WI": "0",
            }
        )

        converted = convert_row(row, spec)

        self.assertEqual(converted[0], date(2011, 1, 29))
        self.assertEqual(converted[7:11], (None, None, None, None))

    def test_decimal_values_are_exact(self) -> None:
        spec = DATASETS["products"]
        row = {
            "product_id": "1001",
            "product_name": "Milk 500ml",
            "category": "Dairy",
            "shelf_life_days": "5",
            "selling_price": "32",
            "unit_cost": "24",
        }

        converted = convert_row(row, spec)

        self.assertEqual(converted[4:], (Decimal("32"), Decimal("24")))

    def test_invalid_integer_is_rejected(self) -> None:
        spec = DATASETS["products"]
        row = {
            "product_id": "not-an-id",
            "product_name": "Milk 500ml",
            "category": "Dairy",
            "shelf_life_days": "5",
            "selling_price": "32",
            "unit_cost": "24",
        }

        with self.assertRaises(ValueError):
            convert_row(row, spec)


if __name__ == "__main__":
    unittest.main()
