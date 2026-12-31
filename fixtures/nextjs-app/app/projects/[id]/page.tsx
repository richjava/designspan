import { Header } from "@/components/header";
import { StatCard } from "@/components/stat-card";
import { getProjects } from "@/lib/data";

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const project = (await getProjects()).find((p) => p.id === id);
  return (
    <>
      <Header title={project?.name ?? "Project"} />
      <StatCard stat={{ label: "Owner", value: project?.owner ?? "-", trend: "" }} />
    </>
  );
}
