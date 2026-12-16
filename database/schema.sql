CREATE DATABASE IF NOT EXISTS wastewise_ai
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;

USE wastewise_ai;

CREATE TABLE IF NOT EXISTS products (
    product_id INT NOT NULL PRIMARY KEY,
    product_name VARCHAR(120) NOT NULL,
    category VARCHAR(60) NOT NULL,
    shelf_life_days SMALLINT UNSIGNED NOT NULL,
    selling_price DECIMAL(10, 2) NOT NULL,
    unit_cost DECIMAL(10, 2) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS inventory_batches (
    batch_id INT NOT NULL PRIMARY KEY,
    product_id INT NOT NULL,
    category VARCHAR(60) NOT NULL,
    received_at DATE NOT NULL,
    snapshot_date DATE NOT NULL,
    expiry_date DATE NOT NULL,
    initial_quantity INT UNSIGNED NOT NULL,
    quantity_remaining INT UNSIGNED NOT NULL,
    days_to_expiry SMALLINT NOT NULL,
    avg_daily_sales_7d DECIMAL(10, 2) NOT NULL,
    expected_demand_before_expiry INT NOT NULL,
    unit_price DECIMAL(10, 2) NOT NULL,
    unit_cost DECIMAL(10, 2) NOT NULL,
    discount_pct DECIMAL(5, 2) NOT NULL,
    expiry_risk_label TINYINT NOT NULL,
    waste_units_actual_simulated INT NOT NULL,
    KEY idx_inventory_product (product_id),
    KEY idx_inventory_expiry (expiry_date)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS perishable_inventory (
    product_id INT NOT NULL,
    `date` DATE NOT NULL,
    category VARCHAR(60) NOT NULL,
    opening_stock INT NOT NULL,
    units_received INT NOT NULL,
    units_sold INT NOT NULL,
    unit_price DECIMAL(10, 2) NOT NULL,
    discount_pct DECIMAL(5, 2) NOT NULL,
    days_to_expiry SMALLINT NOT NULL,
    temperature_c DECIMAL(5, 2) NOT NULL,
    waste_units INT NOT NULL,
    stockout_flag TINYINT NOT NULL,
    PRIMARY KEY (product_id, `date`),
    KEY idx_perishable_date (`date`)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS discount_scenarios (
    batch_id INT NOT NULL,
    product_id INT NOT NULL,
    days_to_expiry SMALLINT NOT NULL,
    quantity_remaining INT NOT NULL,
    discount_pct DECIMAL(5, 2) NOT NULL,
    estimated_units_sold_simulated INT NOT NULL,
    estimated_revenue_simulated DECIMAL(12, 2) NOT NULL,
    estimated_gross_margin_simulated DECIMAL(12, 2) NOT NULL,
    PRIMARY KEY (batch_id, product_id, days_to_expiry, discount_pct)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS calendar (
    `date` DATE NOT NULL PRIMARY KEY,
    wm_yr_wk INT NOT NULL,
    weekday VARCHAR(12) NOT NULL,
    wday TINYINT NOT NULL,
    `month` TINYINT NOT NULL,
    `year` SMALLINT NOT NULL,
    d VARCHAR(12) NOT NULL,
    event_name_1 VARCHAR(100) NULL,
    event_type_1 VARCHAR(40) NULL,
    event_name_2 VARCHAR(100) NULL,
    event_type_2 VARCHAR(40) NULL,
    snap_CA TINYINT NOT NULL,
    snap_TX TINYINT NOT NULL,
    snap_WI TINYINT NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS sell_prices (
    store_id VARCHAR(12) NOT NULL,
    item_id VARCHAR(32) NOT NULL,
    wm_yr_wk INT NOT NULL,
    sell_price DECIMAL(10, 2) NOT NULL,
    PRIMARY KEY (store_id, item_id, wm_yr_wk),
    KEY idx_sell_prices_item_week (item_id, wm_yr_wk)
) ENGINE=InnoDB;