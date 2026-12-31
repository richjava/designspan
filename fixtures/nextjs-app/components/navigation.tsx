import Link from "next/link";

export function Navigation() {
  return (
    <nav className="nav">
      <Link href="/">Dashboard</Link>
      <Link href="/settings">Settings</Link>
    </nav>
  );
}
