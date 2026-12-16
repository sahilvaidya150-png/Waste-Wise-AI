import argparse
import csv
import sys
from dataclasses import dataclass
from datetime import date
from decimal import Decimal, InvalidOperation
from pathlib import Path

from sqlalchemy import text

PROJECT_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PROJECT_ROOT / "backend"))

from app.core.config import MYSQL_DATABASE  # noqa: E402
from app.db.session import create_database_engine  # noqa: E402

DATA_DIR = PROJECT_ROOT / "ml" / "data" / "raw"
SCHEMA_FILE = PROJECT_ROOT / "database" / "schema.sql"
BATCH_SIZE_DEFAULT = 1000


@dataclass(frozen=True)
class DatasetSpec:
    filename: str
    table: str
    columns: tuple[str, ...]
    primary_key: tuple[str, ...]
    integer_columns: frozenset[str]
    decimal_columns: frozenset[str]
    date_columns: frozenset[str]
    nullable_columns: frozenset[str] = frozenset()
    string_lengths: dict[str, int] | None = None


DATASETS = {
    "products": DatasetSpec(
        "products - products.csv", "products",
        ("product_id", "product_name", "category", "shelf_life_days", "selling_price", "unit_cost"),
        ("product_id",),
        frozenset({"product_id", "shelf_life_days"}),
        frozenset({"selling_price", "unit_cost"}),
        frozenset(),
        string_lengths={"product_name": 120, "category": 60},
    ),
    "inventory_batches": DatasetSpec(
        "inventory_batches - inventory_batches.csv", "inventory_batches",
        ("batch_id", "product_id", "category", "received_at", "snapshot_date", "expiry_date",
         "initial_quantity", "quantity_remaining", "days_to_expiry", "avg_daily_sales_7d",
         "expected_demand_before_expiry", "unit_price", "unit_cost", "discount_pct",
         "expiry_risk_label", "waste_units_actual_simulated"),
        ("batch_id",),
        frozenset({"batch_id", "product_id", "initial_quantity", "quantity_remaining",
                   "days_to_expiry", "expected_demand_before_expiry", "expiry_risk_label",
                   "waste_units_actual_simulated"}),
        frozenset({"avg_daily_sales_7d", "unit_price", "unit_cost", "discount_pct"}),
        frozenset({"received_at", "snapshot_date", "expiry_date"}),
        string_lengths={"category": 60},
    ),
    "perishable_inventory": DatasetSpec(
        "perishable_inventory - perishable_inventory.csv", "perishable_inventory",
        ("product_id", "date", "category", "opening_stock", "units_received", "units_sold",
         "unit_price", "discount_pct", "days_to_expiry", "temperature_c", "waste_units",
         "stockout_flag"),
        ("product_id", "date"),
        frozenset({"product_id", "opening_stock", "units_received", "units_sold",
                   "days_to_expiry", "waste_units", "stockout_flag"}),
        frozenset({"unit_price", "discount_pct", "temperature_c"}),
        frozenset({"date"}),
        string_lengths={"category": 60},
    ),
    "discount_scenarios": DatasetSpec(
        "discount_scenarios_simulated - discount_scenarios_simulated.csv", "discount_scenarios",
        ("batch_id", "product_id", "days_to_expiry", "quantity_remaining", "discount_pct",
         "estimated_units_sold_simulated", "estimated_revenue_simulated",
         "estimated_gross_margin_simulated"),
        ("batch_id", "product_id", "days_to_expiry", "discount_pct"),
        frozenset({"batch_id", "product_id", "days_to_expiry", "quantity_remaining",
                   "estimated_units_sold_simulated"}),
        frozenset({"discount_pct", "estimated_revenue_simulated",
                   "estimated_gross_margin_simulated"}),
        frozenset(),
    ),
    "calendar": DatasetSpec(
        "calendar.csv", "calendar",
        ("date", "wm_yr_wk", "weekday", "wday", "month", "year", "d", "event_name_1",
         "event_type_1", "event_name_2", "event_type_2", "snap_CA", "snap_TX", "snap_WI"),
        ("date",),
        frozenset({"wm_yr_wk", "wday", "month", "year", "snap_CA", "snap_TX", "snap_WI"}),
        frozenset(),
        frozenset({"date"}),
        frozenset({"event_name_1", "event_type_1", "event_name_2", "event_type_2"}),
        {"weekday": 12, "d": 12, "event_name_1": 100, "event_name_2": 100,
         "event_type_1": 40, "event_type_2": 40},
    ),
    "sell_prices": DatasetSpec(
        "sell_prices.csv", "sell_prices",
        ("store_id", "item_id", "wm_yr_wk", "sell_price"),
        ("store_id", "item_id", "wm_yr_wk"),
        frozenset({"wm_yr_wk"}),
        frozenset({"sell_price"}),
        frozenset(),
        string_lengths={"store_id": 12, "item_id": 32},
    ),
}


