import { useEffect, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  Cell,
  CartesianGrid,
  Line,
  LineChart,
  Legend,
  Label,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  CalendarDays,
  ChartNoAxesCombined,
  LoaderCircle,
  Package,
  Recycle,
  Sprout,
} from "lucide-react";
import { getDatasetPage, type DatasetPage } from "../services/datasets";
import { listTransactions, type InventoryTransaction } from "../services/inventory";

type DatasetRow = Record<string, unknown>;

type ProductRecord = {
  product_id: number;
  product_name: string;
  category: string;
};

type InventoryRecord = {
  batch_id: number | null;
  product_id: number;
  category: string;
  snapshot_date: string;
  units_sold: number | null;
  initial_quantity: number | null;
  quantity_remaining: number | null;
  avg_daily_sales_7d: number | null;
  days_to_expiry: number | null;
  expiry_risk_label: number | null;
  waste_units_actual_simulated: number | null;
};

type AnalyticsData = {
  products: ProductRecord[];
  inventory: InventoryRecord[];
  inventoryColumns: string[];
  wasteLedger: InventoryTransaction[];
  wasteLedgerError: string | null;
};

type Props = { onNavigate: (page: string) => void };

const pageSize = 100;
const reasonColors = ["#5b9669", "#8db887", "#b8cba0", "#9cad80", "#c5bd91", "#78977b"];
const expiryBuckets = [
  { key: "expired", label: "Expired", matches: (days: number) => days < 0 },
  { key: "urgent", label: "0–3 days", matches: (days: number) => days >= 0 && days <= 3 },
  { key: "soon", label: "4–7 days", matches: (days: number) => days >= 4 && days <= 7 },
  { key: "later", label: "8+ days", matches: (days: number) => days > 7 },
];

function numberValue(value: unknown): number | null {
  if (typeof value !== "number" && typeof value !== "string") return null;
  if (typeof value === "string" && !value.trim()) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function stringValue(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function parseProducts(rows: DatasetRow[]): ProductRecord[] {
  return rows.flatMap((row) => {
    const productId = numberValue(row.product_id);
    if (productId === null) return [];
    return [{
      product_id: productId,
      product_name: stringValue(row.product_name) || `Product ${productId}`,
      category: stringValue(row.category) || "Uncategorized",
    }];
  });
}

function parseInventory(rows: DatasetRow[]): InventoryRecord[] {
  return rows.flatMap((row) => {
    const productId = numberValue(row.product_id);
    const snapshotDate = stringValue(row.snapshot_date);
    if (productId === null || !/^\d{4}-\d{2}-\d{2}$/.test(snapshotDate)) return [];
    return [{
      batch_id: numberValue(row.batch_id),
      product_id: productId,
      category: stringValue(row.category) || "Uncategorized",
      snapshot_date: snapshotDate,
      units_sold: numberValue(row.units_sold),
      initial_quantity: numberValue(row.initial_quantity),
      quantity_remaining: numberValue(row.quantity_remaining),
      avg_daily_sales_7d: numberValue(row.avg_daily_sales_7d),
      days_to_expiry: numberValue(row.days_to_expiry),
      expiry_risk_label: numberValue(row.expiry_risk_label),
      waste_units_actual_simulated: numberValue(row.waste_units_actual_simulated),
    }];
  });
}

async function loadDataset(
  dataset: "products" | "inventory",
  signal: AbortSignal,
): Promise<{ columns: string[]; items: DatasetRow[] }> {
  const firstPage: DatasetPage = await getDatasetPage(dataset, 1, pageSize, "", signal);
  const items = [...firstPage.items];
  const totalPages = Math.ceil(firstPage.total / firstPage.page_size);
  for (let startPage = 2; startPage <= totalPages; startPage += 5) {
    const pages = Array.from(
      { length: Math.min(5, totalPages - startPage + 1) },
      (_, index) => startPage + index,
    );
    const results = await Promise.all(pages.map((page) =>
      getDatasetPage(dataset, page, firstPage.page_size, "", signal),
    ));
    for (const result of results) {
      if (result.items.length === 0) {
        throw new Error(`The ${dataset} dataset ended before all reported rows could be loaded.`);
      }
      items.push(...result.items);
    }
  }
  return { columns: firstPage.columns, items };
}

async function loadWasteLedger(signal: AbortSignal): Promise<InventoryTransaction[]> {
  const firstPage = await listTransactions({ transaction_type: "waste" }, 100, 0, signal);
  const items = [...firstPage.items];
  for (let offset = firstPage.limit; offset < firstPage.total; offset += firstPage.limit) {
    const page = await listTransactions({ transaction_type: "waste" }, 100, offset, signal);
    if (!page.items.length) {
      throw new Error("Waste ledger results ended before all reported transactions could be loaded.");
    }
    items.push(...page.items);
  }
  return items;
}

function pearson(left: number[], right: number[]): number | null {
  if (left.length < 2 || left.length !== right.length) return null;
  const leftMean = left.reduce((sum, value) => sum + value, 0) / left.length;
  const rightMean = right.reduce((sum, value) => sum + value, 0) / right.length;
  const numerator = left.reduce(
    (sum, value, index) => sum + (value - leftMean) * (right[index] - rightMean),
    0,
  );
  const leftSquares = left.reduce((sum, value) => sum + (value - leftMean) ** 2, 0);
  const rightSquares = right.reduce((sum, value) => sum + (value - rightMean) ** 2, 0);
  const denominator = Math.sqrt(leftSquares * rightSquares);
  return denominator === 0 ? null : numerator / denominator;
}

function displayDate(value: string): string {
  return new Date(`${value}T00:00:00`).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "2-digit",
  });
}

