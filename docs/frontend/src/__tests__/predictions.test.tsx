import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Dashboard from "../pages/Dashboard";
import DemandForecast from "../pages/DemandForecast";
import ExpiryRisk from "../pages/ExpiryRisk";

const mocked = vi.hoisted(() => ({
  demand: vi.fn(),
  expiry: vi.fn(),
  backend: vi.fn(),
  models: vi.fn(),
  products: vi.fn(),
  batches: vi.fn(),
  transactions: vi.fn(),
  waste: vi.fn(),
  activity: vi.fn(),
  recommendations: vi.fn(),
}));

vi.mock("../services/predictions", () => ({
  requestDemandPrediction: mocked.demand,
  requestExpiryRiskPrediction: mocked.expiry,
}));

vi.mock("../services/api", () => ({
  getBackendHealth: mocked.backend,
  getModelsHealth: mocked.models,
}));

vi.mock("../services/products", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../services/products")>()),
  listProducts: mocked.products,
}));

vi.mock("../services/inventory", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../services/inventory")>()),
  listBatches: mocked.batches,
  listTransactions: mocked.transactions,
}));

vi.mock("../services/workspace", () => ({
  getWasteSummary: mocked.waste,
  getInventoryActivity: mocked.activity,
  getRecommendations: mocked.recommendations,
}));

afterEach(() => cleanup());

beforeEach(() => {
  vi.clearAllMocks();
  mocked.products.mockResolvedValue({ items: [], total: 0, limit: 1, offset: 0 });
  mocked.batches.mockResolvedValue({ items: [], total: 0, limit: 1, offset: 0 });
  mocked.transactions.mockResolvedValue({ items: [], total: 0, limit: 1, offset: 0 });
  mocked.waste.mockResolvedValue({ total_quantity: "0", total_records: 0, daily: [], days: 30 });
  mocked.activity.mockResolvedValue({ days: 30, total: 0, daily: [] });
  mocked.recommendations.mockResolvedValue({
    generated_at: "2026-10-27T00:00:00Z",
    basis: "rule_based_expiry_date_and_remaining_quantity",
    days: 7,
    total: 0,
    items: [],
  });
});

function makeHistory() {
  return Array.from({ length: 28 }, (_, index) => ({
    product_id: 1001,
    date: new Date(Date.UTC(2026, 0, index + 1)).toISOString().slice(0, 10),
    units_sold: index + 1,
    stockout_flag: 0,
  }));
}

describe("dashboard status", () => {
  it("shows backend and unavailable model-artifact status without invented metrics", async () => {
    mocked.backend.mockResolvedValue({ status: "healthy" });
    mocked.models.mockResolvedValue({
      status: "healthy",
      models: {
        demand_forecast: { artifact_available: false, loaded: false },
        expiry_risk: { artifact_available: false, loaded: false },
      },
    });
    render(<Dashboard onNavigate={vi.fn()} />);

    expect(await screen.findByText("Connected")).toBeTruthy();
    expect(screen.getAllByText("Artifact unavailable")).toHaveLength(2);
    expect(screen.getByText(/do not indicate model accuracy/)).toBeTruthy();
    expect(screen.queryByText("28.4%")).toBeNull();
  });

  it("shows an unavailable state and retry guidance when the API cannot be reached", async () => {
    mocked.backend.mockRejectedValue(new Error("Connection refused"));
    mocked.models.mockRejectedValue(new Error("Connection refused"));
    render(<Dashboard onNavigate={vi.fn()} />);

    expect(await screen.findByText("Could not check all service statuses.")).toBeTruthy();
    expect(screen.getAllByText(/Connection refused/).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Refresh data" })).toBeTruthy();
  });

  it("shows the four headline inventory KPIs and leaves waste reduction unavailable without a baseline", async () => {
    const expiringDate = new Date();
    expiringDate.setDate(expiringDate.getDate() + 3);
    const laterDate = new Date();
    laterDate.setDate(laterDate.getDate() + 20);
    mocked.products.mockResolvedValue({
      items: [
        { product_id: 1, product_name: "Apples", unit_cost: "2.50" },
        { product_id: 2, product_name: "Milk", unit_cost: "10.00" },
      ],
      total: 2,
    });
    mocked.batches.mockResolvedValue({
      items: [
        { product_id: 1, quantity_remaining: "3", expiry_date: expiringDate.toISOString().slice(0, 10) },
        { product_id: 1, quantity_remaining: "8", expiry_date: laterDate.toISOString().slice(0, 10) },
        { product_id: 2, quantity_remaining: "2", expiry_date: laterDate.toISOString().slice(0, 10) },
      ],
      total: 3,
    });
    mocked.waste.mockResolvedValue({ total_quantity: "4.5", total_records: 2, daily: [], days: 30 });
    render(<Dashboard onNavigate={vi.fn()} />);

    expect(await screen.findByText("47.5")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "WasteWise AI – Smart Food Waste Management" })).toBeTruthy();
    expect(screen.getByText("Total products").parentElement?.textContent).toContain("2");
    expect(screen.getByText("Inventory value").parentElement?.textContent).toContain("47.5");
    expect(screen.getByText("Expiring items").parentElement?.textContent).toContain("1");
    expect(screen.getByText("Waste reduced").parentElement?.textContent).toContain("no prior-period baseline");
    expect(screen.queryByText("Total inventory")).toBeNull();
    expect(screen.queryByText("Low stock items")).toBeNull();
  });

  it("calculates waste reduction from equal calendar periods in the live summary", async () => {
    const today = new Date();
    const daily = Array.from({ length: 30 }, (_, index) => {
      const daysAgo = 29 - index;
      const date = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate() - daysAgo));
      return {
        date: date.toISOString().slice(0, 10),
        record_count: 1,
        quantity: daysAgo >= 15 ? 2 : 1,
      };
    });
    mocked.waste.mockResolvedValue({ total_quantity: "45", total_records: 30, daily, days: 30 });
    render(<Dashboard onNavigate={vi.fn()} />);

    expect(await screen.findByText("Waste reduced")).toBeTruthy();
    expect(screen.getByText("50%")).toBeTruthy();
    expect(screen.getByText(/Confirmed waste quantity decreased by 50.0%/)).toBeTruthy();
  });
});

