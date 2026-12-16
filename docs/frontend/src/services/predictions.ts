import { requestJson } from "./api";

export type DemandObservation = {
  product_id: number;
  date: string;
  units_sold: number;
  stockout_flag: 0 | 1;
};

export type DemandPredictionRequest = {
  history: DemandObservation[];
  product_ids: number[];
  horizon_days: number;
};

export type ForecastItem = {
  product_id: number;
  date: string;
  predicted_units_sold: number;
  forecast_step: number;
};

export type DemandPredictionResponse = {
  product_ids: number[];
  predictions: ForecastItem[];
  model: {
    model_name: string;
    target: string;
    horizon_days: number;
    stockout_policy: string;
  };
};

export type ExpiryRiskPredictionRequest = {
  days_to_expiry: number;
  initial_quantity: number;
  quantity_remaining: number;
  avg_daily_sales_7d: number;
  unit_price: number;
  unit_cost: number;
  discount_pct: number;
  product_id: number;
  category: string;
  snapshot_date?: string;
  received_at?: string;
  expiry_date?: string;
};

export type ExpiryRiskPredictionResponse = {
  predicted_risk_class: number;
  high_risk_probability: number;
  decision_threshold: number;
  interpretation: string;
};

async function postJson<TRequest, TResponse>(
  path: string,
  request: TRequest,
): Promise<TResponse> {
  return requestJson<TResponse>(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });
}

export function requestDemandPrediction(
  request: DemandPredictionRequest,
): Promise<DemandPredictionResponse> {
  return postJson<DemandPredictionRequest, DemandPredictionResponse>(
    "/api/v1/predictions/demand",
    request,
  );
}

export function requestExpiryRiskPrediction(
  request: ExpiryRiskPredictionRequest,
): Promise<ExpiryRiskPredictionResponse> {
  return postJson<ExpiryRiskPredictionRequest, ExpiryRiskPredictionResponse>(
    "/api/v1/predictions/expiry-risk",
    request,
  );
}