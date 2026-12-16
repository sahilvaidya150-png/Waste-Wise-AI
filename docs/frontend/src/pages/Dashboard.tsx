import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { Activity, AlertCircle, ArrowRight, CheckCircle2, CircleHelp, Clock3, Leaf, Lightbulb, Package, Recycle, RefreshCw, Sparkles, Sprout, TrendingUp } from "lucide-react";
import {
  getBackendHealth,
  getModelsHealth,
  type BackendHealth,
  type ModelsHealth,
} from "../services/api";
import { listBatches, listTransactions, type InventoryBatch, type InventoryTransaction } from "../services/inventory";
import { listProducts, type Product } from "../services/products";
import { getInventoryActivity, getRecommendations, getWasteSummary, type InventoryActivity, type Recommendation, type WasteSummary } from "../services/workspace";

const InventoryActivityChart = lazy(() => import("./InventoryActivityChart"));

type DashboardProps = {
  onNavigate: (page: string) => void;
};

type CheckState<T> = {
  value: T | null;
  error: string | null;
};

type OverviewState = {
  products: { value: number | null; error: string | null };
  inventoryValue: { value: number | null; error: string | null };
  expiring: { value: number | null; error: string | null };
  wasteReduction: { value: number | null; error: string | null };
};

const emptyOverview: OverviewState = {
  products: { value: null, error: null },
  inventoryValue: { value: null, error: null },
  expiring: { value: null, error: null },
  wasteReduction: { value: null, error: null },
};

function calculateWasteReduction(summary: WasteSummary | null): number | null {
  if (!summary?.daily.length) return null;
  const today = new Date();
  const todayUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const dateAtOffset = (daysAgo: number) => new Date(todayUtc - daysAgo * 86_400_000).toISOString().slice(0, 10);
  const periodStart = dateAtOffset(29);
  const recentPeriodStart = dateAtOffset(14);
  let previousQuantity = 0;
  let recentQuantity = 0;

  for (const item of summary.daily) {
    if (item.date < periodStart || item.date > dateAtOffset(0)) continue;
    const quantity = Number(item.quantity);
    if (!Number.isFinite(quantity)) continue;
    if (item.date < recentPeriodStart) previousQuantity += quantity;
    else recentQuantity += quantity;
  }

  return previousQuantity > 0
    ? ((previousQuantity - recentQuantity) / previousQuantity) * 100
    : null;
}

async function loadAllProducts(): Promise<{ items: Product[]; total: number }> {
  const firstPage = await listProducts(100, 0);
  const items = [...firstPage.items];
  while (items.length < firstPage.total) {
    const page = await listProducts(100, items.length);
    if (!page.items.length) {
      throw new Error("Product results ended before all records could be loaded.");
    }
    items.push(...page.items);
  }
  return { items, total: firstPage.total };
}

async function loadAllBatches(): Promise<InventoryBatch[]> {
  const firstPage = await listBatches({}, 100, 0);
  const items = [...firstPage.items];
  while (items.length < firstPage.total) {
    const page = await listBatches({}, 100, items.length);
    if (!page.items.length) {
      throw new Error("Inventory results ended before all records could be loaded.");
    }
    items.push(...page.items);
  }
  return items;
}

function statusLabel(status: { artifact_available: boolean; loaded: boolean } | undefined) {
  if (!status) return "Status unavailable";
  if (!status.artifact_available) return "Artifact unavailable";
  return status.loaded ? "Loaded in this process" : "Available; not loaded";
}

