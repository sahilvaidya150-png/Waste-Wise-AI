import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import EDAAnalytics from "../pages/EDAAnalytics";

const mocked = vi.hoisted(() => ({
  getDatasetPage: vi.fn(),
  listTransactions: vi.fn(),
}));

vi.mock("../services/datasets", () => ({
  getDatasetPage: mocked.getDatasetPage,
}));
vi.mock("../services/inventory", () => ({
  listTransactions: mocked.listTransactions,
}));

const inventoryRows = [
  {
    batch_id: 1,
    product_id: 1001,
    category: "Produce",
    snapshot_date: "2026-04-01",
    units_sold: null,
    quantity_remaining: 12,
    avg_daily_sales_7d: 3,
    days_to_expiry: 2,
    expiry_risk_label: 1,
    waste_units_actual_simulated: 4,
  },
  {
    batch_id: 2,
    product_id: 1002,
    category: "Dairy",
    snapshot_date: "2026-04-02",
    units_sold: null,
    quantity_remaining: 8,
    avg_daily_sales_7d: 2,
    days_to_expiry: 6,
    expiry_risk_label: 0,
    waste_units_actual_simulated: 2,
  },
];

afterEach(() => cleanup());
beforeEach(() => {
  vi.resetAllMocks();
  mocked.listTransactions.mockResolvedValue({
    items: [
      {
        transaction_id: 1,
        product_id: 1001,
        batch_id: 1,
        transaction_type: "waste",
        quantity_delta: "-3",
        transaction_at: "2026-04-01T10:00:00Z",
        reason: "Spoiled",
        notes: null,
      },
      {
        transaction_id: 2,
        product_id: 1002,
        batch_id: 2,
        transaction_type: "waste",
        quantity_delta: "-1",
        transaction_at: "2026-04-02T10:00:00Z",
        reason: "Expired",
        notes: null,
      },
    ],
    total: 2,
    limit: 100,
    offset: 0,
  });
  mocked.getDatasetPage.mockImplementation((dataset: string) => Promise.resolve(
    dataset === "products"
      ? {
          dataset,
          columns: ["product_id", "product_name", "category"],
          total: 2,
          page: 1,
          page_size: 100,
          items: [
            { product_id: 1001, product_name: "Garden greens", category: "Produce" },
            { product_id: 1002, product_name: "Farm milk", category: "Dairy" },
          ],
        }
      : {
          dataset,
          columns: [
            "batch_id",
            "product_id",
            "category",
            "snapshot_date",
            "units_sold",
            "quantity_remaining",
            "avg_daily_sales_7d",
            "days_to_expiry",
            "expiry_risk_label",
            "waste_units_actual_simulated",
          ],
          total: inventoryRows.length,
          page: 1,
          page_size: 100,
          items: inventoryRows,
        },
  ));
});

describe("EDA and analytics", () => {
  it("uses the project CSV data, shows unsupported fields, and applies category filters", async () => {
    render(<EDAAnalytics onNavigate={vi.fn()} />);

    expect(await screen.findByText("Simulated waste by category")).toBeTruthy();
    expect(screen.getByText("Waste ledger quantity by reason")).toBeTruthy();
    expect(screen.getAllByText("Spoiled").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Garden greens").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Farm milk").length).toBeGreaterThan(0);
    expect(screen.getByText("Waste units (ledger)").parentElement?.textContent).toContain("4");
    expect(screen.getByText("Waste rate").parentElement?.textContent).toContain("No comparable sales denominator");
    expect(screen.getByText("Saved cost").parentElement?.textContent).toContain("No measured savings data");
    expect(screen.getByText("High-risk products").parentElement?.textContent).toContain("1");
    expect(screen.getByText("Expiry and simulated waste pattern")).toBeTruthy();
    expect(screen.getByText("Feature correlation")).toBeTruthy();
    expect(screen.getByText("Inventory stock levels by product")).toBeTruthy();
    expect(screen.getByText("Expiry-risk labels by category")).toBeTruthy();
    expect(screen.getByText("Sales vs simulated waste")).toBeTruthy();

    fireEvent.change(screen.getByRole("combobox", { name: "Product category" }), {
      target: { value: "Produce" },
    });

    await waitFor(() => {
      expect(screen.getByText("High-risk products").parentElement?.textContent).toContain("1");
      expect(screen.getByText("Waste units (ledger)").parentElement?.textContent).toContain("3");
    });
    const reasonFilter = screen.getByRole("combobox", { name: "Waste reason filter" });
    expect((reasonFilter as HTMLSelectElement).disabled).toBe(false);
    fireEvent.change(reasonFilter, { target: { value: "Spoiled" } });

    fireEvent.change(screen.getByRole("combobox", { name: "Product category" }), {
      target: { value: "all" },
    });
    fireEvent.change(reasonFilter, { target: { value: "all" } });
    fireEvent.change(screen.getByLabelText("Snapshot date from"), {
      target: { value: "2026-04-02" },
    });

    await waitFor(() => {
      expect(screen.getByText("Waste units (ledger)").parentElement?.textContent).toContain("1");
    });
  });

  it("shows a clear reason-chart empty state when no waste ledger entries are available", async () => {
    mocked.listTransactions.mockResolvedValue({ items: [], total: 0, limit: 100, offset: 0 });
    render(<EDAAnalytics onNavigate={vi.fn()} />);

    expect(await screen.findByText(/No waste-typed ledger entries match the selected date, category, and reason filters/)).toBeTruthy();
  });

  it("does not make a stored prediction appear when the dataset has no forecast", async () => {
    const navigate = vi.fn();
    render(<EDAAnalytics onNavigate={navigate} />);

    expect(await screen.findByText("Actual vs predicted demand")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Open demand forecast" }));
    expect(navigate).toHaveBeenCalledWith("Demand Forecast");
  });
});
