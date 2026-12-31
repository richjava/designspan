export type Stat = { label: string; value: string; trend: string };
export type Project = { id: string; name: string; owner: string };

export async function getStats(): Promise<Stat[]> {
  return [
    { label: "Revenue", value: "$48.2k", trend: "+12%" },
    { label: "Active users", value: "2,310", trend: "+4%" },
    { label: "Churn", value: "1.8%", trend: "-0.3%" },
  ];
}

export async function getProjects(): Promise<Project[]> {
  return [
    { id: "atlas", name: "Atlas", owner: "Sam" },
    { id: "beacon", name: "Beacon", owner: "Alex" },
  ];
}
