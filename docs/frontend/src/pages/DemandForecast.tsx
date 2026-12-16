import { lazy, Suspense, useState, type FormEvent } from "react";
import { Activity, AlertCircle, LoaderCircle, RefreshCw } from "lucide-react";
import type { DemandObservation, DemandPredictionResponse } from "../services/predictions";
import { requestDemandPrediction } from "../services/predictions";
import { SUPPORTED_DEMAND_PRODUCT_IDS } from "../services/products";

type DemandForecastProps = {
  onNavigate: (page: string) => void;
};

const ForecastChart = lazy(() => import("./ForecastChart"));

function validateHistory(
  raw: string,
  selectedProductId: number,
): { history?: DemandObservation[]; error?: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { error: "Enter the history as a valid JSON array." };
  }

  if (!Array.isArray(parsed) || parsed.length < 28) {
    return { error: "Provide at least 28 consecutive daily observations." };
  }

  const history: DemandObservation[] = [];
  for (const [index, row] of parsed.entries()) {
    if (typeof row !== "object" || row === null || Array.isArray(row)) {
      return { error: `Observation ${index + 1} must be an object.` };
    }
    const keys = Object.keys(row).sort().join(",");
    if (keys !== "date,product_id,stockout_flag,units_sold") {
      return {
        error: `Observation ${index + 1} must contain only product_id, date, units_sold, and stockout_flag.`,
      };
    }
    const item = row as Record<string, unknown>;
    if (
      !Number.isInteger(item.product_id) ||
      item.product_id !== selectedProductId ||
      typeof item.date !== "string" ||
      !isValidDate(item.date) ||
      typeof item.units_sold !== "number" ||
      !Number.isFinite(item.units_sold) ||
      item.units_sold < 0 ||
      (item.stockout_flag !== 0 && item.stockout_flag !== 1)
    ) {
      return {
        error: `Observation ${index + 1} has invalid values or does not match the selected product.`,
      };
    }
    history.push(item as DemandObservation);
  }

  const timestamps = history.map((item) => Date.parse(`${item.date}T00:00:00Z`));
  const uniqueTimestamps = new Set(timestamps);
  if (uniqueTimestamps.size !== timestamps.length) {
    return { error: "History cannot contain duplicate product and date rows." };
  }
  const sorted = [...timestamps].sort((left, right) => left - right);
  const trailingDays = sorted.slice(-28);
  if (
    trailingDays.length !== 28 ||
    trailingDays.some((date, index) => index > 0 && date - trailingDays[index - 1] !== 86_400_000)
  ) {
    return { error: "The latest 28 observations must be for consecutive calendar days." };
  }
  return { history };
}

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const timestamp = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value;
}

