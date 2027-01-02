import { Preferences } from "@ui-sdk/react/preferences";
import { createColorScheme } from "@ui-sdk/core";
import { Box, File, PanelLeftClose, RefreshCw, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { BuildingEffect } from "../../components/BuildingEffect";
import { Badge, Button, Checkbox, CheckboxGroup, Collapsible, Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxLabel, ComboboxList, Dialog, IconButton, Input, Kbd, Menu, MenuContent, MenuItemIndicator, MenuRadioGroup, MenuRadioItem, MenuTrigger, OverflowLine, PanelHeader, Popover, PopoverClose, PopoverContent, PopoverDescription, PopoverTitle, PopoverTrigger, SegmentedControl, Switch, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, Textarea, TreeView } from "..";

const light = createColorScheme({ defaultValue: "light" });
const dark = createColorScheme({ defaultValue: "dark" });

const colors = ["canvas", "surface", "surface-raised", "surface-hover", "border", "border-strong", "text", "text-muted", "accent", "accent-subtle", "on-accent", "success", "warning", "danger", "variation", "building"];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-title font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Samples({ theme }: { theme: string }) {
  const [view, setView] = useState("isolated");
  const [dialog, setDialog] = useState(false);
  const [node, setNode] = useState<string | null>("sidebar");
  const [aspects, setAspects] = useState(["spacing", "colour"]);
  return (
    <div className="flex flex-col gap-8 bg-surface p-6 text-text">
      <h1 className="text-heading font-semibold">{theme}</h1>
      <Section title="Colour">
        <div className="grid grid-cols-4 gap-2">
          {colors.map((c) => (
            <div key={c} className="flex flex-col gap-1">
              <div className="h-10 rounded-control border border-border" style={{ background: `var(--${c})` }} />
              <span className="text-caption text-text-muted">{c}</span>
            </div>
          ))}
        </div>
      </Section>
      <Section title="Table">
        <Table label={`${theme} tokens`}>
          <TableHeader>
            <TableRow>
              <TableHead>Token</TableHead>
              <TableHead>Value</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell>accent</TableCell>
              <TableCell>var(--accent)</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </Section>
      <Section title="Type">
        <p className="text-heading font-semibold">Heading</p>
        <p className="text-title font-semibold">Title</p>
        <p className="text-body font-medium">Label</p>
        <p className="text-body">Body text for the cockpit interface.</p>
        <p className="text-caption text-text-muted">Caption</p>
      </Section>
      <Section title="Buttons">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary">Commit</Button>
          <Button>Duplicate</Button>
          <Button tooltip="Ask for three alternatives of this scope">Show 3 options</Button>
          <Button variant="ghost">Cancel</Button>
          <Button variant="danger">Discard</Button>
          <Button disabled>Disabled</Button>
          <Button size="pill" aria-label="Expand sample">3</Button>
          <Button variant="variation" size="badge">2 variations</Button>
          <Button onClick={() => setDialog(true)}>Open dialog</Button>
          <Dialog open={dialog} onClose={() => setDialog(false)} title="Dialog"><p>Dialog content.</p></Dialog>
          <IconButton label="Refresh"><RefreshCw aria-hidden="true" /></IconButton>
          <IconButton label="Delete"><Trash2 aria-hidden="true" /></IconButton>
        </div>
      </Section>
      <Section title="Fields">
        <Input aria-label="Name" placeholder="Name" />
        <Textarea aria-label="Message" placeholder="Describe a change" />
        <label className="flex items-center gap-2"><Switch defaultChecked /> Show grid</label>
        <CheckboxGroup aria-label={`${theme} may change`} value={aspects} onValueChange={setAspects}>
          {["layout", "spacing", "colour"].map((aspect) => (
            <label key={aspect} className="flex items-center gap-2">
              <Checkbox value={aspect} />
              {aspect[0]!.toUpperCase() + aspect.slice(1)}
            </label>
          ))}
        </CheckboxGroup>
        <div>
          <SegmentedControl label="Context" value={view} onChange={setView} options={[{ value: "isolated", label: "Isolated" }, { value: "parent", label: "Parent" }, { value: "page", label: "Page" }]} />
        </div>
        <Popover>
          <PopoverTrigger tooltip="Layout, density, what may change, and the number of options">Constraints</PopoverTrigger>
          <PopoverContent>
            <div className="flex flex-col gap-2">
              <PopoverTitle>Constraints</PopoverTitle>
              <PopoverDescription>Layout, density and what may change.</PopoverDescription>
              <PopoverClose>Done</PopoverClose>
            </div>
          </PopoverContent>
        </Popover>
      </Section>
      <Section title="Display">
        <div className="flex flex-wrap items-center gap-2">
          <Badge>Ready</Badge>
          <Badge tone="accent">Chosen</Badge>
          <Badge tone="variation">Variation</Badge>
          <Badge tone="success">Saved</Badge>
          <Badge tone="warning">Stale</Badge>
          <Badge tone="danger">Failed</Badge>
          <Kbd>⌘Z</Kbd>
          <div className="w-64 overflow-hidden rounded-card border border-border">
            <Collapsible title="Past explorations" count={1}>
              <p className="text-caption text-text-muted">Cleaner cards</p>
            </Collapsible>
          </div>
          <div className="w-64">
            <OverflowLine moreLabel="Show all other places" lessLabel="Hide other places">
              <p className="text-caption text-text-muted">Used in 4 other places: Home › Header, Settings › Header, Account › Header, Billing › Header</p>
            </OverflowLine>
          </div>
          <Menu>
            <MenuTrigger>Theme</MenuTrigger>
            <MenuContent>
              <MenuRadioGroup name={`${theme}-theme`} defaultValue="system">
                <MenuRadioItem value="system" closeOnSelect>
                  <MenuItemIndicator keepMounted />
                  System
                </MenuRadioItem>
                <MenuRadioItem value="light" closeOnSelect>
                  <MenuItemIndicator keepMounted />
                  Light
                </MenuRadioItem>
                <MenuRadioItem value="dark" closeOnSelect>
                  <MenuItemIndicator keepMounted />
                  Dark
                </MenuRadioItem>
              </MenuRadioGroup>
            </MenuContent>
          </Menu>
        </div>
      </Section>
      <Section title="Building">
        <div className="flex h-28 w-60 flex-col">
          <BuildingEffect building sketch>
            <div className="flex size-full items-center justify-center text-caption text-text-muted">Building</div>
          </BuildingEffect>
        </div>
      </Section>
      <Section title="Outline">
        <div className="w-64 overflow-hidden rounded-card border border-border">
          <PanelHeader actions={<><IconButton label={`${theme} refresh navigator`}><RefreshCw aria-hidden="true" /></IconButton><IconButton label={`${theme} collapse navigator`}><PanelLeftClose aria-hidden="true" /></IconButton></>}>Navigator</PanelHeader>
          <div className="border-b border-border p-2">
            <Combobox>
              <ComboboxLabel className="sr-only">{`${theme} search nodes`}</ComboboxLabel>
              <ComboboxInput aria-label={`${theme} search nodes`} placeholder="Search nodes" />
              <ComboboxContent>
                <ComboboxEmpty>No matching nodes.</ComboboxEmpty>
                <ComboboxList>
                  <ComboboxItem value="sidebar" label="Sidebar">Sidebar</ComboboxItem>
                  <ComboboxItem value="header" label="Header">Header</ComboboxItem>
                </ComboboxList>
              </ComboboxContent>
            </Combobox>
          </div>
          <div className="p-1">
            <TreeView
              label={`${theme} sample tree`}
              value={node}
              onChange={setNode}
              defaultExpanded={["home"]}
              nodes={[{ id: "home", label: "/", icon: <File aria-hidden="true" className="size-3.5" />, children: [
                { id: "sidebar", label: "Sidebar", icon: <Box aria-hidden="true" className="size-3.5" /> },
                { id: "header", label: "Header", icon: <Box aria-hidden="true" className="size-3.5" /> },
              ] }]}
            />
          </div>
        </div>
      </Section>
    </div>
  );
}

export function Gallery() {
  return (
    <div className="grid h-full min-h-0 grid-cols-2 overflow-auto">
      <Preferences preferences={[light]}><Samples theme="Light" /></Preferences>
      <Preferences preferences={[dark]}><Samples theme="Dark" /></Preferences>
    </div>
  );
}
