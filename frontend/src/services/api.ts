export type DatasetSummary = Record<
  | "products"
  | "inventory_batches"
  | "perishable_inventory"
  | "discount_scenarios"
  | "calendar"
  | "sell_prices",
  number
>;

export type Product = {
  product_id: number;
  product_name: string;
  category: string;
  shelf_life_days: number;
  selling_price: number;
  unit_cost: number;
};

export type InventoryBatch = {
  batch_id: number;
  product_id: number;
  category: string;
  received_at: string;
  snapshot_date: string;
  expiry_date: string;
  initial_quantity: number;
  quantity_remaining: number;
  days_to_expiry: number;
  avg_daily_sales_7d: number;
  expected_demand_before_expiry: number;
  unit_price: number;
  unit_cost: number;
  discount_pct: number;
  expiry_risk_label: number;
  waste_units_actual_simulated: number;
};

export type InventoryRecord = {
  product_id: number;
  date: string;
  category: string;
  opening_stock: number;
  units_received: number;
  units_sold: number;
  unit_price: number;
  discount_pct: number;
  days_to_expiry: number;
  temperature_c: number;
  waste_units: number;
  stockout_flag: number;
};

export type DiscountScenario = {
  batch_id: number;
  product_id: number;
  days_to_expiry: number;
  quantity_remaining: number;
  discount_pct: number;
  estimated_units_sold_simulated: number;
  estimated_revenue_simulated: number;
  estimated_gross_margin_simulated: number;
};

export type CalendarEntry = {
  date: string;
  wm_yr_wk: number;
  weekday: string;
  wday: number;
  month: number;
  year: number;
  d: string;
  event_name_1: string | null;
  event_type_1: string | null;
  event_name_2: string | null;
  event_type_2: string | null;
  snap_CA: number;
  snap_TX: number;
  snap_WI: number;
};

export type SellPrice = {
  store_id: string;
  item_id: string;
  wm_yr_wk: number;
  sell_price: number;
};

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(`/api/v1${path}`);
  if (!response.ok) {
    throw new Error(`WasteWise API request failed (${response.status}).`);
  }
  return (await response.json()) as T;
}

function withLimit(limit: number, offset = 0): URLSearchParams {
  return new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
  });
}

export function getDatasetSummary(): Promise<DatasetSummary> {
  return getJson<DatasetSummary>("/summary");
}

export function getHealth(): Promise<{ status: string; database: string }> {
  return getJson<{ status: string; database: string }>("/health");
}

export function getProducts(limit = 100, offset = 0): Promise<Product[]> {
  const parameters = withLimit(limit, offset);
  return getJson<Product[]>(`/products?${parameters}`);
}

export function getInventoryBatches(
  limit = 100,
  offset = 0,
): Promise<InventoryBatch[]> {
  const parameters = withLimit(limit, offset);
  return getJson<InventoryBatch[]>(`/inventory/batches?${parameters}`);
}

export function getInventoryHistory(
  limit = 100,
  offset = 0,
): Promise<InventoryRecord[]> {
  const parameters = withLimit(limit, offset);
  return getJson<InventoryRecord[]>(`/inventory/history?${parameters}`);
}

export function getDiscountScenarios(
  limit = 100,
  offset = 0,
): Promise<DiscountScenario[]> {
  const parameters = withLimit(limit, offset);
  return getJson<DiscountScenario[]>(`/recommendations/discount-scenarios?${parameters}`);
}

export function getCalendar(
  limit = 100,
  offset = 0,
): Promise<CalendarEntry[]> {
  const parameters = withLimit(limit, offset);
  return getJson<CalendarEntry[]>(`/calendar?${parameters}`);
}

export function getSellPrices(limit = 100, offset = 0): Promise<SellPrice[]> {
  const parameters = withLimit(limit, offset);
  return getJson<SellPrice[]>(`/sell-prices?${parameters}`);
}