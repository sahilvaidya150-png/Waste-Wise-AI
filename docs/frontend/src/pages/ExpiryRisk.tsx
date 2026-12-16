import { useState, type FormEvent } from "react";
import { AlertCircle, LoaderCircle, RefreshCw, ShieldAlert } from "lucide-react";
import type {
  ExpiryRiskPredictionRequest,
  ExpiryRiskPredictionResponse,
} from "../services/predictions";
import { requestExpiryRiskPrediction } from "../services/predictions";

type ExpiryRiskProps = {
  onNavigate: (page: string) => void;
};

const numericFields = [
  ["days_to_expiry", "Days to expiry"],
  ["initial_quantity", "Initial quantity"],
  ["quantity_remaining", "Quantity remaining"],
  ["avg_daily_sales_7d", "Average daily sales (7 days)"],
  ["unit_price", "Unit price"],
  ["unit_cost", "Unit cost"],
  ["discount_pct", "Discount (%)"],
] as const;

type NumericField = (typeof numericFields)[number][0];
type FormValues = Record<NumericField, string> & {
  product_id: string;
  category: string;
  snapshot_date: string;
  received_at: string;
  expiry_date: string;
};

const initialValues: FormValues = {
  days_to_expiry: "",
  initial_quantity: "",
  quantity_remaining: "",
  avg_daily_sales_7d: "",
  unit_price: "",
  unit_cost: "",
  discount_pct: "",
  product_id: "",
  category: "",
  snapshot_date: "",
  received_at: "",
  expiry_date: "",
};

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const timestamp = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value;
}

export default function ExpiryRisk({ onNavigate }: ExpiryRiskProps) {
  const [values, setValues] = useState(initialValues);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ExpiryRiskPredictionResponse | null>(null);

  function updateField(field: keyof FormValues, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setResult(null);

    const productId = Number(values.product_id);
    if (!Number.isInteger(productId) || productId <= 0) {
      setError("Product ID must be a positive whole number.");
      return;
    }
    if (!values.category.trim()) {
      setError("Category is required.");
      return;
    }
    const numericValues = {} as Record<NumericField, number>;
    for (const [field, label] of numericFields) {
      const value = Number(values[field]);
      if (values[field].trim() === "" || !Number.isFinite(value)) {
        setError(`${label} must be a valid number.`);
        return;
      }
      numericValues[field] = value;
    }
    for (const field of ["snapshot_date", "received_at", "expiry_date"] as const) {
      if (values[field] && !isValidDate(values[field])) {
        setError(`${field.replace(/_/g, " ")} must be a valid date.`);
        return;
      }
    }

    const request: ExpiryRiskPredictionRequest = {
      ...numericValues,
      product_id: productId,
      category: values.category.trim(),
    };
    for (const field of ["snapshot_date", "received_at", "expiry_date"] as const) {
      if (values[field]) request[field] = values[field];
    }

    setLoading(true);
    try {
      setResult(await requestExpiryRiskPrediction(request));
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "The expiry-risk request failed. Check the API and try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="prediction-page">
      <div className="breadcrumbs">
        <button onClick={() => onNavigate("Home")}>Home</button><span>/</span><span>Expiry Risk</span>
      </div>
      <header className="prediction-heading">
        <p className="eyebrow">MODEL PREDICTION</p>
        <h1>Expiry-risk prediction</h1>
        <p>Submit snapshot-time batch features. No future outcomes or excluded leakage fields are sent.</p>
      </header>

      <form className="prediction-form" onSubmit={(event) => void submit(event)} noValidate>
        <div className="form-section-heading">
          <div><h2>Snapshot features</h2><p>All numeric values and product/category fields are required. Context dates are optional.</p></div>
        </div>
        <div className="form-grid">
          {numericFields.map(([field, label]) => (
            <label className="field" key={field}>
              <span>{label} <span className="required-mark">*</span></span>
              <input
                type="number"
                step="any"
                value={values[field]}
                onChange={(event) => updateField(field, event.target.value)}
                required
              />
            </label>
          ))}
          <label className="field">
            <span>Product ID <span className="required-mark">*</span></span>
            <input type="number" min="1" step="1" value={values.product_id} onChange={(event) => updateField("product_id", event.target.value)} required />
          </label>
          <label className="field">
            <span>Category <span className="required-mark">*</span></span>
            <input type="text" value={values.category} onChange={(event) => updateField("category", event.target.value)} required />
          </label>
        </div>
        <fieldset className="date-fields">
          <legend>Optional context dates</legend>
          {([
            ["snapshot_date", "Snapshot date"],
            ["received_at", "Received at"],
            ["expiry_date", "Expiry date"],
          ] as const).map(([field, label]) => (
            <label className="field" key={field}>
              <span>{label}</span>
              <input type="date" value={values[field]} onChange={(event) => updateField(field, event.target.value)} />
            </label>
          ))}
        </fieldset>
        {error && (
          <div className="inline-alert form-alert" role="alert">
            <AlertCircle size={18} />
            <div><strong>Prediction not available</strong><p>{error} Correct the inputs or confirm the backend is running, then retry.</p></div>
          </div>
        )}
        <div className="form-actions">
          <button className="button button-primary" type="submit" disabled={loading}>
            {loading ? <LoaderCircle size={16} className="spin" /> : error ? <RefreshCw size={16} /> : null}
            {loading ? "Requesting prediction…" : error ? "Retry prediction" : "Request prediction"}
          </button>
        </div>
      </form>

      {!result && !loading && !error && (
        <section className="result-empty" aria-live="polite">
          <span className="result-empty-icon"><ShieldAlert size={21} /></span>
          <h2>No prediction requested yet</h2>
          <p>Submit snapshot-time features to see the model response and its interpretation.</p>
        </section>
      )}
      {loading && <p className="loading-message" role="status"><LoaderCircle size={17} className="spin" /> Waiting for the backend prediction…</p>}

      {result && (
        <section className="result-panel" aria-labelledby="expiry-result-title">
          <div className="result-heading">
            <div><p className="eyebrow">MODEL PREDICTION</p><h2 id="expiry-result-title">Expiry-risk result</h2></div>
            <span className="result-tag">Not independently verified</span>
          </div>
          <div className="risk-result-summary">
            <div className="risk-class">
              <span>Predicted class</span>
              <strong>{result.predicted_risk_class}</strong>
            </div>
            <div className="risk-probability">
              <span>High-risk probability from model</span>
              <strong>{formatProbability(result.high_risk_probability)}</strong>
              <div
                className="probability-track"
                role="progressbar"
                aria-label="Model high-risk probability"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(clampProbability(result.high_risk_probability) * 100)}
              >
                <span style={{ width: `${clampProbability(result.high_risk_probability) * 100}%` }} />
              </div>
            </div>
            <div className="risk-threshold">
              <span>Decision threshold</span>
              <strong>{formatProbability(result.decision_threshold)}</strong>
              <small>{result.high_risk_probability >= result.decision_threshold ? "At or above threshold" : "Below threshold"}</small>
            </div>
          </div>
          <div className="interpretation-warning" role="note">
            <ShieldAlert size={19} />
            <p>{result.interpretation}</p>
          </div>
        </section>
      )}
    </div>
  );
}

function clampProbability(value: number): number {
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
}

function formatProbability(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}