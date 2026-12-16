import { useCallback, useEffect, useState } from "react";
import { AlertCircle, Gauge, LoaderCircle, RefreshCw } from "lucide-react";
import { getModelMetrics, type ModelMetrics } from "../services/workspace";

function percentage(value: number) {
  return `${(value * 100).toFixed(1)}%`;
}

export default function ModelMetricsPage() {
  const [metrics, setMetrics] = useState<ModelMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setMetrics(await getModelMetrics());
    } catch (requestError) {
      setMetrics(null);
      setError(requestError instanceof Error ? requestError.message : "Model evaluation metrics could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <section className="workspace-page" aria-labelledby="metrics-title">
      <header className="workspace-heading">
        <p className="eyebrow">SAVED EVALUATIONS</p>
        <div className="workspace-title-row">
          <div><h1 id="metrics-title">Model metrics</h1><p className="workspace-intro">Offline evaluation results loaded from the project’s saved model reports.</p></div>
          <button className="button button-outline" onClick={() => void refresh()} disabled={loading}><RefreshCw size={16} className={loading ? "spin" : undefined} />{loading ? "Loading…" : "Refresh"}</button>
        </div>
      </header>

      {error && <div className="inline-alert" role="alert"><AlertCircle size={18} /><div><strong>Could not load evaluation reports.</strong><p>{error}</p><button className="text-button" onClick={() => void refresh()}>Retry</button></div></div>}
      {loading ? <p className="data-state" role="status"><LoaderCircle size={17} className="spin" /> Loading saved evaluation metrics…</p> :
        metrics && <>
          <section className="workspace-panel metrics-panel" aria-labelledby="forecast-metrics-title">
            <div className="metrics-section-heading"><span className="workspace-icon icon-blue"><Gauge size={19} /></span><div><h2 id="forecast-metrics-title">Demand forecast</h2><p>Units-sold proxy · {metrics.models.demand_forecast.forecast_horizon_days}-day recursive horizon · lower MAE/RMSE is better</p></div></div>
            <MetricTable
              baseline={{ validation: metrics.models.demand_forecast.validation.baseline, test: metrics.models.demand_forecast.test.baseline }}
              model={{ validation: metrics.models.demand_forecast.validation.model, test: metrics.models.demand_forecast.test.model }}
              measures={["mae", "rmse"]}
            />
            <ul className="limitations-list">{metrics.models.demand_forecast.limitations.map((item) => <li key={item}>{item}</li>)}</ul>
          </section>

          <section className="workspace-panel metrics-panel" aria-labelledby="expiry-metrics-title">
            <div className="metrics-section-heading"><span className="workspace-icon icon-orange"><Gauge size={19} /></span><div><h2 id="expiry-metrics-title">Expiry-risk classifier</h2><p>Chronological holdout results · scores describe the supplied simulated label</p></div></div>
            <MetricTable
              baseline={{ validation: metrics.models.expiry_risk.validation.baseline, test: metrics.models.expiry_risk.test.baseline }}
              model={{ validation: metrics.models.expiry_risk.validation.model, test: metrics.models.expiry_risk.test.model }}
              measures={["precision", "recall", "f1", "roc_auc"]}
            />
            <p className="data-note"><strong>Included features:</strong> {metrics.models.expiry_risk.features.included.join(", ")}.</p>
            <p className="data-note"><strong>Excluded fields:</strong> {metrics.models.expiry_risk.features.excluded.join(", ")}.</p>
            <ul className="limitations-list">{metrics.models.expiry_risk.limitations.map((item) => <li key={item}>{item}</li>)}</ul>
          </section>
        </>}
    </section>
  );
}

function MetricTable({
  baseline,
  model,
  measures,
}: {
  baseline: { validation: Record<string, number>; test: Record<string, number> };
  model: { validation: Record<string, number>; test: Record<string, number> };
  measures: string[];
}) {
  const format = (measure: string, value: number) =>
    ["precision", "recall", "f1", "roc_auc"].includes(measure) ? percentage(value) : value.toFixed(3);

  return (
    <div className="data-table-scroll">
      <table className="data-table metrics-table">
        <thead><tr><th scope="col">Evaluation</th>{measures.map((measure) => <th scope="col" key={measure}>{measure.toUpperCase()}</th>)}</tr></thead>
        <tbody>
          {(["validation", "test"] as const).map((split) => (
            <tr key={split}>
              <th scope="row">{split === "validation" ? "Validation" : "Test"} · baseline</th>
              {measures.map((measure) => <td key={measure}>{format(measure, baseline[split][measure])}</td>)}
            </tr>
          ))}
          {(["validation", "test"] as const).map((split) => (
            <tr key={`${split}-model`}>
              <th scope="row">{split === "validation" ? "Validation" : "Test"} · model</th>
              {measures.map((measure) => <td key={measure}>{format(measure, model[split][measure])}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}