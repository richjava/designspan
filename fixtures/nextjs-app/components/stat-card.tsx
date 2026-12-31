import type { Stat } from "@/lib/data";

export function StatCard({ stat }: { stat: Stat }) {
  return (
    <div className="card">
      <div className="label">{stat.label}</div>
      <div className="value">{stat.value}</div>
      <div className="trend">{stat.trend}</div>
    </div>
  );
}
