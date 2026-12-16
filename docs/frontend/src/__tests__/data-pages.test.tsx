import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../services/api";
import Inventory from "../pages/Inventory";
import Products from "../pages/Products";

const mocked = vi.hoisted(() => ({
  listProducts: vi.fn(),
  createProduct: vi.fn(),
  updateProduct: vi.fn(),
  deleteProduct: vi.fn(),
  listBatches: vi.fn(),
  createBatch: vi.fn(),
  createStockPosting: vi.fn(),
  updateBatch: vi.fn(),
  listTransactions: vi.fn(),
}));

vi.mock("../services/products", () => ({
  SUPPORTED_DEMAND_PRODUCT_IDS: [1001, 1002],
  listProducts: mocked.listProducts,
  createProduct: mocked.createProduct,
  updateProduct: mocked.updateProduct,
  deleteProduct: mocked.deleteProduct,
}));

vi.mock("../services/inventory", () => ({
  listBatches: mocked.listBatches,
  createBatch: mocked.createBatch,
  createStockPosting: mocked.createStockPosting,
  updateBatch: mocked.updateBatch,
  listTransactions: mocked.listTransactions,
}));

afterEach(() => cleanup());
beforeEach(() => vi.resetAllMocks());

const product = {
  product_id: 101,
  product_name: "Apples",
  category: "Produce",
  shelf_life_days: 5,
  selling_price: "2.50",
  unit_cost: "1.25",
  created_at: "2026-10-01T00:00:00Z",
  updated_at: "2026-10-01T00:00:00Z",
};

const batch = {
  batch_id: 21,
  product_id: 101,
  received_at: "2026-10-01",
  expiry_date: "2026-10-06",
  initial_quantity: "10.000",
  quantity_remaining: "8.000",
  created_at: "2026-10-01T00:00:00Z",
  updated_at: "2026-10-01T00:00:00Z",
};

function productPage(items: typeof product[] = [product]) {
  return { items, total: items.length, limit: 20, offset: 0 };
}

function batchPage(items: typeof batch[] = [batch]) {
  return { items, total: items.length, limit: 20, offset: 0 };
}

function transactionPage() {
  return {
    items: [{
      transaction_id: 9,
      product_id: 101,
      batch_id: 21,
      transaction_type: "sale" as const,
      quantity_delta: "-1.000",
      transaction_at: "2026-10-02T12:00:00Z",
      reason: "Recorded sale",
      notes: null,
    }],
    total: 1,
    limit: 20,
    offset: 0,
  };
}