export default function EDAAnalytics({ onNavigate }: Props) {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [category, setCategory] = useState("all");
  const [wasteReason, setWasteReason] = useState("all");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setWasteReason("all");
    void Promise.allSettled([
      loadDataset("products", controller.signal),
      loadDataset("inventory", controller.signal),
      loadWasteLedger(controller.signal),
    ]).then(([productsResult, inventoryResult, wasteResult]) => {
      if (productsResult.status === "rejected") throw productsResult.reason;
      if (inventoryResult.status === "rejected") throw inventoryResult.reason;
      const products = productsResult.value;
      const inventory = inventoryResult.value;
      setData({
        products: parseProducts(products.items),
        inventory: parseInventory(inventory.items),
        inventoryColumns: inventory.columns,
        wasteLedger: wasteResult.status === "fulfilled" ? wasteResult.value : [],
        wasteLedgerError: wasteResult.status === "rejected"
          ? wasteResult.reason instanceof Error ? wasteResult.reason.message : "The waste ledger could not be loaded."
          : null,
      });
    }).catch((requestError: unknown) => {
      if (requestError instanceof Error && requestError.name === "AbortError") return;
      setData(null);
      setError(requestError instanceof Error ? requestError.message : "The analytics datasets could not be loaded.");
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [retry]);

  const categories = useMemo(
    () => [...new Set((data?.inventory ?? []).map((row) => row.category))].sort(),
    [data],
  );
  const filtered = useMemo(() => (data?.inventory ?? []).filter((row) =>
    (!dateFrom || row.snapshot_date >= dateFrom) &&
    (!dateTo || row.snapshot_date <= dateTo) &&
    (category === "all" || row.category === category),
  ), [category, data, dateFrom, dateTo]);
  const productNames = useMemo(
    () => new Map((data?.products ?? []).map((product) => [product.product_id, product.product_name])),
    [data],
  );
  const productCategories = useMemo(
    () => new Map((data?.products ?? []).map((product) => [product.product_id, product.category])),
    [data],
  );
  const wasteReasons = useMemo(
    () => [...new Set((data?.wasteLedger ?? []).map((item) => item.reason?.trim() || "Not specified"))].sort(),
    [data],
  );
  const filteredWasteLedger = useMemo(() => (data?.wasteLedger ?? []).filter((item) => {
    const date = item.transaction_at.slice(0, 10);
    const itemCategory = productCategories.get(item.product_id) ?? "Uncategorized";
    const reason = item.reason?.trim() || "Not specified";
    return (!dateFrom || date >= dateFrom) &&
      (!dateTo || date <= dateTo) &&
      (category === "all" || itemCategory === category) &&
      (wasteReason === "all" || reason === wasteReason);
  }), [category, data, dateFrom, dateTo, productCategories, wasteReason]);
  const wasteByReason = useMemo(() => {
    const totals = new Map<string, number>();
    filteredWasteLedger.forEach((item) => {
      const quantity = Math.abs(Number(item.quantity_delta));
      if (!Number.isFinite(quantity)) return;
      const reason = item.reason?.trim() || "Not specified";
      totals.set(reason, (totals.get(reason) ?? 0) + quantity);
    });
    return [...totals].map(([name, quantity]) => ({ name, quantity }));
  }, [filteredWasteLedger]);
  const hasWasteData = data?.inventoryColumns.includes("waste_units_actual_simulated") ?? false;
  const hasStockData = data?.inventoryColumns.includes("quantity_remaining") ?? false;
  const hasSalesData = data?.inventoryColumns.includes("avg_daily_sales_7d") ?? false;
  const hasExpiryData = data?.inventoryColumns.includes("days_to_expiry") ?? false;
  const hasExpiryRiskLabel = data?.inventoryColumns.includes("expiry_risk_label") ?? false;
  const hasObservedSales = data?.inventoryColumns.includes("units_sold") ?? false;

  const wasteByCategory = useMemo(() => {
    const totals = new Map<string, number>();
    filtered.forEach((row) => {
      if (row.waste_units_actual_simulated !== null) {
        totals.set(row.category, (totals.get(row.category) ?? 0) + row.waste_units_actual_simulated);
      }
    });
    return [...totals].map(([name, waste]) => ({ name, waste })).sort((a, b) => b.waste - a.waste);
  }, [filtered]);

  const wasteTrend = useMemo(() => {
    const totals = new Map<string, number>();
    filtered.forEach((row) => {
      if (row.waste_units_actual_simulated !== null) {
        totals.set(row.snapshot_date, (totals.get(row.snapshot_date) ?? 0) + row.waste_units_actual_simulated);
      }
    });
    return [...totals].sort(([left], [right]) => left.localeCompare(right))
      .map(([date, waste]) => ({ date: displayDate(date), waste }));
  }, [filtered]);

  const topProducts = useMemo(() => {
    const totals = new Map<number, number>();
    filtered.forEach((row) => {
      if (row.waste_units_actual_simulated !== null) {
        totals.set(row.product_id, (totals.get(row.product_id) ?? 0) + row.waste_units_actual_simulated);
      }
    });
    return [...totals].map(([productId, waste]) => ({
      name: productNames.get(productId) ?? `Product ${productId}`,
      waste,
    })).sort((left, right) => right.waste - left.waste).slice(0, 8);
  }, [filtered, productNames]);

  const stockTrend = useMemo(() => {
    const totals = new Map<string, { stock: number; sales: number }>();
    filtered.forEach((row) => {
      const current = totals.get(row.snapshot_date) ?? { stock: 0, sales: 0 };
      if (row.quantity_remaining !== null) current.stock += row.quantity_remaining;
      if (row.avg_daily_sales_7d !== null) current.sales += row.avg_daily_sales_7d;
      totals.set(row.snapshot_date, current);
    });
    return [...totals].sort(([left], [right]) => left.localeCompare(right))
      .map(([date, values]) => ({ date: displayDate(date), ...values }));
  }, [filtered]);

  const stockByProduct = useMemo(() => {
    const latestByProduct = new Map<number, { date: string; stock: number }>();
    filtered.forEach((row) => {
      if (row.quantity_remaining === null) return;
      const current = latestByProduct.get(row.product_id);
      if (!current || row.snapshot_date > current.date) {
        latestByProduct.set(row.product_id, { date: row.snapshot_date, stock: row.quantity_remaining });
      } else if (row.snapshot_date === current.date) {
        current.stock += row.quantity_remaining;
      }
    });
    return [...latestByProduct].map(([productId, { stock }]) => ({
      name: productNames.get(productId) ?? `Product ${productId}`,
      stock,
    })).sort((left, right) => right.stock - left.stock).slice(0, 8);
  }, [filtered, productNames]);

  const expiryRiskByCategory = useMemo(() => {
    const totals = new Map<string, { highRisk: number; other: number }>();
    filtered.forEach((row) => {
      if (row.expiry_risk_label !== 0 && row.expiry_risk_label !== 1) return;
      const current = totals.get(row.category) ?? { highRisk: 0, other: 0 };
      if (row.expiry_risk_label === 1) current.highRisk += 1;
      else current.other += 1;
      totals.set(row.category, current);
    });
    return [...totals].map(([name, values]) => ({ name, ...values }));
  }, [filtered]);

  const salesAndWaste = useMemo(() => {
    const totals = new Map<string, { sales: number; waste: number }>();
    filtered.forEach((row) => {
      const current = totals.get(row.snapshot_date) ?? { sales: 0, waste: 0 };
      const sales = hasObservedSales ? row.units_sold : row.avg_daily_sales_7d;
      if (sales !== null) current.sales += sales;
      if (row.waste_units_actual_simulated !== null) current.waste += row.waste_units_actual_simulated;
      totals.set(row.snapshot_date, current);
    });
    return [...totals].sort(([left], [right]) => left.localeCompare(right))
      .map(([date, values]) => ({ date: displayDate(date), ...values }));
  }, [filtered, hasObservedSales]);

  const expiryRows = useMemo(() => filtered
    .filter((row) => row.days_to_expiry !== null && row.days_to_expiry >= 0 && row.days_to_expiry <= 7)
    .sort((left, right) => (left.days_to_expiry ?? 0) - (right.days_to_expiry ?? 0))
    .slice(0, 10), [filtered]);

  const heatmapRows = useMemo(() => {
    const products = new Map<number, Map<string, number>>();
    filtered.forEach((row) => {
      const daysToExpiry = row.days_to_expiry;
      const waste = row.waste_units_actual_simulated;
      if (daysToExpiry === null || waste === null) return;
      const bucket = expiryBuckets.find((item) => item.matches(daysToExpiry))?.key;
      if (!bucket) return;
      const byBucket = products.get(row.product_id) ?? new Map<string, number>();
      byBucket.set(bucket, (byBucket.get(bucket) ?? 0) + waste);
      products.set(row.product_id, byBucket);
    });
    return [...products].map(([productId, values]) => ({
      productId,
      name: productNames.get(productId) ?? `Product ${productId}`,
      values,
      total: [...values.values()].reduce((sum, value) => sum + value, 0),
    })).sort((left, right) => right.total - left.total).slice(0, 8);
  }, [filtered, productNames]);

  const correlations = useMemo(() => {
    const measures = [
      { key: "days_to_expiry" as const, label: "Days to expiry" },
      { key: "quantity_remaining" as const, label: "Stock remaining" },
      { key: "avg_daily_sales_7d" as const, label: "Avg. daily sales" },
      { key: "waste_units_actual_simulated" as const, label: "Simulated waste" },
    ].filter(({ key }) => data?.inventoryColumns.includes(key));
    return measures.map((left) => ({
      ...left,
      cells: measures.map((right) => {
        const pairs = filtered.flatMap((row) => {
          const leftValue = row[left.key];
          const rightValue = row[right.key];
          return leftValue === null || rightValue === null
            ? []
            : [{ left: leftValue, right: rightValue }];
        });
        return {
          label: right.label,
          value: pearson(pairs.map((item) => item.left), pairs.map((item) => item.right)),
        };
      }),
    }));
  }, [data, filtered]);

  const dateRange = useMemo(() => {
    const dates = (data?.inventory ?? []).map((row) => row.snapshot_date).sort();
    return { min: dates[0] ?? "", max: dates[dates.length - 1] ?? "" };
  }, [data]);
  const highRiskProducts = hasExpiryRiskLabel
    ? new Set(filtered.filter((row) => row.expiry_risk_label === 1).map((row) => row.product_id)).size
    : null;
  const wasteLedgerTotal = filteredWasteLedger.reduce((sum, item) => {
    const quantity = Math.abs(Number(item.quantity_delta));
    return Number.isFinite(quantity) ? sum + quantity : sum;
  }, 0);

  return (
    <section className="eda-page" aria-labelledby="eda-title">
      <header className="eda-heading">
        <div>
          <p className="eyebrow">EXPLORE · UNDERSTAND · IMPROVE</p>
          <h1 id="eda-title">EDA &amp; Analytics</h1>
          <p>Explore inventory patterns and the project’s food-waste training dataset.</p>
        </div>
        <span className="eda-heading-icon"><ChartNoAxesCombined size={25} /></span>
      </header>

      <section className="eda-story-banner" aria-label="Analytics data scope">
        <span className="eda-story-icon"><Sprout size={24} /></span>
        <div>
          <strong>Smart inventory, sustainable future.</strong>
          <p>Snapshot charts use project CSV data, including simulated waste labels. The reason chart uses live waste-typed ledger entries and may include legacy ledger-only rows.</p>
        </div>
        <span className="eda-data-badge">SIMULATED DATASET</span>
      </section>

      <section className="eda-filter-panel" aria-label="Analytics filters">
        <div className="eda-filter-title"><CalendarDays size={17} /><strong>Filter your view</strong></div>
        <label className="field">
          <span>Snapshot date from</span>
          <input type="date" min={dateRange.min || undefined} max={dateTo || dateRange.max || undefined} value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} />
        </label>
        <label className="field">
          <span>Snapshot date to</span>
          <input type="date" min={dateFrom || dateRange.min || undefined} max={dateRange.max || undefined} value={dateTo} onChange={(event) => setDateTo(event.target.value)} />
        </label>
        <label className="field">
          <span>Product category</span>
          <select value={category} onChange={(event) => setCategory(event.target.value)}>
            <option value="all">All categories</option>
            {categories.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
        <label className="field">
          <span>Waste reason</span>
          <select
            aria-label="Waste reason filter"
            value={wasteReason}
            onChange={(event) => setWasteReason(event.target.value)}
            disabled={Boolean(data?.wasteLedgerError) || !wasteReasons.length}
          >
            <option value="all">
              {data?.wasteLedgerError ? "Ledger unavailable" : wasteReasons.length ? "All recorded reasons" : "No recorded reasons"}
            </option>
            {wasteReasons.map((reason) => <option key={reason} value={reason}>{reason}</option>)}
          </select>
        </label>
      </section>

      {error && <div className="inline-alert" role="alert"><AlertCircle size={18} /><div><strong>Analytics data could not be loaded.</strong><p>{error}</p><button className="text-button" onClick={() => setRetry((value) => value + 1)}>Retry</button></div></div>}
      {loading ? <p className="data-state" role="status"><LoaderCircle size={18} className="spin" /> Loading project datasets…</p> : data && <>
        <div className="eda-kpis">
          <article className="eda-kpi">
            <span className="eda-kpi-icon"><Recycle size={18} /></span>
            <span>Waste units (ledger)</span>
            <strong>{data.wasteLedgerError ? "—" : wasteLedgerTotal.toLocaleString(undefined, { maximumFractionDigits: 2 })}</strong>
            <small>{data.wasteLedgerError ? "Ledger unavailable" : "Recorded quantity · may include legacy entries"}</small>
          </article>
          <article className="eda-kpi">
            <span className="eda-kpi-icon eda-kpi-sage"><ChartNoAxesCombined size={18} /></span>
            <span>Waste rate</span>
            <strong>—</strong>
            <small>No comparable sales denominator</small>
          </article>
          <article className="eda-kpi">
            <span className="eda-kpi-icon eda-kpi-cream"><Package size={18} /></span>
            <span>Saved cost</span>
            <strong>—</strong>
            <small>No measured savings data</small>
          </article>
          <article className="eda-kpi">
            <span className="eda-kpi-icon eda-kpi-sage"><CalendarDays size={18} /></span>
            <span>High-risk products</span>
            <strong>{highRiskProducts === null ? "—" : highRiskProducts.toLocaleString()}</strong>
            <small>{hasExpiryRiskLabel ? "Unique products · supplied simulated labels" : "Risk label unavailable"}</small>
          </article>
        </div>

        <div className="eda-chart-grid">
          <AnalyticsPanel title="Simulated waste by category" subtitle="Aggregated waste labels in the selected inventory snapshots" icon={<BarChart3 size={17} />}>
            {hasWasteData ? wasteByCategory.length ? <div className="eda-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={wasteByCategory} margin={{ top: 8, right: 12, bottom: 18, left: 12 }}><CartesianGrid stroke="#edf2ec" vertical={false} /><XAxis dataKey="name" tick={{ fill: "#718074", fontSize: 11 }}><Label value="Product category" position="insideBottom" offset={-12} /></XAxis><YAxis allowDecimals={false} tick={{ fill: "#88948a", fontSize: 10 }}><Label value="Waste units" angle={-90} position="insideLeft" style={{ textAnchor: "middle" }} /></YAxis><Tooltip /><Bar dataKey="waste" name="Simulated waste units" fill="#75a982" radius={[5, 5, 0, 0]} /></BarChart></ResponsiveContainer></div> : <EmptyState>No waste values match the selected filters.</EmptyState> : <EmptyState>The inventory dataset does not include a waste field.</EmptyState>}
          </AnalyticsPanel>

          <AnalyticsPanel title="Waste trend over time" subtitle="Simulated waste labels grouped by snapshot date" icon={<Recycle size={17} />}>
            {hasWasteData ? wasteTrend.length ? <div className="eda-chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={wasteTrend} margin={{ top: 8, right: 12, bottom: 18, left: 12 }}><CartesianGrid stroke="#edf2ec" vertical={false} /><XAxis dataKey="date" minTickGap={24} tick={{ fill: "#718074", fontSize: 10 }}><Label value="Snapshot date" position="insideBottom" offset={-12} /></XAxis><YAxis allowDecimals={false} tick={{ fill: "#88948a", fontSize: 10 }}><Label value="Waste units" angle={-90} position="insideLeft" style={{ textAnchor: "middle" }} /></YAxis><Tooltip /><Line type="monotone" dataKey="waste" name="Simulated waste units" stroke="#4c956c" strokeWidth={2.5} dot={false} activeDot={{ r: 4 }} /></LineChart></ResponsiveContainer></div> : <EmptyState>No waste values match the selected filters.</EmptyState> : <EmptyState>The inventory dataset does not include a waste field.</EmptyState>}
          </AnalyticsPanel>

          <AnalyticsPanel title="Waste ledger quantity by reason" subtitle="Waste-typed inventory ledger entries grouped by recorded reason" icon={<Recycle size={17} />}>
            {data.wasteLedgerError ? <EmptyState>Waste ledger data could not be loaded: {data.wasteLedgerError}</EmptyState> :
              wasteByReason.length ? <div className="eda-reason-chart"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={wasteByReason} dataKey="quantity" nameKey="name" innerRadius={54} outerRadius={82} paddingAngle={3}>{wasteByReason.map((item, index) => <Cell key={item.name} fill={reasonColors[index % reasonColors.length]} />)}</Pie><Tooltip /><Legend /></PieChart></ResponsiveContainer></div> :
                <EmptyState>No waste-typed ledger entries match the selected date, category, and reason filters.</EmptyState>}
            <p className="data-note">This chart groups inventory ledger waste transactions by their reason and quantity. Legacy ledger-only entries may be included; use Waste Reports for confirmed waste-record totals.</p>
          </AnalyticsPanel>

          <AnalyticsPanel title="Most wasted products" subtitle="Top products by simulated waste units" icon={<Package size={17} />}>
            {hasWasteData ? topProducts.length ? <div className="eda-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={topProducts} layout="vertical" margin={{ top: 4, right: 14, bottom: 18, left: 12 }}><CartesianGrid stroke="#edf2ec" horizontal={false} /><XAxis type="number" allowDecimals={false} tick={{ fill: "#88948a", fontSize: 10 }}><Label value="Waste units" position="insideBottom" offset={-12} /></XAxis><YAxis type="category" dataKey="name" width={104} tick={{ fill: "#718074", fontSize: 10 }} /><Tooltip /><Bar dataKey="waste" name="Simulated waste units" fill="#91b894" radius={[0, 5, 5, 0]} /></BarChart></ResponsiveContainer></div> : <EmptyState>No waste values match the selected filters.</EmptyState> : <EmptyState>The inventory dataset does not include a waste field.</EmptyState>}
          </AnalyticsPanel>

          <AnalyticsPanel title="Inventory and sales trends" subtitle="Remaining stock and recorded 7-day average sales by snapshot date" icon={<ChartNoAxesCombined size={17} />}>
            {hasStockData && hasSalesData ? stockTrend.length ? <div className="eda-chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={stockTrend} margin={{ top: 8, right: 12, bottom: 18, left: 12 }}><defs><linearGradient id="stock-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#77a982" stopOpacity={0.28} /><stop offset="95%" stopColor="#77a982" stopOpacity={0.02} /></linearGradient><linearGradient id="sales-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#c5d6a5" stopOpacity={0.3} /><stop offset="95%" stopColor="#c5d6a5" stopOpacity={0.02} /></linearGradient></defs><CartesianGrid stroke="#edf2ec" vertical={false} /><XAxis dataKey="date" minTickGap={24} tick={{ fill: "#718074", fontSize: 10 }}><Label value="Snapshot date" position="insideBottom" offset={-12} /></XAxis><YAxis allowDecimals={false} tick={{ fill: "#88948a", fontSize: 10 }}><Label value="Units" angle={-90} position="insideLeft" style={{ textAnchor: "middle" }} /></YAxis><Tooltip /><Legend /><Area type="monotone" dataKey="stock" name="Remaining stock (units)" stroke="#4c956c" fill="url(#stock-fill)" strokeWidth={2} /><Area type="monotone" dataKey="sales" name="Average daily sales (units)" stroke="#b09b5f" fill="url(#sales-fill)" strokeWidth={2} /></AreaChart></ResponsiveContainer></div> : <EmptyState>No inventory records match the selected filters.</EmptyState> : <EmptyState>The dataset is missing stock or average-sales fields.</EmptyState>}
          </AnalyticsPanel>

          <AnalyticsPanel title="Inventory stock levels by product" subtitle="Stock from each product’s latest snapshot within the selected filters" icon={<Package size={17} />}>
            {hasStockData ? stockByProduct.length ? <div className="eda-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={stockByProduct} layout="vertical" margin={{ top: 4, right: 14, bottom: 18, left: 12 }}><CartesianGrid stroke="#edf2ec" horizontal={false} /><XAxis type="number" allowDecimals={false} tick={{ fill: "#88948a", fontSize: 10 }}><Label value="Remaining stock (units)" position="insideBottom" offset={-12} /></XAxis><YAxis type="category" dataKey="name" width={104} tick={{ fill: "#718074", fontSize: 10 }} /><Tooltip /><Bar dataKey="stock" name="Remaining stock (units)" fill="#75a982" radius={[0, 5, 5, 0]} /></BarChart></ResponsiveContainer></div> : <EmptyState>No stock values match the selected filters.</EmptyState> : <EmptyState>The inventory dataset does not include a stock field.</EmptyState>}
          </AnalyticsPanel>

          <AnalyticsPanel title="Expiry-risk labels by category" subtitle="Dataset snapshot rows marked high risk by the supplied simulated label" icon={<CalendarDays size={17} />}>
            {hasExpiryRiskLabel ? expiryRiskByCategory.length ? <div className="eda-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={expiryRiskByCategory} margin={{ top: 8, right: 12, bottom: 18, left: 12 }}><CartesianGrid stroke="#edf2ec" vertical={false} /><XAxis dataKey="name" tick={{ fill: "#718074", fontSize: 11 }}><Label value="Product category" position="insideBottom" offset={-12} /></XAxis><YAxis allowDecimals={false} tick={{ fill: "#88948a", fontSize: 10 }}><Label value="Snapshot rows" angle={-90} position="insideLeft" style={{ textAnchor: "middle" }} /></YAxis><Tooltip /><Legend /><Bar dataKey="highRisk" name="High-risk label" stackId="risk" fill="#d99873" radius={[4, 4, 0, 0]} /><Bar dataKey="other" name="Other risk labels" stackId="risk" fill="#a9c8a4" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div> : <EmptyState>No expiry-risk labels match the selected filters.</EmptyState> : <EmptyState>The dataset does not include an expiry-risk label.</EmptyState>}
          </AnalyticsPanel>

          <AnalyticsPanel title="Sales vs simulated waste" subtitle={hasObservedSales ? "Observed units sold compared with simulated waste by snapshot date" : "Average daily sales proxy compared with simulated waste by snapshot date"} icon={<ChartNoAxesCombined size={17} />}>
            {hasWasteData && (hasObservedSales || hasSalesData) ? salesAndWaste.length ? <div className="eda-chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={salesAndWaste} margin={{ top: 8, right: 12, bottom: 18, left: 12 }}><CartesianGrid stroke="#edf2ec" vertical={false} /><XAxis dataKey="date" minTickGap={24} tick={{ fill: "#718074", fontSize: 10 }}><Label value="Snapshot date" position="insideBottom" offset={-12} /></XAxis><YAxis allowDecimals={false} tick={{ fill: "#88948a", fontSize: 10 }}><Label value="Units" angle={-90} position="insideLeft" style={{ textAnchor: "middle" }} /></YAxis><Tooltip /><Legend /><Line type="monotone" dataKey="sales" name={hasObservedSales ? "Observed units sold" : "Average daily sales (proxy)"} stroke="#b09b5f" strokeWidth={2.5} dot={false} activeDot={{ r: 4 }} /><Line type="monotone" dataKey="waste" name="Simulated waste units" stroke="#4c956c" strokeWidth={2.5} dot={false} activeDot={{ r: 4 }} /></LineChart></ResponsiveContainer></div> : <EmptyState>No sales and waste values match the selected filters.</EmptyState> : <EmptyState>The dataset does not include both sales and simulated waste fields.</EmptyState>}
            <p className="data-note">Waste values in this comparison are simulated dataset labels, not confirmed operational waste.</p>
          </AnalyticsPanel>

          <AnalyticsPanel title="Actual vs predicted demand" subtitle="Compare observed sales with a returned model forecast" icon={<Sprout size={17} />}>
            <EmptyState>Demand predictions are generated on request and are not stored in the analytics dataset. Submit actual history on the forecast page to compare its historical sales with the returned forecast.</EmptyState>
            <button className="eda-inline-link" onClick={() => onNavigate("Demand Forecast")}>Open demand forecast <ArrowRight size={15} /></button>
          </AnalyticsPanel>
        </div>

        <AnalyticsPanel title="Expiry and simulated waste pattern" subtitle="Heatmap of simulated waste units by product and expiry window" icon={<CalendarDays size={17} />}>
          {hasExpiryData && hasWasteData ? heatmapRows.length ? <div className="eda-table-scroll"><table className="eda-heatmap"><thead><tr><th scope="col">Product</th>{expiryBuckets.map((bucket) => <th scope="col" key={bucket.key}>{bucket.label}</th>)}</tr></thead><tbody>{heatmapRows.map((row) => <tr key={row.productId}><th scope="row">{row.name}</th>{expiryBuckets.map((bucket) => { const value = row.values.get(bucket.key) ?? 0; const max = Math.max(1, ...heatmapRows.flatMap((item) => [...item.values.values()])); const opacity = value === 0 ? 0.06 : 0.14 + (value / max) * 0.64; return <td key={bucket.key}><span style={{ backgroundColor: `rgba(76, 149, 108, ${opacity})` }}>{value.toLocaleString(undefined, { maximumFractionDigits: 1 })}</span></td>; })}</tr>)}</tbody></table></div> : <EmptyState>No expiry and waste observations match the selected filters.</EmptyState> : <EmptyState>The inventory dataset does not include both expiry and waste fields.</EmptyState>}
        </AnalyticsPanel>

        <AnalyticsPanel title="Feature correlation" subtitle="Pearson correlation across numeric dataset fields; correlation does not imply causation" icon={<ChartNoAxesCombined size={17} />}>
          {correlations.length ? <div className="eda-table-scroll"><table className="eda-correlation"><thead><tr><th scope="col">Feature</th>{correlations.map((item) => <th scope="col" key={item.key}>{item.label}</th>)}</tr></thead><tbody>{correlations.map((row) => <tr key={row.key}><th scope="row">{row.label}</th>{row.cells.map((cell) => <td key={cell.label}>{cell.value === null ? <span className="correlation-empty">—</span> : <span className="correlation-cell" style={{ backgroundColor: cell.value < 0 ? `rgba(205, 162, 116, ${Math.abs(cell.value) * 0.62})` : `rgba(76, 149, 108, ${cell.value * 0.62})` }}>{cell.value.toFixed(2)}</span>}</td>)}</tr>)}</tbody></table></div> : <EmptyState>Not enough numeric observations are available to calculate feature correlations.</EmptyState>}
        </AnalyticsPanel>

        <AnalyticsPanel title="Products nearing expiry" subtitle="Dataset snapshot rows with 0–7 days to expiry" icon={<CalendarDays size={17} />}>
          {!hasExpiryData ? <EmptyState>The inventory dataset does not include an expiry field.</EmptyState> : expiryRows.length ? <div className="eda-table-scroll"><table className="data-table eda-expiry-table"><thead><tr><th scope="col">Product</th><th scope="col">Category</th><th scope="col">Snapshot date</th><th scope="col">Days to expiry</th><th scope="col">Remaining units</th></tr></thead><tbody>{expiryRows.map((row, index) => <tr key={`${row.batch_id ?? row.product_id}-${row.snapshot_date}-${index}`}><td>{productNames.get(row.product_id) ?? `Product ${row.product_id}`}</td><td>{row.category}</td><td>{row.snapshot_date}</td><td>{row.days_to_expiry}</td><td>{row.quantity_remaining?.toLocaleString() ?? "—"}</td></tr>)}</tbody></table></div> : <EmptyState>No dataset records are within 7 days of expiry for the selected filters.</EmptyState>}
          <p className="data-note">This list describes the CSV snapshot, not the current live inventory. For current batches, use the inventory recommendations.</p>
          <button className="eda-inline-link" onClick={() => onNavigate("Recommendations")}>View live expiry recommendations <ArrowRight size={15} /></button>
        </AnalyticsPanel>
      </>}

      <footer className="eda-footer">
        <span><Sprout size={18} /></span>
        <div><strong>Every item counts.</strong><p>Use data-backed forecasts and live inventory insights to make thoughtful decisions.</p></div>
        <button className="eda-inline-link" onClick={() => onNavigate("Recommendations")}>Explore recommendations <ArrowRight size={15} /></button>
      </footer>
    </section>
  );
}

function AnalyticsPanel({
  title,
  subtitle,
  icon,
  children,
}: {
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="eda-panel">
      <div className="eda-panel-heading">
        <span className="eda-panel-icon">{icon}</span>
        <div><h2>{title}</h2><p>{subtitle}</p></div>
      </div>
      {children}
    </section>
  );
}

function EmptyState({ children }: { children: React.ReactNode }) {
  return <p className="eda-empty">{children}</p>;
}
