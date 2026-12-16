import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Login from "../pages/Login";
import ModelMetrics from "../pages/ModelMetrics";
import Recommendations from "../pages/Recommendations";
import SalesHistory from "../pages/SalesHistory";
import Settings from "../pages/Settings";
import WasteReports from "../pages/WasteReports";

const mocked = vi.hoisted(() => ({
  getRecommendations: vi.fn(),
  getWasteSummary: vi.fn(),
  getModelMetrics: vi.fn(),
  getAccountProfile: vi.fn(),
  requestAccountEmailVerification: vi.fn(),
  listProducts: vi.fn(),
  listTransactions: vi.fn(),
  login: vi.fn(),
}));

vi.mock("../contexts/AuthContext", () => ({
  useAuth: () => ({
    status: "unauthenticated",
    user: null,
    error: null,
    login: mocked.login,
    logout: vi.fn(),
  }),
}));

vi.mock("../services/workspace", () => ({
  getRecommendations: mocked.getRecommendations,
  getWasteSummary: mocked.getWasteSummary,
  getModelMetrics: mocked.getModelMetrics,
}));

vi.mock("../services/products", () => ({
  listProducts: mocked.listProducts,
}));

vi.mock("../services/inventory", () => ({
  listTransactions: mocked.listTransactions,
}));

vi.mock("../services/auth", () => ({
  getAccountProfile: mocked.getAccountProfile,
  requestAccountEmailVerification: mocked.requestAccountEmailVerification,
}));

afterEach(() => cleanup());
beforeEach(() => {
  vi.resetAllMocks();
  mocked.getRecommendations.mockResolvedValue({
    generated_at: "2026-10-27T00:00:00Z",
    basis: "rule_based_expiry_date_and_remaining_quantity",
    days: 7,
    total: 1,
    items: [{
      batch_id: 7,
      product_id: 101,
      product_name: "Fresh greens",
      category: "Produce",
      expiry_date: "2026-10-30",
      days_to_expiry: 3,
      quantity_remaining: "4.000",
      priority: "expiring",
    }],
  });
  mocked.getWasteSummary.mockResolvedValue({ days: 90, total_records: 0, total_quantity: "0", daily: [] });
  mocked.getModelMetrics.mockResolvedValue({
    models: {
      demand_forecast: {
        target: "units_sold",
        forecast_horizon_days: 7,
        validation: { baseline: { mae: 5, rmse: 6 }, model: { mae: 3, rmse: 4 } },
        test: { baseline: { mae: 4, rmse: 5 }, model: { mae: 2, rmse: 3 } },
        limitations: ["Historical sales are only a proxy for demand."],
      },
      expiry_risk: {
        validation: { baseline: { precision: 0.6, recall: 1, f1: 0.7, roc_auc: 0.5 }, model: { precision: 0.8, recall: 1, f1: 0.9, roc_auc: 0.94 } },
        test: { baseline: { precision: 0.5, recall: 1, f1: 0.6, roc_auc: 0.5 }, model: { precision: 0.7, recall: 1, f1: 0.8, roc_auc: 0.97 } },
        features: { included: ["days_to_expiry"], excluded: ["waste_units_actual_simulated"] },
        limitations: ["The label describes a simulated outcome."],
      },
    },
  });
  mocked.listProducts.mockResolvedValue({ items: [], total: 0, limit: 100, offset: 0 });
  mocked.listTransactions.mockResolvedValue({
    items: [{
      transaction_id: 4,
      product_id: 101,
      batch_id: 7,
      transaction_type: "sale",
      quantity_delta: "-2.000",
      transaction_at: "2026-10-25T10:00:00Z",
      reason: "Recorded sale",
      notes: null,
    }],
    total: 1,
    limit: 20,
    offset: 0,
  });
  mocked.getAccountProfile.mockResolvedValue({
    full_name: null,
    email: null,
    email_verified: false,
  });
  mocked.requestAccountEmailVerification.mockResolvedValue({
    message: "If the address is eligible, instructions will be sent to that mailbox.",
  });
});

describe("connected workspace pages", () => {
  it("shows operational sales transactions, not revenue estimates", async () => {
    render(<SalesHistory />);
    expect(await screen.findByText("Recorded sale")).toBeTruthy();
    expect(screen.getByText("Units on this page")).toBeTruthy();
    expect(screen.getByText(/does not have a separate revenue/)).toBeTruthy();
    expect(mocked.listTransactions).toHaveBeenCalledWith({ transaction_type: "sale" }, 20, 0);
  });

  it("shows only API-sourced rule-based batch recommendations", async () => {
    render(<Recommendations />);
    expect(await screen.findByText("Fresh greens")).toBeTruthy();
    expect(screen.getByText("3 days left")).toBeTruthy();
    expect(screen.getByText(/not AI-generated advice/)).toBeTruthy();
  });

  it("labels the waste report as operational and handles empty data", async () => {
    render(<WasteReports />);
    expect(await screen.findByText("No confirmed operational waste records in this reporting period.")).toBeTruthy();
    expect(screen.getByText("Confirmed records · 90 days")).toBeTruthy();
    expect(mocked.getWasteSummary).toHaveBeenCalledWith(90);
  });

  it("renders saved model metrics and the simulated-label limitation", async () => {
    render(<ModelMetrics />);
    expect(await screen.findByText("Expiry-risk classifier")).toBeTruthy();
    expect(screen.getByText("97.0%")).toBeTruthy();
    expect(screen.getByText("The label describes a simulated outcome.")).toBeTruthy();
  });

  it("submits credentials to the auth provider without displaying the password", async () => {
    mocked.login.mockResolvedValue(undefined);
    render(<Login />);
    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "test-user" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "not-shown" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText("Sessions expire after the configured security timeout. Never share your password.")).toBeTruthy();
    expect(mocked.login).toHaveBeenCalledWith("test-user", "not-shown");
    expect((screen.getByLabelText("Password") as HTMLInputElement).type).toBe("password");
  });

  it("shows a clear credential error and blocks malformed usernames", async () => {
    render(<Login />);
    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "x" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "secret" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(mocked.login).not.toHaveBeenCalled();
  });

  it("shows account recovery setup and real workspace configuration", async () => {
    render(<Settings />);
    expect(screen.getByText("No user preferences are currently persisted")).toBeTruthy();
    expect(await screen.findByText("Account recovery email")).toBeTruthy();
    expect(screen.getByText(/Account recovery requires verified email/)).toBeTruthy();
  });
});