describe("products page", () => {
  it("loads and displays actual product data and pagination totals", async () => {
    mocked.listProducts.mockResolvedValue(productPage());
    render(<Products />);

    expect(await screen.findByText("Apples")).toBeTruthy();
    expect(screen.getByText(/1 product reported by the API/)).toBeTruthy();
    expect(mocked.listProducts).toHaveBeenCalledWith(20, 0);
  });

  it("searches products through the API and resets to the first result page", async () => {
    mocked.listProducts.mockResolvedValue(productPage());
    render(<Products />);
    await screen.findByText("Apples");

    fireEvent.change(screen.getByRole("searchbox", { name: "Search products" }), {
      target: { value: "  produce  " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));

    await waitFor(() => expect(mocked.listProducts).toHaveBeenLastCalledWith(20, 0, "produce"));
  });

  it("shows an empty state without inserting example records", async () => {
    mocked.listProducts.mockResolvedValue(productPage([]));
    render(<Products />);

    expect(await screen.findByText("No products have been returned by the API.")).toBeTruthy();
    expect(mocked.createProduct).not.toHaveBeenCalled();
  });

  it("shows load errors and retries the request", async () => {
    mocked.listProducts.mockRejectedValueOnce(new Error("API unavailable"))
      .mockResolvedValueOnce(productPage());
    render(<Products />);

    expect(await screen.findByText("API unavailable")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Apples")).toBeTruthy();
    expect(mocked.listProducts).toHaveBeenCalledTimes(2);
  });

  it("creates a product and refreshes the list", async () => {
    mocked.listProducts.mockResolvedValue(productPage([]));
    mocked.createProduct.mockResolvedValue(product);
    render(<Products />);
    await screen.findByText("No products have been returned by the API.");

    fireEvent.change(screen.getByLabelText(/Product ID/), { target: { value: "101" } });
    fireEvent.change(screen.getByLabelText(/Product name/), { target: { value: "Apples" } });
    fireEvent.change(screen.getByLabelText(/Category/), { target: { value: "Produce" } });
    fireEvent.change(screen.getByLabelText(/Shelf life/), { target: { value: "5" } });
    fireEvent.change(screen.getByLabelText(/Selling price/), { target: { value: "2.50" } });
    fireEvent.change(screen.getByLabelText(/Unit cost/), { target: { value: "1.25" } });
    fireEvent.click(screen.getByRole("button", { name: "Create product" }));

    await waitFor(() => expect(mocked.createProduct).toHaveBeenCalledWith({
      product_id: 101,
      product_name: "Apples",
      category: "Produce",
      shelf_life_days: 5,
      selling_price: "2.50",
      unit_cost: "1.25",
    }));
    expect(mocked.listProducts).toHaveBeenCalledTimes(2);
  });

  it("edits an existing product through PATCH", async () => {
    mocked.listProducts.mockResolvedValue(productPage());
    mocked.updateProduct.mockResolvedValue({ ...product, category: "Fruit" });
    render(<Products />);
    await screen.findByText("Apples");
    fireEvent.click(screen.getByRole("button", { name: "Edit Apples" }));
    fireEvent.change(screen.getByLabelText(/Category/), { target: { value: "Fruit" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(mocked.updateProduct).toHaveBeenCalledWith(101, {
      product_name: "Apples",
      category: "Fruit",
      shelf_life_days: 5,
      selling_price: "2.50",
      unit_cost: "1.25",
    }));
  });

  it("preserves form data and shows API conflict and validation errors", async () => {
    mocked.listProducts.mockResolvedValue(productPage([]));
    mocked.createProduct.mockRejectedValueOnce(Object.assign(new Error("Product ID already exists."), { status: 409 }))
      .mockRejectedValueOnce(new Error("selling_price: ensure this value is greater than or equal to 0"));
    render(<Products />);
    await screen.findByText("No products have been returned by the API.");

    const name = screen.getByLabelText(/Product name/) as HTMLInputElement;
    fireEvent.change(screen.getByLabelText(/Product ID/), { target: { value: "101" } });
    fireEvent.change(name, { target: { value: "Apples" } });
    fireEvent.change(screen.getByLabelText(/Category/), { target: { value: "Produce" } });
    fireEvent.change(screen.getByLabelText(/Shelf life/), { target: { value: "5" } });
    fireEvent.change(screen.getByLabelText(/Selling price/), { target: { value: "2.50" } });
    fireEvent.change(screen.getByLabelText(/Unit cost/), { target: { value: "1.25" } });

    fireEvent.click(screen.getByRole("button", { name: "Create product" }));
    expect(await screen.findByText("Product ID already exists.")).toBeTruthy();
    expect(name.value).toBe("Apples");

    fireEvent.click(screen.getByRole("button", { name: "Create product" }));
    expect(await screen.findByText(/selling_price: ensure this value/)).toBeTruthy();
    expect(name.value).toBe("Apples");
  });

  it("deletes products only after confirmation and keeps records on conflicts", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    mocked.listProducts.mockResolvedValue(productPage());
    mocked.deleteProduct.mockRejectedValueOnce(
      new ApiError("Product cannot be deleted while records reference it.", 409),
    );
    render(<Products />);
    await screen.findByText("Apples");

    fireEvent.click(screen.getByRole("button", { name: "Delete Apples" }));
    expect(await screen.findByText(/Product cannot be deleted while records reference it/)).toBeTruthy();
    expect(screen.getByText("Apples")).toBeTruthy();
    expect(mocked.deleteProduct).toHaveBeenCalledWith(101);

    mocked.deleteProduct.mockResolvedValueOnce(undefined);
    mocked.listProducts.mockResolvedValue(productPage([]));
    fireEvent.click(screen.getByRole("button", { name: "Delete Apples" }));
    expect(await screen.findByText("No products have been returned by the API.")).toBeTruthy();
    expect(confirm).toHaveBeenCalledTimes(2);
  });
});

describe("inventory page", () => {
  it("loads real batch and transaction data and explains transaction behavior", async () => {
    mocked.listBatches.mockResolvedValue(batchPage());
    mocked.listTransactions.mockResolvedValue(transactionPage());
    render(<Inventory />);

    expect((await screen.findAllByText("21")).length).toBeGreaterThan(0);
    expect(await screen.findByText("Recorded sale")).toBeTruthy();
    expect(screen.getByText(/combines stock-posted and legacy ledger-only entries/)).toBeTruthy();
    expect(mocked.listBatches).toHaveBeenCalledWith({}, 20, 0);
    expect(mocked.listTransactions).toHaveBeenCalledWith({}, 20, 0);
  });

  it("shows independent batch and transaction errors with retry actions", async () => {
    mocked.listBatches.mockRejectedValueOnce(new Error("Batch API unavailable"))
      .mockResolvedValueOnce(batchPage());
    mocked.listTransactions.mockRejectedValueOnce(new Error("Transaction API unavailable"))
      .mockResolvedValueOnce(transactionPage());
    render(<Inventory />);

    expect(await screen.findByText("Batch API unavailable")).toBeTruthy();
    expect(await screen.findByText("Transaction API unavailable")).toBeTruthy();
    const retries = screen.getAllByRole("button", { name: "Retry" });
    fireEvent.click(retries[0]);
    fireEvent.click(retries[1]);
    expect(await screen.findByText("Recorded sale")).toBeTruthy();
    await waitFor(() => expect(mocked.listBatches).toHaveBeenCalledTimes(2));
    expect(mocked.listTransactions).toHaveBeenCalledTimes(2);
  });

  it("records a receipt and displays the server-created batch", async () => {
    mocked.listBatches.mockResolvedValue(batchPage([]));
    mocked.listTransactions.mockResolvedValue({ items: [], total: 0, limit: 20, offset: 0 });
    mocked.createStockPosting.mockResolvedValue({
      transaction: transactionPage().items[0],
      batch,
      quantity_before: null,
      quantity_after: "8.000",
      waste_record: null,
    });
    render(<Inventory />);
    await screen.findByText("No batches have been returned for these filters.");

    fireEvent.change(screen.getAllByLabelText(/Product ID/)[0], { target: { value: "101" } });
    fireEvent.change(screen.getByLabelText(/Received quantity/), { target: { value: "8.000" } });
    fireEvent.change(screen.getByLabelText(/Received date/), { target: { value: "2026-10-01" } });
    fireEvent.change(screen.getByLabelText(/Expiry date/), { target: { value: "2026-10-06" } });
    fireEvent.click(screen.getByRole("button", { name: "Record receipt" }));

    await waitFor(() => expect(mocked.createStockPosting).toHaveBeenCalledWith({
      transaction_type: "receipt",
      product_id: 101,
      received_at: "2026-10-01",
      expiry_date: "2026-10-06",
      quantity_delta: "8.000",
    }, expect.any(String)));
    expect((await screen.findByRole("status")).textContent).toMatch(/Receipt recorded/);
  });

  it("validates receipt quantity and preserves form values after API failure", async () => {
    mocked.listBatches.mockResolvedValue(batchPage([]));
    mocked.listTransactions.mockResolvedValue({ items: [], total: 0, limit: 20, offset: 0 });
    mocked.createStockPosting.mockRejectedValue(new Error("Product not found."));
    render(<Inventory />);
    await screen.findByText("No batches have been returned for these filters.");

    const quantity = screen.getByLabelText(/Received quantity/) as HTMLInputElement;
    fireEvent.change(screen.getAllByLabelText(/Product ID/)[0], { target: { value: "101" } });
    fireEvent.change(quantity, { target: { value: "0" } });
    fireEvent.change(screen.getByLabelText(/Received date/), { target: { value: "2026-10-01" } });
    fireEvent.change(screen.getByLabelText(/Expiry date/), { target: { value: "2026-10-06" } });
    fireEvent.click(screen.getByRole("button", { name: "Record receipt" }));
    expect((await screen.findByRole("alert")).textContent).toContain("must be positive");
    expect(mocked.createStockPosting).not.toHaveBeenCalled();

    fireEvent.change(quantity, { target: { value: "1.000" } });
    fireEvent.click(screen.getByRole("button", { name: "Record receipt" }));
    expect(await screen.findByText("Product not found.")).toBeTruthy();
    expect(quantity.value).toBe("1.000");
  });

  it("updates batch dates only and does not expose quantity editing", async () => {
    mocked.listBatches.mockResolvedValue(batchPage());
    mocked.listTransactions.mockResolvedValue({ items: [], total: 0, limit: 20, offset: 0 });
    mocked.updateBatch.mockResolvedValue({ ...batch, expiry_date: "2026-10-08" });
    render(<Inventory />);
    await screen.findAllByText("21");
    fireEvent.click(screen.getByRole("button", { name: "Edit batch 21 dates" }));
    expect(screen.queryByLabelText(/Received quantity/)).toBeNull();
    fireEvent.change(screen.getByLabelText(/Expiry date/), { target: { value: "2026-10-08" } });
    fireEvent.click(screen.getByRole("button", { name: "Save date changes" }));

    await waitFor(() => expect(mocked.updateBatch).toHaveBeenCalledWith(21, {
      received_at: "2026-10-01",
      expiry_date: "2026-10-08",
    }));
  });

  it("posts sales with a negative delta and displays returned balances", async () => {
    mocked.listBatches.mockResolvedValue(batchPage());
    mocked.listTransactions.mockResolvedValue(transactionPage());
    mocked.createStockPosting.mockResolvedValue({
      transaction: transactionPage().items[0],
      batch: { ...batch, quantity_remaining: "6.000" },
      quantity_before: "8.000",
      quantity_after: "6.000",
      waste_record: null,
    });
    render(<Inventory />);
    await screen.findByText("Recorded sale");

    fireEvent.change(screen.getByLabelText("Posting product ID *"), { target: { value: "101" } });
    fireEvent.change(screen.getByLabelText(/Batch ID/), { target: { value: "21" } });
    fireEvent.change(screen.getByLabelText(/^Quantity \*/), { target: { value: "2.000" } });
    fireEvent.click(screen.getByRole("button", { name: "Post stock movement" }));

    await waitFor(() => expect(mocked.createStockPosting).toHaveBeenCalledWith(
      expect.objectContaining({
        transaction_type: "sale",
        product_id: 101,
        batch_id: 21,
        quantity_delta: "-2.000",
      }),
      expect.any(String),
    ));
    expect((await screen.findByRole("status")).textContent).toMatch(/8.000 -> 6.000/);
  });

  it("reuses the idempotency key when retrying an unchanged failed posting", async () => {
    mocked.listBatches.mockResolvedValue(batchPage());
    mocked.listTransactions.mockResolvedValue(transactionPage());
    mocked.createStockPosting.mockRejectedValueOnce(new ApiError("Insufficient batch quantity.", 409))
      .mockResolvedValueOnce({
        transaction: transactionPage().items[0],
        batch: { ...batch, quantity_remaining: "6.000" },
        quantity_before: "8.000",
        quantity_after: "6.000",
        waste_record: null,
      });
    render(<Inventory />);
    await screen.findByText("Recorded sale");

    fireEvent.change(screen.getByLabelText("Posting product ID *"), { target: { value: "101" } });
    fireEvent.change(screen.getByLabelText(/Batch ID/), { target: { value: "21" } });
    fireEvent.change(screen.getByLabelText(/^Quantity \*/), { target: { value: "2.000" } });
    const submit = screen.getByRole("button", { name: "Post stock movement" });
    fireEvent.click(submit);
    expect(await screen.findByText(/Insufficient batch quantity/)).toBeTruthy();
    fireEvent.click(submit);

    await waitFor(() => expect(mocked.createStockPosting).toHaveBeenCalledTimes(2));
    expect(mocked.createStockPosting.mock.calls[0][1]).toBe(
      mocked.createStockPosting.mock.calls[1][1],
    );
  });

  it("requires explicit confirmation before posting operational waste", async () => {
    mocked.listBatches.mockResolvedValue(batchPage());
    mocked.listTransactions.mockResolvedValue(transactionPage());
    render(<Inventory />);
    await screen.findByText("Recorded sale");

    fireEvent.change(screen.getByLabelText("Operation"), { target: { value: "waste" } });
    fireEvent.change(screen.getByLabelText("Posting product ID *"), { target: { value: "101" } });
    fireEvent.change(screen.getByLabelText(/Batch ID/), { target: { value: "21" } });
    fireEvent.change(screen.getByLabelText(/^Quantity \*/), { target: { value: "1.000" } });
    fireEvent.change(screen.getByLabelText(/Reason/), { target: { value: "Confirmed spoilage" } });
    fireEvent.click(screen.getByRole("button", { name: "Post stock movement" }));

    expect(await screen.findByText(/Confirm that this is actual operational waste/)).toBeTruthy();
    expect(mocked.createStockPosting).not.toHaveBeenCalled();
    fireEvent.click(screen.getByLabelText(/I confirm this is actual operational waste/));
    mocked.createStockPosting.mockResolvedValue({
      transaction: { ...transactionPage().items[0], transaction_type: "waste" },
      batch: { ...batch, quantity_remaining: "7.000" },
      quantity_before: "8.000",
      quantity_after: "7.000",
      waste_record: {
        waste_record_id: 2,
        product_id: 101,
        batch_id: 21,
        quantity: "1.000",
        recorded_at: "2026-10-02T12:00:00Z",
        reason: "Confirmed spoilage",
        inventory_transaction_id: 10,
      },
    });
    fireEvent.click(screen.getByRole("button", { name: "Post stock movement" }));
    await waitFor(() => expect(mocked.createStockPosting).toHaveBeenCalledWith(
      expect.objectContaining({
        transaction_type: "waste",
        quantity_delta: "-1.000",
      }),
      expect.any(String),
    ));
  });
});
