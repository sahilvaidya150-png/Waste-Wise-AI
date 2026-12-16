import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { InventoryActivity } from "../services/workspace";

type Props = { activity: InventoryActivity };

export default function InventoryActivityChart({ activity }: Props) {
  return (
    <div className="report-chart dashboard-activity-chart">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={activity.daily.map((item) => ({
          ...item,
          date: new Date(`${item.date}T00:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" }),
        }))}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="date" minTickGap={20} />
          <YAxis allowDecimals={false} />
          <Tooltip />
          <Bar dataKey="receipt" name="Receipts" stackId="a" fill="#5b9669" />
          <Bar dataKey="sale" name="Sales" stackId="a" fill="#88b67f" />
          <Bar dataKey="adjustment" name="Adjustments" stackId="a" fill="#c6bd8b" />
          <Bar dataKey="waste" name="Waste ledger entries" stackId="a" fill="#a87a67" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
