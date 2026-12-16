import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  getDatasetSummary,
  getDiscountScenarios,
  getHealth,
  getCalendar,
  getInventoryBatches,
  getInventoryHistory,
  getProducts,
  getSellPrices,
  type CalendarEntry,
  type DatasetSummary,
  type DiscountScenario,
  type InventoryBatch,
  type InventoryRecord,
  type Product,
  type SellPrice,
} from "./services/api";
import "./dashboard.css";

type Section =
  | "overview"
  | "inventory"
  | "products"
  | "sales"
  | "discounts"
  | "calendar"
  | "prices";

const navigation: { id: Section; label: string; icon: string }[] = [
  { id: "overview", label: "Overview", icon: "grid" },
  { id: "inventory", label: "Inventory", icon: "box" },
  { id: "products", label: "Products", icon: "leaf" },
  { id: "sales", label: "Sales history", icon: "chart" },
  { id: "discounts", label: "Discount plans", icon: "spark" },
  { id: "calendar", label: "Calendar", icon: "clock" },
  { id: "prices", label: "Sell prices", icon: "chart" },
];

const sectionTitles: Record<Section, { title: string; subtitle: string }> = {
  overview: {
    title: "Good morning",
    subtitle: "Here’s what’s happening across your food inventory.",
  },
  inventory: {
    title: "Inventory",
    subtitle: "Keep an eye on every batch and its shelf life.",
  },
  products: {
    title: "Products",
    subtitle: "A clear view of your catalog and product margins.",
  },
  sales: {
    title: "Sales history",
    subtitle: "Explore recorded sales across your perishable inventory.",
  },
  discounts: {
    title: "Discount plans",
    subtitle: "Review modeled discount scenarios for your inventory.",
  },
  calendar: {
    title: "Calendar",
    subtitle: "Browse the daily calendar and event data used by the models.",
  },
  prices: {
    title: "Sell prices",
    subtitle: "Review weekly item prices by store from the full price dataset.",
  },
};

const PAGE_SIZE = 100;

function Icon({
  name,
  size = 20,
}: {
  name: string;
  size?: number;
}) {
  const paths: Record<string, ReactNode> = {
    grid: (
      <>
        <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
        <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
        <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
        <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
      </>
    ),
    box: (
      <>
        <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" />
        <path d="m4.5 7.7 7.5 4.2 7.5-4.2M12 12v8.5" />
      </>
    ),
    leaf: (
      <>
        <path d="M20.5 3.8C12 3.3 5.3 6.4 4 12.1c-.9 3.7 1.2 6.9 4.7 7.2 5.5.4 9.9-6.1 11.8-15.5Z" />
        <path d="M3.5 21c2.4-5.3 6.4-8.6 12.3-11.2" />
      </>
    ),
    chart: (
      <>
        <path d="M3 3v18h18" />
        <path d="m7 14 4-4 4 3 6-7" />
      </>
    ),
    spark: (
      <>
        <path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3Z" />
        <path d="m19 14 .9 2.1L22 17l-2.1.9L19 20l-.9-2.1L16 17l2.1-.9L19 14Z" />
      </>
    ),
    search: (
      <>
        <circle cx="10.8" cy="10.8" r="6.8" />
        <path d="m16 16 4.5 4.5" />
      </>
    ),
    bell: (
      <>
        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
        <path d="M10 21h4" />
      </>
    ),
    arrow: (
      <>
        <path d="M5 12h14M13 6l6 6-6 6" />
      </>
    ),
    refresh: (
      <>
        <path d="M20 7v5h-5M4 17v-5h5" />
        <path d="M5.5 9a7 7 0 0 1 11.7-2L20 12M4 12l2.8 5a7 7 0 0 0 11.7-2" />
      </>
    ),
    download: (
      <>
        <path d="M12 3v12m-5-5 5 5 5-5" />
        <path d="M5 17v4h14v-4" />
      </>
    ),
    warning: (
      <>
        <path d="m12 3 9 16H3l9-16Z" />
        <path d="M12 9v4m0 3h.01" />
      </>
    ),
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
    check: <path d="m5 12 4 4L19 6" />,
    menu: (
      <>
        <path d="M4 7h16M4 12h16M4 17h16" />
      </>
    ),
  };

  return (
    <svg
      aria-hidden="true"
      fill="none"
      height={size}
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.7"
      viewBox="0 0 24 24"
      width={size}
    >
      {paths[name] ?? paths.grid}
    </svg>
  );
}

