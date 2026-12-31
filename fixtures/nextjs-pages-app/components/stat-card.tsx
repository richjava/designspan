export function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="card">
      <div>{label}</div>
      <strong>{value}</strong>
    </div>
  );
}