def convert_row(row: dict[str, str | None], spec: DatasetSpec) -> tuple[object, ...]:
    if row.get(None):
        raise ValueError("row contains more fields than the CSV header")

    converted: list[object] = []
    for column in spec.columns:
        value = row.get(column)
        if value is None or value.strip() == "":
            if column not in spec.nullable_columns:
                raise ValueError(f"required field {column} is empty")
            converted.append(None)
            continue

        value = value.strip()
        if column in spec.integer_columns:
            converted.append(int(value))
        elif column in spec.decimal_columns:
            number = Decimal(value)
            if not number.is_finite():
                raise ValueError(f"{column} is not a finite number")
            converted.append(number)
        elif column in spec.date_columns:
            converted.append(date.fromisoformat(value))
        else:
            length = (spec.string_lengths or {}).get(column)
            if length is not None and len(value) > length:
                raise ValueError(f"{column} exceeds the {length}-character limit")
            converted.append(value)
    return tuple(converted)


def initialize_schema() -> None:
    if not MYSQL_DATABASE.replace("_", "").isalnum():
        raise ValueError("MYSQL_DATABASE must contain only letters, digits, and underscores.")

    server_engine = create_database_engine(include_database=False)
    try:
        with server_engine.begin() as connection:
            connection.execute(
                text(
                    f"CREATE DATABASE IF NOT EXISTS `{MYSQL_DATABASE}` "
                    "CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci"
                )
            )
    finally:
        server_engine.dispose()

    statements = SCHEMA_FILE.read_text(encoding="utf-8").split(";")
    database_engine = create_database_engine()
    try:
        with database_engine.begin() as connection:
            for statement in statements:
                sql = statement.strip()
                if not sql or sql.upper().startswith(("CREATE DATABASE", "USE ")):
                    continue
                connection.execute(text(sql))
    finally:
        database_engine.dispose()


def import_dataset(name: str, batch_size: int = BATCH_SIZE_DEFAULT) -> dict[str, int]:
    if batch_size < 1:
        raise ValueError("batch_size must be greater than zero")
    spec = DATASETS[name]
    source = DATA_DIR / spec.filename
    if not source.is_file():
        raise FileNotFoundError(f"Dataset file not found: {source}")

    placeholders = ", ".join(f":{column}" for column in spec.columns)
    columns_sql = ", ".join(f"`{column}`" for column in spec.columns)
    preserve_key = ", ".join(
        f"`{column}` = `{column}`" for column in spec.primary_key
    )
    insert_sql = text(
        f"INSERT INTO `{spec.table}` ({columns_sql}) VALUES ({placeholders}) "
        f"ON DUPLICATE KEY UPDATE {preserve_key}"
    )
    stats = {"source_rows": 0, "inserted_rows": 0, "missing_cells": 0,
             "invalid_rows": 0, "ignored_existing_or_duplicate_rows": 0}
    batch: list[dict[str, object]] = []
    database_engine = create_database_engine()
    try:
        with source.open("r", encoding="utf-8-sig", newline="") as file:
            reader = csv.DictReader(file)
            if tuple(reader.fieldnames or ()) != spec.columns:
                raise ValueError(
                    f"Unexpected CSV columns in {source.name}: {reader.fieldnames!r}"
                )

            with database_engine.connect() as connection:
                for row in reader:
                    stats["source_rows"] += 1
                    stats["missing_cells"] += sum(
                        value is None or value.strip() == "" for value in row.values()
                    )
                    try:
                        values = convert_row(row, spec)
                    except (ValueError, InvalidOperation) as error:
                        stats["invalid_rows"] += 1
                        print(
                            f"Skipping invalid {spec.table} row "
                            f"{reader.line_num}: {error}",
                            file=sys.stderr,
                        )
                        continue

                    batch.append(dict(zip(spec.columns, values)))
                    if len(batch) >= batch_size:
                        stats["inserted_rows"] += _insert_batch(
                            connection, insert_sql, batch
                        )
                        batch.clear()

                if batch:
                    stats["inserted_rows"] += _insert_batch(connection, insert_sql, batch)
    finally:
        database_engine.dispose()

    stats["ignored_existing_or_duplicate_rows"] = (
        stats["source_rows"] - stats["invalid_rows"] - stats["inserted_rows"]
    )
    return stats


def _insert_batch(connection, statement, batch: list[dict[str, object]]) -> int:
    with connection.begin():
        result = connection.execute(statement, batch)
    return max(result.rowcount, 0)


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Initialize the WasteWise MySQL schema and import the checked-in CSV datasets."
    )
    parser.add_argument(
        "--dataset", choices=DATASETS, help="Import only this dataset (default: all datasets)."
    )
    parser.add_argument(
        "--batch-size", type=int, default=BATCH_SIZE_DEFAULT,
        help=f"Rows per database transaction (default: {BATCH_SIZE_DEFAULT}).",
    )
    parser.add_argument(
        "--init-only", action="store_true", help="Create the database and tables without importing data."
    )
    args = parser.parse_args()

    initialize_schema()
    print(f"MySQL schema is ready in database {MYSQL_DATABASE!r}.")
    if args.init_only:
        return

    names = [args.dataset] if args.dataset else list(DATASETS)
    for name in names:
        stats = import_dataset(name, args.batch_size)
        print(f"{name}: {stats}")


if __name__ == "__main__":
    main()