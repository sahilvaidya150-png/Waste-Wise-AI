import { useCallback, useEffect, useState } from "react";
import { AlertCircle, CalendarClock, LoaderCircle, RefreshCw } from "lucide-react";
import { getRecommendations, type RecommendationResponse } from "../services/workspace";

export default function Recommendations() {
  const [days, setDays] = useState(7);
  const [result, setResult] = useState<RecommendationResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setResult(await getRecommendations(days));
    } catch (requestError) {
      setResult(null);
      setError(requestError instanceof Error ? requestError.message : "Recommendations could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <section className="workspace-page" aria-labelledby="recommendations-title">
      <header className="workspace-heading">
        <p className="eyebrow">INVENTORY ACTIONS</p>
        <div className="workspace-title-row">
          <div>
            <h1 id="recommendations-title">Recommendations</h1>
            <p className="workspace-intro">Prioritize stocked batches that have expired or are approaching expiry.</p>
          </div>
          <button className="button button-outline" onClick={() => void refresh()} disabled={loading}>
            <RefreshCw size={16} className={loading ? "spin" : undefined} />{loading ? "Checking…" : "Refresh"}
          </button>
        </div>
        <div className="recommendation-controls">
          <label className="field"><span>Look ahead</span>
            <select value={days} onChange={(event) => setDays(Number(event.target.value))}>
              <option value={0}>Today and expired</option>
              <option value={7}>Next 7 days</option>
              <option value={14}>Next 14 days</option>
              <option value={30}>Next 30 days</option>
            </select>
          </label>
        </div>
      </header>

      <section className="workspace-panel recommendation-panel" aria-label="Batch recommendations">
        {error && <div className="inline-alert" role="alert"><AlertCircle size={18} /><div><strong>Could not load inventory recommendations.</strong><p>{error}</p><button className="text-button" onClick={() => void refresh()}>Retry</button></div></div>}
        {loading ? <p className="data-state" role="status"><LoaderCircle size={17} className="spin" /> Checking current batches…</p> :
          !error && result?.items.length === 0 ? <p className="data-state">No stocked batches match this expiry window.</p> :
            result?.items.map((item) => (
              <article className="recommendation-row" key={item.batch_id}>
                <span className={`recommendation-icon ${item.priority}`}><CalendarClock size={18} /></span>
                <div className="recommendation-copy">
                  <strong>{item.product_name}</strong>
                  <span>{item.category} · Batch {item.batch_id} · {Number(item.quantity_remaining).toLocaleString()} remaining</span>
                </div>
                <span className={`recommendation-status ${item.priority}`}>
                  {item.days_to_expiry < 0 ? `${Math.abs(item.days_to_expiry)} days past expiry` : item.days_to_expiry === 0 ? "Expires today" : `${item.days_to_expiry} days left`}
                </span>
              </article>
            ))}
        <p className="data-note">These are transparent expiry-date rules using live database batches, not AI-generated advice or a model prediction. Review food safety policy before taking action.</p>
      </section>
    </section>
  );
}