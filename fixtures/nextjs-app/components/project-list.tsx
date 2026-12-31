import Link from "next/link";
import { getProjects } from "@/lib/data";

export async function ProjectList() {
  const projects = await getProjects();
  return (
    <section className="card">
      <h2>Projects</h2>
      {projects.map((p) => (
        <p key={p.id}><Link href={`/projects/${p.id}`}>{p.name}</Link></p>
      ))}
    </section>
  );
}