export default function Dashboard({ onNavigate }: DashboardProps) {
  const now = new Date();
  const greeting = now.getHours() < 12 ? "Good morning." : now.getHours() < 18 ? "Good afternoon." : "Good evening.";
  const [loading, setLoading] = useState(true);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overview, setOverview] = useState<OverviewState>(emptyOverview);
  const [activity, setActivity] = useState<InventoryActivity | null>(null);
  const [activityError, setActivityError] = useState<string | null>(null);
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [recommendationError, setRecommendationError] = useState<string | null>(null);
  const [recentTransactions, setRecentTransactions] = useState<InventoryTransaction[]>([]);
  const [productsById, setProductsById] = useState<Map<number, Product>>(new Map());
  const [recentError, setRecentError] = useState<string | null>(null);
  const [backend, setBackend] = useState<CheckState<BackendHealth>>({
    value: null,
    error: null,
  });
  const [models, setModels] = useState<CheckState<ModelsHealth>>({
    value: null,
    error: null,
  });

  const refresh = useCallback(async () => {
    setLoading(true);
    setOverviewLoading(true);
    const [backendResult, modelsResult, productsResult, batchesResult, wasteResult, activityResult, recommendationsResult, recentResult] = await Promise.allSettled([
      getBackendHealth(),
      getModelsHealth(),
      loadAllProducts(),
      loadAllBatches(),
      getWasteSummary(30),
      getInventoryActivity(30),
      getRecommendations(7),
      listTransactions({}, 5, 0),
    ]);
    setBackend(
      backendResult.status === "fulfilled"
        ? { value: backendResult.value, error: null }
        : {
            value: null,
            error:
              backendResult.reason instanceof Error
                ? backendResult.reason.message
                : "Backend health could not be checked.",
          },
    );
    setModels(
      modelsResult.status === "fulfilled"
        ? { value: modelsResult.value, error: null }
        : {
            value: null,
            error:
              modelsResult.reason instanceof Error
                ? modelsResult.reason.message
                : "Model artifact status could not be checked.",
          },
    );
    const products = productsResult.status === "fulfilled" ? productsResult.value : null;
    const batches = batchesResult.status === "fulfilled" ? batchesResult.value : null;
    if (products) setProductsById(new Map(products.items.map((product) => [product.product_id, product])));
    const productError = productsResult.status === "rejected"
      ? productsResult.reason instanceof Error ? productsResult.reason.message : "Product data unavailable."
      : null;
    const batchError = batchesResult.status === "rejected"
      ? batchesResult.reason instanceof Error ? batchesResult.reason.message : "Inventory data unavailable."
      : null;
    const priceByProduct = new Map(
      products?.items.map((product) => [product.product_id, Number(product.unit_cost)]) ?? [],
    );
    let inventoryValue = 0;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const expiringProductIds = new Set<number>();
    for (const batch of batches ?? []) {
      const quantity = Number(batch.quantity_remaining);
      if (!Number.isFinite(quantity)) continue;
      inventoryValue += quantity * (priceByProduct.get(batch.product_id) ?? 0);
      const daysToExpiry = Math.floor(
        (Date.parse(`${batch.expiry_date}T00:00:00`) - today.getTime()) / 86_400_000,
      );
      if (quantity > 0 && daysToExpiry >= 0 && daysToExpiry <= 7) {
        expiringProductIds.add(batch.product_id);
      }
    }
    const wasteSummaryValue = wasteResult.status === "fulfilled" ? wasteResult.value : null;
    setOverview({
      products: { value: products?.total ?? null, error: productError },
      inventoryValue: { value: products && batches ? inventoryValue : null, error: productError ?? batchError },
      expiring: { value: batches ? expiringProductIds.size : null, error: batchError },
      wasteReduction: {
        value: calculateWasteReduction(wasteSummaryValue),
        error: wasteResult.status === "rejected"
          ? wasteResult.reason instanceof Error ? wasteResult.reason.message : "Waste summary unavailable."
          : null,
      },
    });
    setActivity(activityResult.status === "fulfilled" ? activityResult.value : null);
    setActivityError(
      activityResult.status === "rejected"
            ? activityResult.reason instanceof Error ? activityResult.reason.message : "Inventory activity unavailable."
            : null,
    );
    setRecommendations(recommendationsResult.status === "fulfilled" ? recommendationsResult.value.items : []);
    setRecommendationError(
      recommendationsResult.status === "rejected"
        ? recommendationsResult.reason instanceof Error ? recommendationsResult.reason.message : "Recommendations unavailable."
        : null,
    );
    setRecentTransactions(recentResult.status === "fulfilled" ? recentResult.value.items : []);
    setRecentError(
      recentResult.status === "rejected"
        ? recentResult.reason instanceof Error ? recentResult.reason.message : "Recent activity unavailable."
        : null,
    );
    setLoading(false);
    setOverviewLoading(false);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const backendHealthy = backend.value?.status === "healthy";
  const wasteChange = overview.wasteReduction.value === null
    ? null
    : -overview.wasteReduction.value;

  return (
    <div className="dashboard-page">
      <section className="dashboard-welcome">
        <img className="dashboard-hero-image" src="/images/food-hero.jpg" alt="" />
        <div>
          <p className="eyebrow">A SMARTER WAY TO REDUCE FOOD WASTE</p>
          <h1>WasteWise AI <span>– Smart Food Waste Management</span></h1>
          <p className="dashboard-hero-subtitle">Predict. Prevent. Reduce. Save the Future.</p>
          <p className="dashboard-hero-date">{greeting} {new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</p>
          <p>Make every ingredient count with thoughtful forecasting, fresher shelves, and insights grounded in your store data.</p>
          <div className="dashboard-hero-actions">
            <button className="button button-primary" onClick={() => onNavigate("EDA & Analytics")}><Sparkles size={16} /> Explore insights <ArrowRight size={16} /></button>
            <button className="dashboard-hero-secondary" onClick={() => onNavigate("Recommendations")}>View recommendations</button>
          </div>
        </div>
        <span className="dashboard-hero-stamp"><Leaf size={16} /> EVERY ITEM COUNTS</span>
      </section>

      <section className="operational-overview" aria-labelledby="operational-overview-title">
        <div className="overview-heading">
          <div><p className="eyebrow">LIVE OPERATIONAL DATA</p><h2 id="operational-overview-title">Inventory overview</h2></div>
          <button className="overview-refresh" aria-label="Refresh data" onClick={() => void refresh()} disabled={loading}>
            <RefreshCw size={14} className={loading ? "spin" : undefined} /> {loading ? "Updating" : "Refresh"}
          </button>
        </div>
        <div className="overview-cards">
          <OverviewCard label="Total products" metric={overview.products} loading={overviewLoading} icon={<Package size={18} />} tone="mint" />
          <OverviewCard label="Inventory value" metric={overview.inventoryValue} loading={overviewLoading} icon={<TrendingUp size={18} />} tone="sage" note="At recorded unit cost" />
          <OverviewCard label="Expiring items" metric={overview.expiring} loading={overviewLoading} icon={<Clock3 size={18} />} tone="cream" note="Within the next 7 days" />
          <OverviewCard
            label="Waste reduced"
            metric={overview.wasteReduction}
            loading={overviewLoading}
            icon={<Recycle size={18} />}
            tone="forest"
            suffix="%"
            note={overview.wasteReduction.error
              ? "Waste summary unavailable"
              : overview.wasteReduction.value === null
              ? "Unavailable · no prior-period baseline"
              : overview.wasteReduction.value < 0
                ? "Waste increased vs previous 15 days"
                : "Compared with previous 15 days"}
          />
        </div>
      </section>

      <section className="dashboard-sustainability" aria-label="WasteWise sustainability">
        <div className="sustainability-copy">
          <span className="sustainability-icon"><Sprout size={22} /></span>
          <p className="eyebrow">SMART INVENTORY, SUSTAINABLE FUTURE</p>
          <h2>Every item has a story.<br /><span>Let’s make it a good one.</span></h2>
          <p>Spot expiry risks early, understand demand, and make informed decisions with your store’s real data.</p>
          <button className="sustainability-link" onClick={() => onNavigate("Demand Forecast")}>Reduce food waste with AI <ArrowRight size={15} /></button>
        </div>
        <div className="sustainability-points">
          <article><span><Clock3 size={17} /></span><div><strong>See what’s expiring</strong><small>Review live batches before they go to waste.</small></div></article>
          <article><span><Lightbulb size={17} /></span><div><strong>Plan with insight</strong><small>Use demand forecasts when you have sales history.</small></div></article>
          <article><span><Recycle size={17} /></span><div><strong>Track what matters</strong><small>Keep confirmed waste separate from estimates.</small></div></article>
        </div>
      </section>

      <section className="dashboard-focus-grid">
        <section className="workspace-panel dashboard-focus-panel" aria-labelledby="recommendations-title">
          <div className="data-section-heading">
            <div><h2 id="recommendations-title">Expiry recommendations</h2><p>Live stocked batches due within the next 7 days · transparent date rules</p></div>
            <button className="text-button" onClick={() => onNavigate("Recommendations")}>View all <ArrowRight size={14} /></button>
          </div>
          {recommendationError ? <p className="dashboard-inline-empty" role="status">Recommendations unavailable: {recommendationError}</p> :
            overviewLoading ? <p className="dashboard-inline-empty" role="status">Loading expiry recommendations…</p> :
              recommendations.length ? recommendations.slice(0, 4).map((item) => (
                <article className="dashboard-recommendation" key={item.batch_id}>
                  <span className={`dashboard-recommendation-icon ${item.priority}`}><Clock3 size={16} /></span>
                  <div><strong>{item.product_name}</strong><small>{item.category} · {Number(item.quantity_remaining).toLocaleString()} remaining</small></div>
                  <span className={`recommendation-status ${item.priority}`}>{item.days_to_expiry < 0 ? `${Math.abs(item.days_to_expiry)}d overdue` : item.days_to_expiry === 0 ? "Today" : `${item.days_to_expiry}d left`}</span>
                </article>
              )) : <p className="dashboard-inline-empty">No stocked batches are nearing expiry in the next 7 days.</p>}
          <p className="dashboard-data-note">These are rule-based expiry reminders from live inventory—not AI-generated recommendations.</p>
        </section>

        <section className="workspace-panel dashboard-focus-panel" aria-labelledby="recent-activity-title">
          <div className="data-section-heading">
            <div><h2 id="recent-activity-title">Recent inventory activity</h2><p>Latest transactions recorded in the inventory ledger</p></div>
            <button className="text-button" onClick={() => onNavigate("Inventory")}>Open inventory <ArrowRight size={14} /></button>
          </div>
          {recentError ? <p className="dashboard-inline-empty" role="status">Recent activity unavailable: {recentError}</p> :
            recentTransactions.length ? recentTransactions.map((transaction) => (
              <article className="dashboard-transaction" key={transaction.transaction_id}>
                <span className={`transaction-type-mark ${transaction.transaction_type}`}><Activity size={15} /></span>
                <div><strong>{productsById.get(transaction.product_id)?.product_name ?? `Product ${transaction.product_id}`}</strong><small>{transaction.transaction_type} · {new Date(transaction.transaction_at).toLocaleDateString()}</small></div>
                <span className="transaction-quantity">{Number(transaction.quantity_delta).toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
              </article>
            )) : <p className="dashboard-inline-empty">No recent inventory transactions are available.</p>}
        </section>
      </section>

      {wasteChange !== null && (
        <p className="dashboard-data-note dashboard-waste-change">
          Confirmed waste quantity {wasteChange > 0 ? "increased" : "decreased"} by {Math.abs(wasteChange).toFixed(1)}% between the previous and most recent 15 calendar days.
        </p>
      )}

      <section className="dashboard-heading">
        <p className="eyebrow">SERVICE HEALTH</p>
        <div className="dashboard-heading-row">
          <div>
              <h2>Connected services</h2>
              <p>Backend availability and saved prediction model status.</p>
          </div>
        </div>
      </section>

      <section className="status-grid" aria-label="Backend and model status">
        <article className="status-card">
          <span className={`status-icon ${backendHealthy ? "status-ok" : "status-neutral"}`}>
            {backendHealthy ? <CheckCircle2 size={20} /> : <Activity size={20} />}
          </span>
          <div>
            <p className="status-label">Backend API</p>
            <strong>{loading ? "Checking…" : backendHealthy ? "Connected" : "Unavailable"}</strong>
            {backend.error && <p className="status-detail" role="status">{backend.error}</p>}
          </div>
        </article>
        <ModelCard
          title="Demand forecast model"
          status={models.value?.models.demand_forecast}
          loading={loading}
          error={models.error}
        />
        <ModelCard
          title="Expiry-risk model"
          status={models.value?.models.expiry_risk}
          loading={loading}
          error={models.error}
        />
      </section>

      {!loading && (backend.error || models.error) && (
        <div className="inline-alert" role="alert">
          <AlertCircle size={18} />
          <div>
            <strong>Could not check all service statuses.</strong>
            <p>Confirm the backend is running and the configured API URL is reachable, then retry.</p>
          </div>
        </div>
      )}

      <section className="workspace-panel dashboard-activity" aria-labelledby="activity-title">
        <div className="data-section-heading"><div><h2 id="activity-title">Inventory activity</h2><p>Recorded transaction counts over the last 30 days · {activity?.total.toLocaleString() ?? "—"} entries</p></div></div>
        {activityError ? <div className="inline-alert" role="alert"><AlertCircle size={18} /><div><strong>Could not load inventory activity.</strong><p>{activityError}</p></div></div> :
          overviewLoading ? <p className="data-state" role="status">Loading inventory activity…</p> :
            !activity?.daily.length ? <p className="data-state">No inventory ledger entries in the last 30 days.</p> :
              <Suspense fallback={<p className="data-state" role="status">Loading activity chart…</p>}>
                <InventoryActivityChart activity={activity} />
              </Suspense>}
        <p className="data-note">The transaction API can include legacy ledger-only entries; these counts do not prove each row changed stock. Confirmed waste reports use the separate waste_records table.</p>
      </section>

      <section className="prediction-cards" aria-labelledby="prediction-tools-title">
        <div className="section-heading">
          <div>
            <p className="eyebrow">PREDICTION TOOLS</p>
            <h2 id="prediction-tools-title">What would you like to predict?</h2>
          </div>
        </div>
        <div className="tool-grid">
          <article className="tool-card">
            <span className="tool-card-icon"><Activity size={21} /></span>
            <h3>Demand forecast</h3>
            <p>Submit historical daily sales observations to forecast up to seven days.</p>
            <button className="text-button" onClick={() => onNavigate("Demand Forecast")}>
              Open forecast form <span aria-hidden="true">→</span>
            </button>
          </article>
          <article className="tool-card">
            <span className="tool-card-icon tool-card-icon-warm"><CircleHelp size={21} /></span>
            <h3>Expiry-risk prediction</h3>
            <p>Score snapshot-time batch features against the model’s supplied simulated label.</p>
            <button className="text-button" onClick={() => onNavigate("Expiry Risk")}>
              Open risk form <span aria-hidden="true">→</span>
            </button>
          </article>
        </div>
      </section>

      <section className="prediction-cards" aria-labelledby="data-tools-title">
        <div className="section-heading">
          <div>
            <p className="eyebrow">DATABASE WORKSPACES</p>
            <h2 id="data-tools-title">Browse connected records</h2>
          </div>
        </div>
        <div className="tool-grid">
          <article className="tool-card">
            <span className="tool-card-icon"><Activity size={21} /></span>
            <h3>Products</h3>
            <p>Load and manage product records returned by the backend API.</p>
            <button className="text-button" onClick={() => onNavigate("Products")}>
              Open products <span aria-hidden="true">→</span>
            </button>
          </article>
          <article className="tool-card">
            <span className="tool-card-icon tool-card-icon-warm"><Activity size={21} /></span>
            <h3>Inventory</h3>
            <p>Review stored batches and transaction history without inferring stock changes.</p>
            <button className="text-button" onClick={() => onNavigate("Inventory")}>
              Open inventory <span aria-hidden="true">→</span>
            </button>
          </article>
        </div>
      </section>

      <p className="dashboard-disclaimer">
        Live counts come from the operational API. Model artifact availability and loading status do not indicate model accuracy; see Model Metrics for saved evaluation results.
      </p>
    </div>
  );
}

function OverviewCard({
  label,
  metric,
  loading,
  icon,
  tone,
  note,
  onClick,
  suffix = "",
}: {
  label: string;
  metric: { value: number | null; error: string | null };
  loading: boolean;
  icon: React.ReactNode;
  tone: string;
  note?: string;
  onClick?: () => void;
  suffix?: string;
}) {
  return (
    <article className={`overview-card${onClick ? " overview-card-action" : ""}`} onClick={onClick} onKeyDown={onClick ? (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onClick(); } } : undefined} role={onClick ? "button" : undefined} tabIndex={onClick ? 0 : undefined}>
      <span className={`overview-icon overview-icon-${tone}`}>{icon}</span>
      <div className="overview-card-copy"><span>{label}</span><strong>{loading ? "…" : metric.value === null ? "—" : `${metric.value.toLocaleString(undefined, { maximumFractionDigits: 2 })}${suffix}`}</strong>
        {note && <small>{note}</small>}
        {metric.error && !loading && <small className="overview-error" title={metric.error}>API data unavailable</small>}
      </div>
    </article>
  );
}

function ModelCard({
  title,
  status,
  loading,
  error,
}: {
  title: string;
  status: { artifact_available: boolean; loaded: boolean } | undefined;
  loading: boolean;
  error: string | null;
}) {
  return (
    <article className="status-card">
      <span className={`status-icon ${status?.artifact_available ? "status-ok" : "status-neutral"}`}>
        {status?.artifact_available ? <CheckCircle2 size={20} /> : <Activity size={20} />}
      </span>
      <div>
        <p className="status-label">{title}</p>
        <strong>{loading ? "Checking…" : statusLabel(status)}</strong>
        {error && !status && <p className="status-detail" role="status">{error}</p>}
        {status && !status.artifact_available && (
          <p className="status-detail">Prediction requests require the model artifact.</p>
        )}
      </div>
    </article>
  );
}
