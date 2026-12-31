import { Header } from "@/components/header";
import { StatCard } from "@/components/stat-card";

export default function DashboardPage() {
  return (
    <>
      <Header title="Dashboard" />
      <StatCard label="Projects" value="12" />
    </>
  );
}
