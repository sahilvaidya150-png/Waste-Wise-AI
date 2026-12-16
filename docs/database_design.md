# WasteWise MySQL data model

The application database defaults to `wastewise_ai`, configured through the
backend environment variables. The schema is in `database/schema.sql`; the
repeat-safe loader is `scripts/import_dataset.py`.

| Table | Primary key | Source CSV | Purpose |
|---|---|---|---|
| `products` | `product_id` | `products - products.csv` | Product catalog |
| `inventory_batches` | `batch_id` | `inventory_batches - inventory_batches.csv` | Batch quantities, expiry risk, and simulated waste |
| `perishable_inventory` | (`product_id`, `date`) | `perishable_inventory - perishable_inventory.csv` | Daily inventory and waste history |
| `discount_scenarios` | (`batch_id`, `product_id`, `days_to_expiry`, `discount_pct`) | `discount_scenarios_simulated - discount_scenarios_simulated.csv` | Simulated discount outcomes |
| `calendar` | `date` | `calendar.csv` | Calendar and event features |
| `sell_prices` | (`store_id`, `item_id`, `wm_yr_wk`) | `sell_prices.csv` | Weekly item prices |

The CSV columns are represented directly with integer, decimal, date, nullable
event, and string types. `sell_prices` has a composite primary key and a
secondary item/week index; its 6.8-million-row CSV is streamed in batches.

The loader never drops or truncates tables and does not update rows already
present under a primary key. It reports source rows, inserted rows, missing
cells, invalid rows, and rows already present or duplicated by key. Empty
optional calendar events become SQL NULL. It refuses to import a file whose
header differs from the expected source columns. Each batch is committed in
its own transaction so interrupted imports can safely be rerun without
duplicating primary-key records.

No foreign keys join the weekly `sell_prices` item codes to the sample
`products` IDs: those files use different identifier systems.