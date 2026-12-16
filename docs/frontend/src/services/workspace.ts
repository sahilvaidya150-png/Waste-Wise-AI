import { requestJson } from "./api";

export type Recommendation = {
  batch_id: number;
  product_id: number;
  product_name: string;
  category: string;
  expiry_date: string;
  days_to_expiry: number;
  quantity_remaining: string;
  priority: "expired" | "expiring";
};

export type RecommendationResponse = {
  generated_at: string;
  basis: string;
  days: number;
  total: number;
  items: Recommendation[];
};

export type WasteSummary = {
  days: number;
  total_records: number;
  total_quantity: string | number;
  daily: Array<{
    date: string;
    record_count: number;
    quantity: string | number;
  }>;
};

export type InventoryActivity = {
  days: number;
  total: number;
  daily: Array<{
    date: string;
    receipt: number;
    sale: number;
    adjustment: number;
    waste: number;
  }>;
};

export type RegressionScore = {
  mae: number;
  rmse: number;
  evaluated_rows: number;
};

export type DemandEvaluation = {
  target: string;
  forecast_horizon_days: number;
  validation: { baseline: RegressionScore; model: RegressionScore };
  test: { baseline: RegressionScore; model: RegressionScore };
  limitations: string[];
};

export type ClassificationScore = {
  precision: number;
  recall: number;
  f1: number;
  roc_auc: number;
  rows: number;
};

export type ExpiryEvaluation = {
  validation: { baseline: ClassificationScore; model: ClassificationScore };
  test: { baseline: ClassificationScore; model: ClassificationScore };
  features: { included: string[]; excluded: string[] };
  limitations: string[];
};

export type ModelMetrics = {
  models: {
    demand_forecast: DemandEvaluation;
    expiry_risk: ExpiryEvaluation;
  };
};

export function getRecommendations(days = 7): Promise<RecommendationResponse> {
  return requestJson<RecommendationResponse>(
    `/api/v1/recommendations?days=${days}&limit=50`,
  );
}

export function getWasteSummary(days = 90): Promise<WasteSummary> {
  return requestJson<WasteSummary>(`/api/v1/waste/summary?days=${days}`);
}

export function getInventoryActivity(days = 30): Promise<InventoryActivity> {
  return requestJson<InventoryActivity>(`/api/v1/inventory/activity?days=${days}`);
}

export function getModelMetrics(): Promise<ModelMetrics> {
  return requestJson<ModelMetrics>("/api/v1/model-metrics");
}
