import { Logo } from "./logo";
import { Navigation } from "./navigation";

export function Sidebar() {
  return (
    <aside className="sidebar">
      <Logo />
      <Navigation />
    </aside>
  );
}
