import { Dialog, Kbd } from "../design-system";

const apple = typeof navigator !== "undefined" && /Mac|iPhone|iPad|iPod/.test(`${navigator.platform} ${navigator.userAgent}`);
const mod = apple ? "⌘" : "Ctrl";
const shift = apple ? "⇧" : "Shift";

const rows: { action: string; keys: string[] }[] = [
  { action: "Move between nodes and variations", keys: ["←", "→", "↑", "↓"] },
  { action: "Open or close the enlarged preview", keys: ["Space"] },
  { action: "Move between variations in the preview", keys: ["←", "→"] },
  { action: "Focus the chat input", keys: ["Enter"] },
  { action: "Add or remove the selected card from the comparison", keys: [shift, "Enter"] },
  { action: "Close the enlarged preview or leave the chat input", keys: ["Escape"] },
  { action: "Undo", keys: [mod, "Z"] },
  { action: "Redo", keys: [mod, shift, "Z"] },
  { action: "Show keyboard shortcuts", keys: ["?"] },
  { action: "Search for a node", keys: [mod, "K"] },
];

export function ShortcutSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="Keyboard shortcuts">
      <p className="text-body text-text-muted">These shortcuts work when focus is outside a text field. Skip links jump to Architecture, Canvas and Chat.</p>
      <ul className="flex flex-col gap-2">
        {rows.map((row) => (
          <li key={row.action} className="flex items-center justify-between gap-3">
            <span className="text-body text-text">{row.action}</span>
            <span className="flex shrink-0 gap-1">
              {row.keys.map((key) => <Kbd key={`${row.action}-${key}`}>{key}</Kbd>)}
            </span>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
