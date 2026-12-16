import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Datasets from "../pages/Datasets";
import MainLayout from "../layouts/MainLayout";

const mocked = vi.hoisted(() => ({
  listDatasets: vi.fn(),
  getDatasetPage: vi.fn(),
}));

vi.mock("../services/datasets", () => ({
  listDatasets: mocked.listDatasets,
  getDatasetPage: mocked.getDatasetPage,
}));

vi.mock("../pages/Dashboard", () => ({ default: () => <div>Home content</div> }));
vi.mock("../pages/DemandForecast", () => ({ default: () => <div>Forecast content</div> }));
vi.mock("../pages/ExpiryRisk", () => ({ default: () => <div>Risk content</div> }));
vi.mock("../pages/Inventory", () => ({ default: () => <div>Inventory content</div> }));
vi.mock("../pages/Products", () => ({ default: () => <div>Products content</div> }));
vi.mock("../pages/EDAAnalytics", () => ({ default: () => <div>Analytics content</div> }));
vi.mock("../pages/SalesHistory", () => ({ default: () => <div>Sales content</div> }));
vi.mock("../pages/Recommendations", () => ({ default: () => <div>Recommendations content</div> }));
vi.mock("../pages/WasteReports", () => ({ default: () => <div>Waste reports content</div> }));
vi.mock("../pages/ModelMetrics", () => ({ default: () => <div>Model metrics content</div> }));
vi.mock("../pages/Settings", () => ({ default: () => <div>Settings content</div> }));
vi.mock("../pages/WorkspacePage", () => ({ default: () => <div>Workspace content</div> }));
vi.mock("../contexts/AuthContext", () => ({
  useAuth: () => ({
    status: "authenticated",
    user: { user_id: 1, username: "test-user" },
    error: null,
    login: vi.fn(),
    logout: vi.fn(),
  }),
}));

const catalog = {
  datasets: [
    { name: "products", description: "Product dataset", file: "products.csv" },
    { name: "inventory", description: "Inventory dataset", file: "inventory_batches.csv" },
  ],
};

function productPage(search = "") {
  const items = search
    ? [{ product_id: 1001, product_name: "Milk 500ml", category: "Dairy" }]
    : [
        { product_id: 1001, product_name: "Milk 500ml", category: "Dairy" },
        { product_id: 1002, product_name: "Yogurt Cup", category: null },
      ];
  return {
    dataset: "products" as const,
    columns: ["product_id", "product_name", "category"],
    total: search ? 1 : 10,
    page: 1,
    page_size: 10,
    items,
  };
}

function inventoryPage(page = 1, search = "") {
  return {
    dataset: "inventory" as const,
    columns: ["batch_id", "product_id", "category"],
    total: search ? 3 : 2000,
    page,
    page_size: 25,
    items: [{
      batch_id: page === 1 ? 5001 : 5026,
      product_id: 1006,
      category: search ? "Dairy" : null,
    }],
  };
}

afterEach(() => cleanup());
beforeEach(() => {
  vi.resetAllMocks();
  mocked.listDatasets.mockResolvedValue(catalog);
  mocked.getDatasetPage.mockImplementation((dataset, page, _size, search) =>
    Promise.resolve(dataset === "products" ? productPage(search) : inventoryPage(page, search)),
  );
});

describe("datasets page", () => {
  it("loads the products CSV summary, rows, columns, and null values", async () => {
    render(<Datasets />);

    expect(await screen.findByText("Milk 500ml")).toBeTruthy();
    expect(screen.getByText("10")).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "product name" })).toBeTruthy();
    expect(screen.getByText("—")).toBeTruthy();
    expect(mocked.getDatasetPage).toHaveBeenCalledWith(
      "products",
      1,
      10,
      "",
      expect.any(AbortSignal),
    );
  });

  it("switches datasets, searches, and paginates without loading the full CSV", async () => {
    render(<Datasets />);
    await screen.findByText("Milk 500ml");

    fireEvent.change(screen.getByRole("combobox", { name: "Select dataset" }), {
      target: { value: "inventory" },
    });
    expect(await screen.findByText("2,000")).toBeTruthy();
    expect(mocked.getDatasetPage).toHaveBeenLastCalledWith(
      "inventory",
      1,
      25,
      "",
      expect.any(AbortSignal),
    );

    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => {
      expect(mocked.getDatasetPage).toHaveBeenLastCalledWith(
        "inventory",
        2,
        25,
        "",
        expect.any(AbortSignal),
      );
    });
    expect(await screen.findByText("5026")).toBeTruthy();

    fireEvent.change(screen.getByRole("searchbox", { name: "Search dataset text fields" }), {
      target: { value: "Dairy" },
    });
    await waitFor(() => {
      expect(mocked.getDatasetPage).toHaveBeenLastCalledWith(
        "inventory",
        1,
        25,
        "Dairy",
        expect.any(AbortSignal),
      );
    }, { timeout: 2000 });
    expect(await screen.findAllByText("3")).toHaveLength(2);

    fireEvent.change(screen.getByRole("combobox", { name: "Select dataset" }), {
      target: { value: "products" },
    });
    await waitFor(() => {
      expect(mocked.getDatasetPage).toHaveBeenLastCalledWith(
        "products",
        1,
        10,
        "",
        expect.any(AbortSignal),
      );
    });
  });

  it("shows a useful error and retries a failed dataset request", async () => {
    mocked.getDatasetPage.mockRejectedValueOnce(new Error("Backend unavailable"));
    render(<Datasets />);

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByText("Backend unavailable")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Milk 500ml")).toBeTruthy();
  });
});

describe("datasets navigation", () => {
  it("opens Datasets from the sidebar and preserves existing page links", async () => {
    render(<MainLayout />);
    expect(screen.getByText("Home content")).toBeTruthy();
    for (const label of [
      "Dashboard",
      "Products",
      "Inventory",
      "Sales History",
      "Demand Forecast",
      "Expiry Risk",
      "Recommendations",
      "Waste Reports",
      "EDA & Analytics",
      "Datasets",
      "Model Metrics",
      "Settings",
    ]) {
      expect(screen.getByRole("button", { name: label })).toBeTruthy();
    }

    fireEvent.click(screen.getByRole("button", { name: "EDA & Analytics" }));
    expect(await screen.findByText("Analytics content")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Datasets" }));

    expect(await screen.findByRole("heading", { name: "CSV Datasets" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Products" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Inventory" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Demand Forecast" }));
    expect(screen.getByText("Forecast content")).toBeTruthy();
  });

  it("opens every existing sidebar route", async () => {
    render(<MainLayout />);
    const routes = [
      { label: "Dashboard", content: "Home content" },
      { label: "Products", content: "Products content" },
      { label: "Inventory", content: "Inventory content" },
      { label: "Sales History", content: "Sales content" },
      { label: "Demand Forecast", content: "Forecast content" },
      { label: "Expiry Risk", content: "Risk content" },
      { label: "Recommendations", content: "Recommendations content" },
      { label: "Waste Reports", content: "Waste reports content" },
      { label: "EDA & Analytics", content: "Analytics content" },
      { label: "Datasets", content: "CSV Datasets" },
      { label: "Model Metrics", content: "Model metrics content" },
      { label: "Settings", content: "Settings content" },
    ];

    for (const route of routes) {
      fireEvent.click(screen.getByRole("button", { name: route.label }));
      expect(await screen.findByText(route.content)).toBeTruthy();
    }
  });
});
