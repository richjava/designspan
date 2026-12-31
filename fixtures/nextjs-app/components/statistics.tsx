import { getStats } from "@/lib/data";
import { StatCard } from "./stat-card";

export async function Statistics() {
  const stats = await getStats();
  return (
    <section className="stats">
      {stats.map((stat) => (
        <StatCard key={stat.label} stat={stat} />
      ))}
    </section>
  );
}
