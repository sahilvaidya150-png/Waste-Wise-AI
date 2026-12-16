import { useCallback, useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertCircle, LoaderCircle, RefreshCw, Recycle } from "lucide-react";
import { getWasteSummary, type WasteSummary } from "../services/workspace";

export default function WasteReports() {
  const [days, setDays] = useState(90);
  const [summary, setSummary] = useState<WasteSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setSummary(await getWasteSummary(days));
    } catch (requestError) {
      setSummary(null);
      setError(requestError instanceof Error ? requestError.message : "Waste records could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const chartData = summary?.daily.map((item) => ({
    ...item,
    date: new Date(`${item.date}T00:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" }),
    quantity: Number(item.quantity),
  })) ?? [];

  return (
    <section className="workspace-page" aria-labelledby="waste-title">
      <header className="workspace-heading">
        <p className="eyebrow">OPERATIONAL WASTE</p>
        <div className="workspace-title-row">
          <div>
            <h1 id="waste-title">Waste reports</h1>
            <p className="workspace-intro">Confirmed waste records from inventory stock postings. No predictions are counted as waste.</p>
          </div>
          <button className="button button-outline" onClick={() => void refresh()} disabled={loading}>
            <RefreshCw size={16} className={loading ? "spin" : undefined} />{loading ? "Loading…" : "Refresh"}
          </button>
        </div>
        <div className="recommendation-controls">
          <label className="field"><span>Reporting period</span>
            <select value={days} onChange={(event) => setDays(Number(event.target.value))}>
              <option value={30}>Last 30 days</option>
              <option value={90}>Last 90 days</option>
              <option value={365}>Last 365 days</option>
            </select>
          </label>
        </div>
      </header>

      {error && <div className="inline-alert" role="alert"><AlertCircle size={18} /><div><strong>Could not load waste records.</strong><p>{error}</p><button className="text-button" onClick={() => void refresh()}>Retry</button></div></div>}
      {loading ? <p className="data-state" role="status"><LoaderCircle size={17} className="spin" /> Loading operational waste records…</p> :
        summary && <>
          <div className="workspace-summary">
            <article className="workspace-summary-card"><span className="workspace-icon icon-orange"><Recycle size={19} /></span><div><span>Confirmed records · {days} days</span><strong>{summary.total_records.toLocaleString()}</strong></div></article>
            <article className="workspace-summary-card"><span className="workspace-icon icon-red"><Recycle size={19} /></span><div><span>Quantity recorded as waste</span><strong>{Number(summary.total_quantity).toLocaleString(undefined, { maximumFractionDigits: 3 })}</strong></div></article>
          </div>
          <section className="workspace-panel report-chart-panel" aria-labelledby="waste-chart-title">
            <h2 id="waste-chart-title">Waste quantity by day</h2>
            {chartData.length === 0 ? <p className="data-state">No confirmed operational waste records in this reporting period.</p> :
              <div className="report-chart">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="date" minTickGap={20} />
                    <YAxis allowDecimals />
                    <Tooltip />
                    <Bar dataKey="quantity" name="Waste quantity" fill="#6b9b70" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>}
            <p className="data-note">Quantities and record counts come from the waste_records table. Units follow the inventory records; the database does not currently store a unit of measure.</p>
          </section>
        </>}
    </section>
  );
}