describe("demand forecast form", () => {
  it("renders an empty state and does not submit invalid history", () => {
    render(<DemandForecast onNavigate={vi.fn()} />);

    expect(screen.getByText("No forecast requested yet")).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Product ID/), { target: { value: "1001" } });
    fireEvent.change(screen.getByLabelText(/Historical observations/), {
      target: { value: "[]" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Request forecast" }));

    expect(screen.getByRole("alert").textContent).toContain("28 consecutive daily observations");
    expect(mocked.demand).not.toHaveBeenCalled();
  });

  it("renders the returned forecast dates and values", async () => {
    mocked.demand.mockResolvedValue({
      product_ids: [1001],
      predictions: [
        { product_id: 1001, date: "2026-01-29", predicted_units_sold: 12.5, forecast_step: 1 },
        { product_id: 1001, date: "2026-01-30", predicted_units_sold: 14, forecast_step: 2 },
      ],
      model: {
        model_name: "saved-model",
        target: "units_sold",
        horizon_days: 2,
        stockout_policy: "excluded",
      },
    });
    render(<DemandForecast onNavigate={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/Product ID/), { target: { value: "1001" } });
    fireEvent.change(screen.getByLabelText(/Forecast horizon/), { target: { value: "2" } });
    fireEvent.change(screen.getByLabelText(/Historical observations/), {
      target: { value: JSON.stringify(makeHistory()) },
    });
    fireEvent.click(screen.getByRole("button", { name: "Request forecast" }));

    expect(await screen.findByText("2026-01-29")).toBeTruthy();
    expect(screen.getByText("2026-01-30")).toBeTruthy();
    expect(screen.getByText("12.5")).toBeTruthy();
    expect(screen.getByText("14")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Actual sales & predicted demand" })).toBeTruthy();
    expect(screen.getByText(/Historical actuals and future predictions are shown as separate periods/)).toBeTruthy();
    expect(mocked.demand).toHaveBeenCalledWith({
      history: makeHistory(),
      product_ids: [1001],
      horizon_days: 2,
    });
  });

  it("shows loading feedback while waiting for the API", async () => {
    let finishRequest: ((value: unknown) => void) | undefined;
    mocked.demand.mockReturnValue(
      new Promise((resolve) => {
        finishRequest = resolve;
      }),
    );
    render(<DemandForecast onNavigate={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/Product ID/), { target: { value: "1001" } });
    fireEvent.change(screen.getByLabelText(/Historical observations/), {
      target: { value: JSON.stringify(makeHistory()) },
    });
    fireEvent.click(screen.getByRole("button", { name: "Request forecast" }));

    expect(screen.getByRole("status").textContent).toContain("Waiting for the backend");
    finishRequest?.({
      product_ids: [1001],
      predictions: [],
      model: { model_name: "saved-model", target: "units_sold", horizon_days: 7, stockout_policy: "" },
    });
    await waitFor(() => expect(screen.getByText("The API returned no forecast rows.")).toBeTruthy());
  });
});

describe("expiry-risk form", () => {
  it("rejects missing numeric values without submitting", () => {
    render(<ExpiryRisk onNavigate={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/Product ID/), { target: { value: "1001" } });
    fireEvent.change(screen.getByLabelText(/Category/), { target: { value: "Dairy" } });
    fireEvent.click(screen.getByRole("button", { name: "Request prediction" }));

    expect(screen.getByRole("alert").textContent).toContain("Days to expiry must be a valid number");
    expect(mocked.expiry).not.toHaveBeenCalled();
  });

  it("shows the API probability, threshold, and interpretation warning", async () => {
    const warning =
      "This prediction estimates the supplied simulated expiry_risk_label. It is not independently validated against real-world expiry outcomes.";
    mocked.expiry.mockResolvedValue({
      predicted_risk_class: 1,
      high_risk_probability: 0.73,
      decision_threshold: 0.6,
      interpretation: warning,
    });
    render(<ExpiryRisk onNavigate={vi.fn()} />);
    const numericValues = [
      ["Days to expiry", "4"],
      ["Initial quantity", "20"],
      ["Quantity remaining", "8"],
      ["Average daily sales (7 days)", "2"],
      ["Unit price", "3.5"],
      ["Unit cost", "1.8"],
      ["Discount (%)", "10"],
      ["Product ID", "1001"],
      ["Category", "Dairy"],
    ] as const;
    for (const [label, value] of numericValues) {
      fireEvent.change(screen.getByLabelText(label, { exact: false }), { target: { value } });
    }
    fireEvent.click(screen.getByRole("button", { name: "Request prediction" }));

    expect(await screen.findByText("73.0%")).toBeTruthy();
    expect(screen.getByText("60.0%")).toBeTruthy();
    expect(screen.getByText(warning)).toBeTruthy();
    expect(mocked.expiry).toHaveBeenCalledWith({
      days_to_expiry: 4,
      initial_quantity: 20,
      quantity_remaining: 8,
      avg_daily_sales_7d: 2,
      unit_price: 3.5,
      unit_cost: 1.8,
      discount_pct: 10,
      product_id: 1001,
      category: "Dairy",
    });
  });
});
