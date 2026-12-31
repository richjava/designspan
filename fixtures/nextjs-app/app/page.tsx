import { Header } from "@/components/header";
import { Statistics } from "@/components/statistics";
import { ProjectList } from "@/components/project-list";

export default function DashboardPage() {
  return (
    <>
      <Header title="Dashboard" />
      <Statistics />
      <ProjectList />
    </>
  );
}
