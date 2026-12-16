import logging

from fastapi import APIRouter, HTTPException, Query
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.db.session import engine

router = APIRouter()
logger = logging.getLogger(__name__)


def _query(sql: str, parameters: dict | None = None) -> list[dict]:
    try:
        with engine.connect() as connection:
            return [dict(row._mapping) for row in connection.execute(text(sql), parameters or ())]
    except SQLAlchemyError as error:
        logger.error("MySQL request failed: %s", error.orig)
        raise HTTPException(
            status_code=503,
            detail=(
                "Database unavailable. Check the MySQL credentials in backend/.env "
                "and ensure the configured database is initialized."
            ),
        ) from error


@router.get("/health")
def health() -> dict[str, str]:
    _query("SELECT 1 AS connected")
    return {"status": "ok", "database": "connected"}


@router.get("/summary")
def summary() -> dict[str, int]:
    tables = (
        "products",
        "inventory_batches",
        "perishable_inventory",
        "discount_scenarios",
        "calendar",
        "sell_prices",
    )
    counts = _query(
        "SELECT "
        + ", ".join(
            f"(SELECT COUNT(*) FROM `{table}`) AS `{table}`" for table in tables
        )
    )
    return {table: int(counts[0][table]) for table in tables}


@router.get("/products")
def products(limit: int = Query(default=100, ge=1, le=500), offset: int = Query(default=0, ge=0)) -> list[dict]:
    return _query(
        "SELECT product_id, product_name, category, shelf_life_days, selling_price, unit_cost "
        "FROM products ORDER BY product_id LIMIT :limit OFFSET :offset",
        {"limit": limit, "offset": offset},
    )


@router.get("/inventory/batches")
def inventory_batches(
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
) -> list[dict]:
    return _query(
        "SELECT batch_id, product_id, category, received_at, snapshot_date, expiry_date, "
        "initial_quantity, quantity_remaining, days_to_expiry, avg_daily_sales_7d, "
        "expected_demand_before_expiry, unit_price, unit_cost, discount_pct, "
        "expiry_risk_label, waste_units_actual_simulated "
        "FROM inventory_batches ORDER BY batch_id LIMIT :limit OFFSET :offset",
        {"limit": limit, "offset": offset},
    )


@router.get("/inventory/history")
def inventory_history(
    product_id: int | None = None,
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
) -> list[dict]:
    return _query(
        "SELECT product_id, date, category, opening_stock, units_received, units_sold, "
        "unit_price, discount_pct, days_to_expiry, temperature_c, waste_units, stockout_flag "
        "FROM perishable_inventory "
        "WHERE (:product_id IS NULL OR product_id = :product_id) "
        "ORDER BY date DESC, product_id LIMIT :limit OFFSET :offset",
        {"product_id": product_id, "limit": limit, "offset": offset},
    )


@router.get("/recommendations/discount-scenarios")
def discount_scenarios(
    batch_id: int | None = None,
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
) -> list[dict]:
    return _query(
        "SELECT batch_id, product_id, days_to_expiry, quantity_remaining, discount_pct, "
        "estimated_units_sold_simulated, estimated_revenue_simulated, "
        "estimated_gross_margin_simulated FROM discount_scenarios "
        "WHERE (:batch_id IS NULL OR batch_id = :batch_id) "
        "ORDER BY batch_id, discount_pct LIMIT :limit OFFSET :offset",
        {"batch_id": batch_id, "limit": limit, "offset": offset},
    )


@router.get("/calendar")
def calendar(
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
) -> list[dict]:
    return _query(
        "SELECT `date`, wm_yr_wk, weekday, wday, `month`, `year`, d, event_name_1, "
        "event_type_1, event_name_2, event_type_2, snap_CA, snap_TX, snap_WI "
        "FROM calendar ORDER BY `date` LIMIT :limit OFFSET :offset",
        {"limit": limit, "offset": offset},
    )


@router.get("/sell-prices")
def sell_prices(
    store_id: str | None = None,
    item_id: str | None = None,
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
) -> list[dict]:
    return _query(
        "SELECT store_id, item_id, wm_yr_wk, sell_price FROM sell_prices "
        "WHERE (:store_id IS NULL OR store_id = :store_id) "
        "AND (:item_id IS NULL OR item_id = :item_id) "
        "ORDER BY store_id, item_id, wm_yr_wk LIMIT :limit OFFSET :offset",
        {
            "store_id": store_id,
            "item_id": item_id,
            "limit": limit,
            "offset": offset,
        },
    )