export default function DemandForecast({ onNavigate }: DemandForecastProps) {
  const [productId, setProductId] = useState("");
  const [horizon, setHorizon] = useState("7");
  const [historyJson, setHistoryJson] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DemandPredictionResponse | null>(null);
  const [actualHistory, setActualHistory] = useState<DemandObservation[]>([]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setResult(null);
    setActualHistory([]);

    const selectedProductId = Number(productId);
    const horizonDays = Number(horizon);
    if (!SUPPORTED_DEMAND_PRODUCT_IDS.includes(selectedProductId as (typeof SUPPORTED_DEMAND_PRODUCT_IDS)[number])) {
      setError("Select a product ID supported by the current demand model.");
      return;
    }
    if (!Number.isInteger(horizonDays) || horizonDays < 1 || horizonDays > 7) {
      setError("Forecast horizon must be a whole number from 1 to 7 days.");
      return;
    }
    const checkedHistory = validateHistory(historyJson, selectedProductId);
    if (!checkedHistory.history) {
      setError(checkedHistory.error ?? "Check the historical observations.");
      return;
    }

    setLoading(true);
    try {
      const prediction = await requestDemandPrediction({
        history: checkedHistory.history,
        product_ids: [selectedProductId],
        horizon_days: horizonDays,
      });
      setResult(prediction);
      setActualHistory(checkedHistory.history);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "The forecast request failed. Check the API and try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="prediction-page">
      <div className="breadcrumbs">
        <button onClick={() => onNavigate("Home")}>Home</button><span>/</span><span>Demand Forecast</span>
      </div>
      <header className="prediction-heading">
        <p className="eyebrow">MODEL PREDICTION</p>
        <h1>Demand forecast</h1>
        <p>Provide real historical sales observations to request a forecast from the saved model.</p>
      </header>

      <form className="prediction-form" onSubmit={(event) => void submit(event)} noValidate>
        <div className="form-section-heading">
          <div><h2>Forecast inputs</h2><p>Requests are sent to the configured FastAPI backend.</p></div>
        </div>
        <div className="form-grid">
          <label className="field">
            <span>Product ID <span className="required-mark">*</span></span>
            <select value={productId} onChange={(event) => setProductId(event.target.value)} required>
              <option value="">Select a supported product</option>
              {SUPPORTED_DEMAND_PRODUCT_IDS.map((id) => (
                <option key={id} value={id}>{id}</option>
              ))}
            </select>
            <small>IDs are from the current saved demand model. The API remains authoritative.</small>
          </label>
          <label className="field">
            <span>Forecast horizon (days) <span className="required-mark">*</span></span>
            <input
              type="number"
              min="1"
              max="7"
              step="1"
              value={horizon}
              onChange={(event) => setHorizon(event.target.value)}
              required
            />
            <small>Choose a whole number from 1 to 7.</small>
          </label>
        </div>

        <label className="field history-field">
          <span>Historical observations (JSON array) <span className="required-mark">*</span></span>
          <textarea
            value={historyJson}
            onChange={(event) => setHistoryJson(event.target.value)}
            placeholder="Paste actual observations here. No sample rows are prefilled."
            rows={9}
            spellCheck={false}
            required
          />
          <small>
            Each row must contain exactly <code>product_id</code>, <code>date</code> (YYYY-MM-DD),
            <code> units_sold</code>, and <code> stockout_flag</code> (0 or 1). The latest 28 rows
            must cover consecutive days for the selected product.
          </small>
        </label>

        {error && (
          <div className="inline-alert form-alert" role="alert">
            <AlertCircle size={18} />
            <div><strong>Forecast not available</strong><p>{error} Correct the inputs or confirm the backend is running, then retry.</p></div>
          </div>
        )}

        <div className="form-actions">
          <button className="button button-primary" type="submit" disabled={loading}>
            {loading ? <LoaderCircle size={16} className="spin" /> : error ? <RefreshCw size={16} /> : null}
            {loading ? "Requesting forecast…" : error ? "Retry forecast" : "Request forecast"}
          </button>
          <span className="form-footnote">No history is generated or preloaded by this page.</span>
        </div>
      </form>

      {!result && !loading && !error && (
        <section className="result-empty" aria-live="polite">
          <span className="result-empty-icon"><Activity size={21} /></span>
          <h2>No forecast requested yet</h2>
          <p>Submit supported product history to see the model’s returned dates and values.</p>
        </section>
      )}

      {loading && <p className="loading-message" role="status"><LoaderCircle size={17} className="spin" /> Waiting for the backend prediction…</p>}

      {result && (
        <section className="result-panel" aria-labelledby="forecast-result-title">
          <div className="result-heading">
            <div><p className="eyebrow">MODEL PREDICTION</p><h2 id="forecast-result-title">Actual sales &amp; predicted demand</h2></div>
            <span className="result-tag">Not observed sales</span>
          </div>
          <p className="result-meta">
            Product {result.product_ids.join(", ")} · {result.model.horizon_days}-day horizon · target {result.model.target}
          </p>
          {result.predictions.length > 0 && (
            <Suspense fallback={<p className="loading-message" role="status">Loading forecast chart…</p>}>
              <ForecastChart data={result.predictions} history={actualHistory} />
            </Suspense>
          )}
          {result.predictions.length > 0 && <p className="data-note">Historical actuals and future predictions are shown as separate periods. Actual sales for forecast dates are not available yet.</p>}
          <div className="forecast-table-wrap">
            <table className="forecast-table">
              <thead><tr><th scope="col">Forecast date</th><th scope="col">Step</th><th scope="col">Predicted units sold</th></tr></thead>
              <tbody>
                {result.predictions.map((item) => (
                  <tr key={`${item.product_id}-${item.date}`}>
                    <td>{item.date}</td><td>{item.forecast_step}</td>
                    <td>{new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(item.predicted_units_sold)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {result.predictions.length === 0 && <p className="status-detail">The API returned no forecast rows.</p>}
        </section>
      )}
    </div>
  );
}