function formatNumber(value: number | undefined): string {
  return value === undefined ? "—" : new Intl.NumberFormat().format(value);
}

function formatAmount(value: number): string {
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

function formatDate(value: string): string {
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("en", {
        month: "short",
        day: "numeric",
        year: "numeric",
      }).format(date);
}

function riskLabel(batch: InventoryBatch): {
  label: string;
  tone: "danger" | "caution" | "safe";
} {
  if (batch.days_to_expiry <= 2) return { label: "Urgent", tone: "danger" };
  if (batch.days_to_expiry <= 5) return { label: "Watch", tone: "caution" };
  return { label: "On track", tone: "safe" };
}

function App() {
  const [section, setSection] = useState<Section>("overview");
  const [summary, setSummary] = useState<DatasetSummary | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [batches, setBatches] = useState<InventoryBatch[]>([]);
  const [sales, setSales] = useState<InventoryRecord[]>([]);
  const [discounts, setDiscounts] = useState<DiscountScenario[]>([]);
  const [calendar, setCalendar] = useState<CalendarEntry[]>([]);
  const [sellPrices, setSellPrices] = useState<SellPrice[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [pageLoading, setPageLoading] = useState(false);
  const [offsets, setOffsets] = useState<Partial<Record<Section, number>>>({});
  const [query, setQuery] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const offset = offsets[section] ?? 0;

  async function refreshData() {
    setLoading(true);
    setError(null);
    try {
      await getHealth();
      const [
        nextSummary,
        nextProducts,
        nextBatches,
        nextSales,
        nextDiscounts,
        nextCalendar,
        nextSellPrices,
      ] = await Promise.all([
          getDatasetSummary(),
          getProducts(100),
          getInventoryBatches(100),
          getInventoryHistory(100),
          getDiscountScenarios(100),
          getCalendar(100),
          getSellPrices(100),
        ]);
      setSummary(nextSummary);
      setProducts(nextProducts);
      setBatches(nextBatches);
      setSales(nextSales);
      setDiscounts(nextDiscounts);
      setCalendar(nextCalendar);
      setSellPrices(nextSellPrices);
      setOffsets({});
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not load data from the WasteWise API.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refreshData();
  }, []);

  async function loadPage(nextOffset: number) {
    setPageLoading(true);
    setError(null);
    try {
      if (section === "inventory") {
        setBatches(await getInventoryBatches(PAGE_SIZE, nextOffset));
      } else if (section === "products") {
        setProducts(await getProducts(PAGE_SIZE, nextOffset));
      } else if (section === "sales") {
        setSales(await getInventoryHistory(PAGE_SIZE, nextOffset));
      } else if (section === "discounts") {
        setDiscounts(await getDiscountScenarios(PAGE_SIZE, nextOffset));
      } else if (section === "calendar") {
        setCalendar(await getCalendar(PAGE_SIZE, nextOffset));
      } else if (section === "prices") {
        setSellPrices(await getSellPrices(PAGE_SIZE, nextOffset));
      }
      setOffsets((current) => ({ ...current, [section]: nextOffset }));
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not load this page from the WasteWise API.",
      );
    } finally {
      setPageLoading(false);
    }
  }

  const productNames = useMemo(
    () => new Map(products.map((product) => [product.product_id, product.product_name])),
    [products],
  );

  const filteredProducts = useMemo(
    () =>
      products.filter((product) =>
        `${product.product_id} ${product.product_name} ${product.category}`
          .toLowerCase()
          .includes(query.toLowerCase()),
      ),
    [products, query],
  );

  const filteredBatches = useMemo(
    () =>
      batches.filter((batch) =>
        `${batch.batch_id} ${batch.product_id} ${batch.category}`
          .toLowerCase()
          .includes(query.toLowerCase()),
      ),
    [batches, query],
  );

  const filteredSales = useMemo(
    () =>
      sales.filter((record) =>
        `${record.product_id} ${record.category} ${record.date}`
          .toLowerCase()
          .includes(query.toLowerCase()),
      ),
    [sales, query],
  );

  const filteredDiscounts = useMemo(
    () =>
      discounts.filter((scenario) =>
        `${scenario.batch_id} ${scenario.product_id}`
          .toLowerCase()
          .includes(query.toLowerCase()),
      ),
    [discounts, query],
  );

  const filteredCalendar = useMemo(
    () =>
      calendar.filter((entry) =>
        `${entry.date} ${entry.weekday} ${entry.event_name_1 ?? ""} ${entry.event_name_2 ?? ""} ${entry.event_type_1 ?? ""} ${entry.event_type_2 ?? ""}`
          .toLowerCase()
          .includes(query.toLowerCase()),
      ),
    [calendar, query],
  );

  const filteredSellPrices = useMemo(
    () =>
      sellPrices.filter((price) =>
        `${price.store_id} ${price.item_id} ${price.wm_yr_wk}`
          .toLowerCase()
          .includes(query.toLowerCase()),
      ),
    [sellPrices, query],
  );

  const salesByDay = useMemo(() => {
    const totals = new Map<string, number>();
    for (const record of sales) {
      totals.set(record.date, (totals.get(record.date) ?? 0) + record.units_sold);
    }
    return [...totals.entries()]
      .sort(([first], [second]) => first.localeCompare(second))
      .slice(-7);
  }, [sales]);

  const urgentBatches = useMemo(
    () =>
      batches
        .filter((batch) => batch.days_to_expiry <= 5)
        .sort((first, second) => first.days_to_expiry - second.days_to_expiry)
        .slice(0, 5),
    [batches],
  );

  function exportRows() {
    const rows =
      section === "inventory"
        ? filteredBatches.map((batch) => [
            batch.batch_id,
            batch.product_id,
            batch.category,
            batch.quantity_remaining,
            batch.days_to_expiry,
            batch.expiry_date,
          ])
        : section === "sales"
          ? filteredSales.map((record) => [
              record.date,
              record.product_id,
              record.category,
              record.units_sold,
              record.waste_units,
            ])
          : section === "discounts"
            ? filteredDiscounts.map((scenario) => [
                scenario.batch_id,
                scenario.product_id,
                scenario.discount_pct,
                scenario.estimated_units_sold_simulated,
                scenario.estimated_revenue_simulated,
              ])
            : section === "calendar"
              ? filteredCalendar.map((entry) => [
                  entry.date,
                  entry.weekday,
                  entry.wm_yr_wk,
                  entry.event_name_1 ?? "",
                  entry.event_type_1 ?? "",
                  entry.event_name_2 ?? "",
                  entry.event_type_2 ?? "",
                  entry.snap_CA,
                  entry.snap_TX,
                  entry.snap_WI,
                ])
              : section === "prices"
                ? filteredSellPrices.map((price) => [
                    price.store_id,
                    price.item_id,
                    price.wm_yr_wk,
                    price.sell_price,
                  ])
                : filteredProducts.map((product) => [
                product.product_id,
                product.product_name,
                product.category,
                product.selling_price,
                product.shelf_life_days,
              ]);

    const headings =
      section === "inventory"
        ? ["Batch", "Product ID", "Category", "Quantity remaining", "Days to expiry", "Expiry date"]
        : section === "sales"
          ? ["Date", "Product ID", "Category", "Units sold", "Waste units"]
          : section === "discounts"
            ? ["Batch", "Product ID", "Discount %", "Estimated units sold", "Estimated revenue"]
            : section === "calendar"
              ? ["Date", "Weekday", "Week", "Event 1", "Event type 1", "Event 2", "Event type 2", "SNAP CA", "SNAP TX", "SNAP WI"]
              : section === "prices"
                ? ["Store", "Item", "Week", "Sell price"]
                : ["Product ID", "Product", "Category", "Price", "Shelf life (days)"];
    const escapeCell = (value: string | number) =>
      `"${String(value).replace(/"/g, '""')}"`;
    const csv = [headings, ...rows].map((row) => row.map(escapeCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `wastewise-${section}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const activeSection = sectionTitles[section];
  const activeRows =
    section === "inventory"
      ? filteredBatches.length
      : section === "products"
        ? filteredProducts.length
        : section === "sales"
          ? filteredSales.length
          : section === "discounts"
            ? filteredDiscounts.length
            : section === "calendar"
              ? filteredCalendar.length
              : filteredSellPrices.length;
  const loadedRows =
    section === "inventory"
      ? batches.length
      : section === "products"
        ? products.length
        : section === "sales"
          ? sales.length
          : section === "discounts"
              ? discounts.length
              : section === "calendar"
                ? calendar.length
                : sellPrices.length;
  const today = new Intl.DateTimeFormat("en", {
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(new Date());

  return (
    <div className="app-shell">
      <aside className={`sidebar${sidebarOpen ? " sidebar-open" : ""}`}>
        <a
          aria-label="WasteWise home"
          className="dashboard-brand"
          href="#overview"
          onClick={() => setSection("overview")}
        >
          <span className="dashboard-brand-mark">
            <Icon name="leaf" size={23} />
          </span>
          <span>
            WasteWise
            <small>FOOD, MADE SMARTER</small>
          </span>
        </a>

        <span className="sidebar-label">WORKSPACE</span>
        <nav aria-label="Workspace" className="sidebar-nav">
          {navigation.map((item) => (
            <button
              aria-current={section === item.id ? "page" : undefined}
              className={`sidebar-link${section === item.id ? " sidebar-link-active" : ""}`}
              key={item.id}
              onClick={() => {
                setSection(item.id);
                setSidebarOpen(false);
                setQuery("");
              }}
              type="button"
            >
              <Icon name={item.icon} size={19} />
              <span>{item.label}</span>
              {item.id === "inventory" && summary && summary.inventory_batches > 0 && (
                <span className="sidebar-count">
                  {formatNumber(summary.inventory_batches)}
                </span>
              )}
            </button>
          ))}
        </nav>

        <div className="sidebar-spacer" />
        <div className={`sidebar-status${error ? " sidebar-status-offline" : ""}`}>
          <span className="status-indicator" />
          <div>
            <strong>{error ? "Database offline" : loading ? "Connecting…" : "All systems ready"}</strong>
            <span>{error ? "Check your MySQL setup" : "Live inventory sync"}</span>
          </div>
        </div>
        <div className="sidebar-profile">
          <span className="profile-avatar">W</span>
          <span>
            <strong>WasteWise team</strong>
            <small>Workspace</small>
          </span>
          <span className="profile-menu">···</span>
        </div>
      </aside>

      <main className="main-panel">
        <header className="topbar">
          <button
            aria-label="Toggle navigation"
            className="mobile-menu"
            onClick={() => setSidebarOpen(!sidebarOpen)}
            type="button"
          >
            <Icon name="menu" />
          </button>
          <div className="breadcrumb">
            <span>Workspace</span>
            <span className="breadcrumb-separator">/</span>
            <strong>{navigation.find((item) => item.id === section)?.label}</strong>
          </div>
          <div className="topbar-actions">
            <span className="today-label">{today}</span>
            <button
              aria-label="Refresh dashboard data"
              className={`icon-button${loading ? " is-spinning" : ""}`}
              disabled={loading}
              onClick={() => void refreshData()}
              title="Refresh data"
              type="button"
            >
              <Icon name="refresh" size={18} />
            </button>
            <span aria-label="WasteWise workspace" className="topbar-avatar">
              W
            </span>
          </div>
        </header>

        <div className="dashboard-content">
          <section className="page-heading">
            <div>
              <p className="eyebrow-label">YOUR FOOD OPERATIONS</p>
              <h1>{section === "overview" ? "A fresher perspective." : activeSection.title}</h1>
              <p className="page-subtitle">{activeSection.subtitle}</p>
            </div>
            <div className="heading-actions">
              {section !== "overview" && (
                <button className="outline-button" onClick={exportRows} type="button">
                  <Icon name="download" size={17} />
                  Export CSV
                </button>
              )}
              {section !== "inventory" && (
                <button
                  className="primary-button"
                  onClick={() => {
                    setSection("inventory");
                    setQuery("");
                  }}
                  type="button"
                >
                  <Icon name="box" size={17} />
                  View inventory
                </button>
              )}
            </div>
          </section>

          {error && (
            <section aria-live="polite" className="connection-alert" role="alert">
              <span className="alert-icon">
                <Icon name="warning" size={20} />
              </span>
              <div>
                <strong>Couldn’t connect to your data</strong>
                <p>
                  {error} Check that MySQL is running, your credentials in{" "}
                  <code>backend/.env</code> are correct, and the database has been
                  initialized and imported.
                </p>
              </div>
              <button
                className="alert-retry"
                disabled={loading}
                onClick={() => void refreshData()}
                type="button"
              >
                Try again
              </button>
            </section>
          )}

          {section === "overview" && (
            <>
              <section aria-label="Data overview" className="stat-grid">
                <StatCard
                  icon="leaf"
                  label="Products"
                  note="In your catalog"
                  tone="green"
                  value={formatNumber(summary?.products)}
                />
                <StatCard
                  icon="box"
                  label="Inventory batches"
                  note="Tracked batches"
                  tone="purple"
                  value={formatNumber(summary?.inventory_batches)}
                />
                <StatCard
                  icon="chart"
                  label="Sales records"
                  note="Daily inventory entries"
                  tone="amber"
                  value={formatNumber(summary?.perishable_inventory)}
                />
                <StatCard
                  icon="spark"
                  label="Discount plans"
                  note="Modeled scenarios"
                  tone="blue"
                  value={formatNumber(summary?.discount_scenarios)}
                />
                <StatCard
                  icon="clock"
                  label="Calendar days"
                  note="Dates and events"
                  tone="green"
                  value={formatNumber(summary?.calendar)}
                />
                <StatCard
                  icon="chart"
                  label="Sell prices"
                  note="Store and item by week"
                  tone="purple"
                  value={formatNumber(summary?.sell_prices)}
                />
              </section>

              <section className="overview-grid">
                <article className="content-card sales-card">
                  <div className="card-heading">
                    <div>
                      <p className="card-eyebrow">RECENT ACTIVITY</p>
                      <h2>Sales at a glance</h2>
                    </div>
                    <button
                      className="subtle-link"
                      onClick={() => setSection("sales")}
                      type="button"
                    >
                      View history <Icon name="arrow" size={15} />
                    </button>
                  </div>
                  <SalesChart
                    data={salesByDay}
                    loading={loading}
                    unavailable={Boolean(error)}
                  />
                </article>

                <article className="content-card attention-card">
                  <div className="card-heading">
                    <div>
                      <p className="card-eyebrow">FRESHNESS CHECK</p>
                      <h2>Needs attention</h2>
                    </div>
                    <span className="attention-count">
                      {error ? "—" : formatNumber(urgentBatches.length)}
                    </span>
                  </div>
                  {urgentBatches.length ? (
                    <div className="attention-list">
                      {urgentBatches.map((batch) => (
                        <div className="attention-item" key={batch.batch_id}>
                          <span className={`attention-symbol ${riskLabel(batch).tone}`}>
                            <Icon name="clock" size={17} />
                          </span>
                          <span className="attention-copy">
                            <strong>
                              {productNames.get(batch.product_id) ?? `Product #${batch.product_id}`}
                            </strong>
                            <small>
                              Batch #{batch.batch_id} · {batch.days_to_expiry} days left
                            </small>
                          </span>
                          <span className={`risk-badge risk-${riskLabel(batch).tone}`}>
                            {riskLabel(batch).label}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <EmptyState
                      loading={loading}
                      unavailable={Boolean(error)}
                      message="No batches expiring soon in the loaded inventory."
                    />
                  )}
                  <button
                    className="attention-footer"
                    onClick={() => setSection("inventory")}
                    type="button"
                  >
                    Review inventory <Icon name="arrow" size={15} />
                  </button>
                </article>
              </section>

              <section className="content-card table-card">
                <div className="card-heading">
                  <div>
                    <p className="card-eyebrow">A QUICK LOOK</p>
                    <h2>Recent inventory</h2>
                  </div>
                  <button
                    className="subtle-link"
                    onClick={() => setSection("inventory")}
                    type="button"
                  >
                    All batches <Icon name="arrow" size={15} />
                  </button>
                </div>
                <InventoryTable
                  batches={batches.slice(0, 5)}
                  loading={loading}
                  productNames={productNames}
                  unavailable={Boolean(error)}
                />
              </section>
            </>
          )}

          {section !== "overview" && (
            <section className="content-card data-page-card">
              <div className="data-toolbar">
                <div>
                  <p className="card-eyebrow">WASTEWISE DATA</p>
                  <h2>{activeSection.title}</h2>
                </div>
                <label className="search-field">
                  <Icon name="search" size={18} />
                  <input
                    aria-label={`Search ${activeSection.title.toLowerCase()}`}
                    onChange={(event) => {
                      setQuery(event.target.value);
                    }}
                    placeholder="Search this page..."
                    type="search"
                    value={query}
                  />
                </label>
              </div>
              <p className="result-count">
                {formatNumber(activeRows)} records in this view
                {summary && activeRows < getSectionTotal(section, summary) && (
                  <> · 100 rows per page</>
                )}
              </p>
              {section === "inventory" && (
                <InventoryTable
                  batches={filteredBatches}
                  loading={loading}
                  productNames={productNames}
                  unavailable={Boolean(error)}
                />
              )}
              {section === "products" && (
                <ProductsTable
                  products={filteredProducts}
                  loading={loading}
                  unavailable={Boolean(error)}
                />
              )}
              {section === "sales" && (
                <SalesTable
                  records={filteredSales}
                  loading={loading}
                  unavailable={Boolean(error)}
                />
              )}
              {section === "discounts" && (
                <DiscountTable
                  scenarios={filteredDiscounts}
                  loading={loading}
                  productNames={productNames}
                  unavailable={Boolean(error)}
                />
              )}
              {section === "calendar" && (
                <CalendarTable
                  entries={filteredCalendar}
                  loading={loading}
                  unavailable={Boolean(error)}
                />
              )}
              {section === "prices" && (
                <SellPricesTable
                  prices={filteredSellPrices}
                  loading={loading}
                  unavailable={Boolean(error)}
                />
              )}
              {summary && getSectionTotal(section, summary) > PAGE_SIZE && (
                <div className="pagination">
                  <span>
                    {query
                      ? `${formatNumber(activeRows)} matching rows on this page · ${formatNumber(getSectionTotal(section, summary))} total`
                      : `Rows ${offset + 1}–${offset + loadedRows} of ${formatNumber(getSectionTotal(section, summary))}`}
                    {pageLoading && " · Loading"}
                  </span>
                  <div>
                    <button
                      disabled={offset === 0 || pageLoading}
                      onClick={() => void loadPage(Math.max(0, offset - PAGE_SIZE))}
                      type="button"
                    >
                      Previous
                    </button>
                    <button
                      disabled={
                        offset + loadedRows >= getSectionTotal(section, summary) ||
                        pageLoading
                      }
                      onClick={() => void loadPage(offset + PAGE_SIZE)}
                      type="button"
                    >
                      {pageLoading ? "Loading…" : "Next"}
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}

          <footer className="dashboard-footer">
            <span>WasteWise <span aria-hidden="true">·</span> Better decisions, less waste.</span>
            <span className="footer-connection">
              <span className={`status-indicator${error ? " status-indicator-offline" : ""}`} />
              {error
                ? "Data connection unavailable"
                : loading
              ? "Syncing data"
              : "Connected to your data"}
            </span>
          </footer>
        </div>
      </main>
      {sidebarOpen && (
        <button
          aria-label="Close navigation"
          className="sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
          type="button"
        />
      )}
    </div>
  );
}

function getSectionTotal(section: Section, summary: DatasetSummary): number {
  if (section === "inventory") return summary.inventory_batches;
  if (section === "products") return summary.products;
  if (section === "sales") return summary.perishable_inventory;
  if (section === "discounts") return summary.discount_scenarios;
  if (section === "calendar") return summary.calendar;
  if (section === "prices") return summary.sell_prices;
  return 0;
}

function StatCard({
  icon,
  label,
  note,
  tone,
  value,
}: {
  icon: string;
  label: string;
  note: string;
  tone: string;
  value: string;
}) {
  return (
    <article className="stat-card">
      <div className="stat-card-top">
        <span className={`stat-icon stat-icon-${tone}`}>
          <Icon name={icon} size={19} />
        </span>
        <span className="stat-period">ALL TIME</span>
      </div>
      <strong className="stat-value">{value}</strong>
      <span className="stat-label">{label}</span>
      <span className="stat-note">{note}</span>
    </article>
  );
}

function SalesChart({
  data,
  loading,
  unavailable,
}: {
  data: [string, number][];
  loading: boolean;
  unavailable: boolean;
}) {
  const max = Math.max(...data.map(([, value]) => value), 1);
  return (
    <div className="chart-area">
      {data.length ? (
        <>
          <div className="chart-total">
            <strong>{formatNumber(data.reduce((sum, [, value]) => sum + value, 0))}</strong>
            <span>units sold · last {data.length} recorded days</span>
          </div>
          <div
            aria-label={`Units sold in the last ${data.length} recorded days`}
            className="bar-chart"
            role="img"
          >
            {data.map(([date, value]) => (
              <div className="bar-column" key={date}>
                <span className="bar-value">{formatNumber(value)}</span>
                <div className="bar-track">
                  <div
                    className="bar-fill"
                    style={{ height: `${Math.max((value / max) * 100, 4)}%` }}
                  />
                </div>
                <span className="bar-label">{formatDate(date).split(",")[0]}</span>
              </div>
            ))}
          </div>
        </>
      ) : (
        <EmptyState
          loading={loading}
          unavailable={unavailable}
          message="Sales activity will appear here when records are available."
        />
      )}
    </div>
  );
}

function InventoryTable({
  batches,
  loading,
  unavailable,
  productNames,
}: {
  batches: InventoryBatch[];
  loading: boolean;
  unavailable: boolean;
  productNames: Map<number, string>;
}) {
  if (!batches.length) {
    return (
      <EmptyState
        loading={loading}
        unavailable={unavailable}
        message="No inventory batches to show."
      />
    );
  }
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>PRODUCT / BATCH</th>
            <th>CATEGORY</th>
            <th>IN STOCK</th>
            <th>EXPIRY DATE</th>
            <th>FRESHNESS</th>
          </tr>
        </thead>
        <tbody>
          {batches.map((batch) => {
            const risk = riskLabel(batch);
            return (
              <tr key={batch.batch_id}>
                <td>
                  <span className="product-cell">
                    <span className="table-product-icon">
                      <Icon name="leaf" size={15} />
                    </span>
                    <span>
                      <strong>
                        {productNames.get(batch.product_id) ?? `Product #${batch.product_id}`}
                      </strong>
                      <small>Batch #{batch.batch_id}</small>
                    </span>
                  </span>
                </td>
                <td>{batch.category}</td>
                <td className="quantity-cell">{formatNumber(batch.quantity_remaining)} units</td>
                <td>
                  <span className="expiry-cell">
                    {formatDate(batch.expiry_date)}
                    <small>{batch.days_to_expiry} days left</small>
                  </span>
                </td>
                <td>
                  <span className={`risk-badge risk-${risk.tone}`}>
                    <span className="risk-dot" />
                    {risk.label}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function ProductsTable({
  products,
  loading,
  unavailable,
}: {
  products: Product[];
  loading: boolean;
  unavailable: boolean;
}) {
  if (!products.length) {
    return (
      <EmptyState
        loading={loading}
        unavailable={unavailable}
        message="No products match this search."
      />
    );
  }
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>PRODUCT</th>
            <th>CATEGORY</th>
            <th>PRICE</th>
            <th>UNIT COST</th>
            <th>SHELF LIFE</th>
          </tr>
        </thead>
        <tbody>
          {products.map((product) => (
            <tr key={product.product_id}>
              <td>
                <span className="product-cell">
                  <span className="table-product-icon">
                    <Icon name="leaf" size={15} />
                  </span>
                  <span>
                    <strong>{product.product_name}</strong>
                    <small>SKU #{product.product_id}</small>
                  </span>
                </span>
              </td>
              <td>{product.category}</td>
              <td className="quantity-cell">{formatAmount(product.selling_price)}</td>
              <td>{formatAmount(product.unit_cost)}</td>
              <td>{product.shelf_life_days} days</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SalesTable({
  records,
  loading,
  unavailable,
}: {
  records: InventoryRecord[];
  loading: boolean;
  unavailable: boolean;
}) {
  if (!records.length) {
    return (
      <EmptyState
        loading={loading}
        unavailable={unavailable}
        message="No sales records match this search."
      />
    );
  }
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>DATE</th>
            <th>PRODUCT</th>
            <th>CATEGORY</th>
            <th>UNITS SOLD</th>
            <th>WASTE</th>
          </tr>
        </thead>
        <tbody>
          {records.map((record, index) => (
            <tr key={`${record.product_id}-${record.date}-${index}`}>
              <td>{formatDate(record.date)}</td>
              <td className="quantity-cell">Product #{record.product_id}</td>
              <td>{record.category}</td>
              <td>{formatNumber(record.units_sold)}</td>
              <td>{formatNumber(record.waste_units)} units</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DiscountTable({
  scenarios,
  loading,
  unavailable,
  productNames,
}: {
  scenarios: DiscountScenario[];
  loading: boolean;
  unavailable: boolean;
  productNames: Map<number, string>;
}) {
  if (!scenarios.length) {
    return (
      <EmptyState
        loading={loading}
        unavailable={unavailable}
        message="No discount scenarios match this search."
      />
    );
  }
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>PRODUCT / BATCH</th>
            <th>DAYS TO EXPIRY</th>
            <th>DISCOUNT</th>
            <th>EST. UNITS SOLD</th>
            <th>EST. REVENUE</th>
          </tr>
        </thead>
        <tbody>
          {scenarios.map((scenario, index) => (
            <tr
              key={`${scenario.batch_id}-${scenario.product_id}-${scenario.discount_pct}-${index}`}
            >
              <td>
                <span className="product-cell">
                  <span className="table-product-icon">
                    <Icon name="spark" size={15} />
                  </span>
                  <span>
                    <strong>
                      {productNames.get(scenario.product_id) ??
                        `Product #${scenario.product_id}`}
                    </strong>
                    <small>Batch #{scenario.batch_id}</small>
                  </span>
                </span>
              </td>
              <td>{scenario.days_to_expiry} days</td>
              <td>{scenario.discount_pct}%</td>
              <td>{formatNumber(scenario.estimated_units_sold_simulated)}</td>
              <td className="quantity-cell">
                {formatAmount(scenario.estimated_revenue_simulated)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CalendarTable({
  entries,
  loading,
  unavailable,
}: {
  entries: CalendarEntry[];
  loading: boolean;
  unavailable: boolean;
}) {
  if (!entries.length) {
    return (
      <EmptyState
        loading={loading}
        unavailable={unavailable}
        message="No calendar entries match this search."
      />
    );
  }
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>DATE</th>
            <th>WEEKDAY</th>
            <th>WEEK</th>
            <th>EVENTS</th>
            <th>SNAP CA</th>
            <th>SNAP TX</th>
            <th>SNAP WI</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((entry) => (
            <tr key={entry.date}>
              <td className="quantity-cell">{formatDate(entry.date)}</td>
              <td>{entry.weekday}</td>
              <td>{entry.wm_yr_wk}</td>
              <td>{[entry.event_name_1, entry.event_name_2].filter(Boolean).join(", ") || "—"}</td>
              <td>{entry.snap_CA}</td>
              <td>{entry.snap_TX}</td>
              <td>{entry.snap_WI}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SellPricesTable({
  prices,
  loading,
  unavailable,
}: {
  prices: SellPrice[];
  loading: boolean;
  unavailable: boolean;
}) {
  if (!prices.length) {
    return (
      <EmptyState
        loading={loading}
        unavailable={unavailable}
        message="No sell-price records match this search."
      />
    );
  }
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>STORE</th>
            <th>ITEM</th>
            <th>WEEK</th>
            <th>SELL PRICE</th>
          </tr>
        </thead>
        <tbody>
          {prices.map((price, index) => (
            <tr key={`${price.store_id}-${price.item_id}-${price.wm_yr_wk}-${index}`}>
              <td>{price.store_id}</td>
              <td className="quantity-cell">{price.item_id}</td>
              <td>{price.wm_yr_wk}</td>
              <td>{formatAmount(price.sell_price)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function EmptyState({
  loading,
  message,
  unavailable = false,
}: {
  loading: boolean;
  message: string;
  unavailable?: boolean;
}) {
  return (
    <div className="empty-state">
      <span className="empty-icon">
        {loading ? (
          <span className="loader" />
        ) : unavailable ? (
          <Icon name="warning" size={19} />
        ) : (
          <Icon name="check" size={19} />
        )}
      </span>
      <p>      {loading
        ? "Loading your data…"
        : unavailable
          ? "Reconnect to MySQL to load your data."
          : message}</p>
    </div>
  );
}

export default App;
