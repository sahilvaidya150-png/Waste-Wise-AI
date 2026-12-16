import {
  CartesianGrid,
  Line,
  LineChart,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DemandObservation, ForecastItem } from "../services/predictions";

export default function ForecastChart({
  data,
  history = [],
}: {
  data: ForecastItem[];
  history?: DemandObservation[];
}) {
  const chartData = history.length
    ? [
        ...history
          .slice()
          .sort((left, right) => left.date.localeCompare(right.date))
          .map((item) => ({
            date: item.date,
            actualUnits: item.units_sold,
            predictedUnits: null as number | null,
          })),
        ...data
          .slice()
          .sort((left, right) => left.date.localeCompare(right.date))
          .map((item) => ({
            date: item.date,
            actualUnits: null as number | null,
            predictedUnits: item.predicted_units_sold,
          })),
      ]
    : data.map((item) => ({
        date: item.date,
        actualUnits: null as number | null,
        predictedUnits: item.predicted_units_sold,
      }));

  return (
    <div
      className="forecast-chart"
      role="img"
      aria-label={history.length
        ? "Line chart of historical actual units sold followed by predicted demand"
        : "Line chart of the returned predicted sales by forecast date"}
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={chartData} margin={{ top: 10, right: 18, bottom: 6, left: 4 }}>
          <CartesianGrid stroke="#e8efea" strokeDasharray="4 4" />
          <XAxis dataKey="date" minTickGap={24} tick={{ fill: "#738391", fontSize: 11 }} />
          <YAxis allowDecimals tick={{ fill: "#738391", fontSize: 12 }} />
          <Tooltip />
          {history.length > 0 && <Legend />}
          {history.length > 0 && (
            <Line
              type="monotone"
              dataKey="actualUnits"
              name="Historical actual units sold"
              stroke="#86a96f"
              strokeWidth={2}
              dot={false}
            />
          )}
          <Line
            type="monotone"
            dataKey="predictedUnits"
            name="Predicted units sold"
            stroke="#397a54"
            strokeWidth={3}
            dot={{ r: 4 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
