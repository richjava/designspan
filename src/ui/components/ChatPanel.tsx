import { useEffect, useRef, useState } from "react";
import type { ChatState } from "../../agents/contract/types";
import {
  ASPECTS,
  COUNTS,
  DEFAULT_SETTINGS,
  constraintsFromSettings,
  exploreLabel,
  exploreMessage,
  requestSummary,
  type Aspect,
  type ConstraintSettings,
  type DensityConstraint,
  type ExplorationConstraints,
  type LayoutConstraint,
} from "../../core/requests/constraints";
import type { DecisionRecord, RevisionHistory as History } from "../../core/variations/types";
import { NODE_STATES, NODE_STATE_LABELS, optionalNodeState, type NodeState } from "../../core/variations/states";
import { Button, Checkbox, CheckboxGroup, IconButton, Menu, MenuContent, MenuItemIndicator, MenuRadioGroup, MenuRadioItem, MenuTrigger, OverflowLine, Popover, PopoverClose, PopoverContent, PopoverDescription, PopoverTitle, PopoverTrigger, SegmentedControl, Textarea } from "../design-system";
import { Check, Square } from "lucide-react";
import { DecisionHistory } from "./DecisionHistory";
import { RevisionHistory } from "./RevisionHistory";

const ASPECT_LABELS: Record<Aspect, string> = {
  layout: "Layout",
  spacing: "Spacing",
  typography: "Typography",
  colour: "Colour",
  content: "Content",
};

interface ScopePart {
  id: string;
  label: string;
}

interface Props {
  chat: ChatState | null;
  scope: ScopePart[];
  brief?: string;
  outOfScope?: string[];
  designSystem?: string[];
  source?: string;
  usages?: ScopePart[];
  uncertain?: string;
  decisions?: DecisionRecord[];
  history?: History | null;
  onScope: (id: string) => void;
  onConfirm?: () => Promise<void>;
  onHide?: () => Promise<void>;
  onCapture?: (title: string, image: string) => void;
  onPreviewRevision?: (revision: number, summary: string) => void;
  onRestoreRevision?: (revision: number) => void;
  onRestoreVariation?: (id: string) => void;
  onPreviewVariation?: (id: string, title: string) => void;
  onDiscardVariation?: (id: string) => void;
  onSend: (message: string, kind?: string, count?: number, constraints?: ExplorationConstraints, state?: NodeState) => Promise<void>;
  onStop: () => Promise<void>;
  onContinue?: () => Promise<void>;
  onUnqueue?: (id: string) => Promise<void>;
  onChoice: (id: string, label: string) => Promise<void>;
  exploreEnabled?: boolean;
  showExploreControls?: boolean;
}

export function ChatPanel({ chat, scope, brief, outOfScope, designSystem, source, usages, uncertain, decisions, history, onScope, onConfirm, onHide, onCapture, onPreviewRevision, onRestoreRevision, onRestoreVariation, onPreviewVariation, onDiscardVariation, onSend, onStop, onContinue, onUnqueue, onChoice, exploreEnabled = true, showExploreControls = true }: Props) {
  const [text, setText] = useState("");
  const [constraints, setConstraints] = useState<ConstraintSettings>(DEFAULT_SETTINGS);
  const [focus, setFocus] = useState<NodeState>("default");
  const list = useRef<HTMLDivElement>(null);
  const running = !!chat?.running;
  const queued = chat?.queued ?? [];
  const summary = requestSummary(constraints, focus);

  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [chat?.messages.length, chat?.progress, chat?.question, queued.length]);

  const scoped = scope.length > 0;
  const unavailable = chat?.available === false;
  const idle = !unavailable && !scoped && !text.trim();
  const exploreIdle = idle || !exploreEnabled;
  const send = async (kind?: string) => {
    const typed = text.trim();
    if (kind === "explore" && (!exploreEnabled || (!scoped && !typed))) return;
    const count = kind === "explore" ? constraints.count : undefined;
    const message = typed || (kind === "explore" ? exploreMessage(constraints.count, focus) : "");
    if (!message || chat?.available === false) return;
    setText("");
    await onSend(message, kind, count, constraintsFromSettings(constraints), optionalNodeState(focus));
  };

  const setLayout = (layout: LayoutConstraint) => setConstraints((current) => ({ ...current, layout }));
  const setDensity = (density: DensityConstraint) => setConstraints((current) => ({ ...current, density }));
  const setCount = (count: string) => setConstraints((current) => ({ ...current, count: Number(count) }));
  const setMayChange = (mayChange: Aspect[]) => setConstraints((current) => ({ ...current, mayChange: mayChange.length ? mayChange : current.mayChange }));

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-col gap-1 border-b border-border px-3 py-2">
        <p className="text-caption text-text-muted">
          Scope:{" "}
          {scope.length ? scope.map((part, i) => (
            <span key={part.id}>
              {i > 0 && " › "}
              <Button variant="ghost" size="badge" className="h-auto px-0.5 font-normal" onClick={() => onScope(part.id)}>{part.label}</Button>
            </span>
          )) : "whole application"}
        </p>
        {brief && <p className="text-caption text-text-muted">{brief}</p>}
        {designSystem && designSystem.length > 0 && <p className="text-caption text-warning">Changes the design system: {designSystem.join(", ")}</p>}
        {outOfScope && outOfScope.length > 0 && <p className="text-caption text-warning">Also changed: {outOfScope.join(", ")}</p>}
        {usages && usages.length > 0 && (
          <OverflowLine
            key={usages.map((usage) => usage.id).join()}
            moreLabel={`Show all ${usages.length} other ${usages.length === 1 ? "place" : "places"}`}
            lessLabel="Hide other places"
          >
            <p className="text-caption text-text-muted">
              Used in {usages.length} other {usages.length === 1 ? "place" : "places"}:{" "}
              {usages.map((usage, i) => (
                <span key={usage.id}>
                  {i > 0 && ", "}
                  <Button variant="ghost" size="badge" className="h-auto px-0.5 font-normal" onClick={() => onScope(usage.id)}>{usage.label}</Button>
                </span>
              ))}
            </p>
          </OverflowLine>
        )}
        {uncertain && (
          <div className="flex flex-col gap-1">
            <p className="text-caption text-warning">{uncertain}</p>
            <div className="flex flex-wrap gap-1">
              {onConfirm && <Button variant="ghost" onClick={() => void onConfirm()}>Confirm</Button>}
              {onHide && <Button variant="ghost" onClick={() => void onHide()}>Hide</Button>}
            </div>
          </div>
        )}
        {source && <code className="font-mono text-caption text-text-muted">{source}</code>}
      </div>
      <div className="flex max-h-64 min-h-0 flex-col overflow-hidden">
        {onCapture && <DecisionHistory records={decisions ?? []} onCapture={onCapture} />}
        {onPreviewRevision && onRestoreRevision && onRestoreVariation && (
          <RevisionHistory history={history ?? null} onPreview={onPreviewRevision} onRestore={onRestoreRevision} onRestoreVariation={onRestoreVariation} onPreviewVariation={onPreviewVariation} onDiscardVariation={onDiscardVariation} />
        )}
      </div>
      <div ref={list} role="log" aria-live="polite" aria-relevant="additions" className="min-h-0 flex-1 overflow-auto px-3 py-2">
        {chat?.available === false && <p className="text-text-muted">{chat.unavailable}</p>}
        {chat?.messages.map((message) => (
          <article key={message.id} className="mb-3">
            <p className="text-caption text-text-muted">{message.role === "user" ? "You" : message.role === "system" ? "Cockpit" : "Agent"}{message.scope ? ` · ${message.scope}` : ""}</p>
            <p className="whitespace-pre-wrap">{message.text}</p>
            {message.detail && (
              <details className="mt-1 text-caption text-text-muted">
                <summary>Details</summary>
                <p className="whitespace-pre-wrap">{message.detail}</p>
              </details>
            )}
          </article>
        ))}
        {chat?.question && (
          <div className="mb-3 flex flex-col gap-2">
            <p>{chat.question.text}</p>
            <div className="flex flex-wrap gap-1">
              {chat.question.choices.map((choice) => (
                <Button key={choice.id} onClick={() => onChoice(choice.id, choice.label)}>{choice.label}</Button>
              ))}
            </div>
          </div>
        )}
        {running && <p role="status" className="text-caption text-text-muted">{chat?.external ? (chat.progress || "An external agent is working.") : (chat?.progress || "Working…")}</p>}
        {queued.length > 0 && (
          <div className="mb-3 flex flex-col gap-1">
            <p className="text-caption font-medium text-text">Queued</p>
            {queued.map((item) => (
              <div key={item.id} className="flex items-start gap-1">
                <p className="min-w-0 flex-1 text-caption">
                  {item.scope ? `${item.scope}: ` : ""}{item.message}
                </p>
                {onUnqueue && (
                  <Button variant="ghost" size="badge" aria-label={`Remove queued request: ${item.message}`} onClick={() => void onUnqueue(item.id)}>Remove</Button>
                )}
              </div>
            ))}
            {chat?.paused && !running && onContinue && (
              <Button variant="ghost" className="self-start" onClick={() => void onContinue()}>Continue</Button>
            )}
          </div>
        )}
      </div>
      <form
        className="flex flex-col gap-2 border-t border-border p-3"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <Textarea
          aria-label="Design request"
          placeholder="Describe a change"
          value={text}
          disabled={chat?.available === false}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void send();
            }
            if (e.key === "Escape") {
              e.preventDefault();
              e.currentTarget.blur();
            }
          }}
        />
        {summary && showExploreControls && <p className="text-caption text-text-muted">{summary}</p>}
        <div className="flex flex-wrap items-center gap-2">
          {showExploreControls && (
            <>
              <Button
                type="button"
                disabled={unavailable || exploreIdle}
                focusableWhenDisabled={exploreIdle}
                tooltip={!exploreEnabled ? "Foundations work is a direct edit. Ask in chat." : idle ? "Select a page or component first" : text.trim() ? (scoped ? `Ask for ${constraints.count === 3 ? "three" : constraints.count} alternatives using this request` : `Ask for ${constraints.count === 3 ? "three" : constraints.count} alternatives. The request should name the page or component.`) : `Ask for ${constraints.count === 3 ? "three" : constraints.count} alternatives of this scope`}
                onClick={() => void send("explore")}
              >
                {exploreLabel(constraints.count)}
              </Button>
              <Popover>
                <PopoverTrigger disabled={unavailable || idle} focusableWhenDisabled={idle} tooltip={idle ? "Select a page or component first" : "Layout, density, what may change, and the number of options"}>Constraints</PopoverTrigger>
                <PopoverContent side="top" align="start">
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-col gap-1">
                      <PopoverTitle>Constraints</PopoverTitle>
                      <PopoverDescription>These limits are included in the next requests until you reset them.</PopoverDescription>
                    </div>
                    <div className="flex flex-col gap-1">
                      <p className="text-caption font-medium text-text">Layout</p>
                      <SegmentedControl
                        label="Layout"
                        value={constraints.layout}
                        onChange={setLayout}
                        options={[{ value: "keep", label: "Keep current" }, { value: "change", label: "May change" }]}
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <p className="text-caption font-medium text-text">Density</p>
                      <SegmentedControl
                        label="Density"
                        value={constraints.density}
                        onChange={setDensity}
                        options={[{ value: "keep", label: "Keep" }, { value: "compact", label: "Compact" }, { value: "comfortable", label: "Comfortable" }, { value: "spacious", label: "Spacious" }]}
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <p id="constraint-aspects" className="text-caption font-medium text-text">May change</p>
                      <CheckboxGroup aria-labelledby="constraint-aspects" value={constraints.mayChange} onValueChange={(next) => setMayChange(next)}>
                        {ASPECTS.map((aspect) => (
                          <label key={aspect} className="flex items-center gap-2 text-body text-text">
                            <Checkbox value={aspect} disabled={aspect === "layout" && constraints.layout === "keep"} />
                            {ASPECT_LABELS[aspect]}
                          </label>
                        ))}
                      </CheckboxGroup>
                    </div>
                    <div className="flex flex-col gap-1">
                      <p className="text-caption font-medium text-text">Options</p>
                      <SegmentedControl
                        label="Number of options"
                        value={String(constraints.count)}
                        onChange={setCount}
                        options={COUNTS.map((count) => ({ value: String(count), label: String(count) }))}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <Button type="button" variant="ghost" onClick={() => setConstraints(DEFAULT_SETTINGS)}>Reset</Button>
                      <PopoverClose>Done</PopoverClose>
                    </div>
                  </div>
                </PopoverContent>
              </Popover>
              <Menu>
                <MenuTrigger disabled={unavailable || idle} focusableWhenDisabled={idle} tooltip={idle ? "Select a page or component first" : "Default state, or hover, focus and other states"}>{NODE_STATE_LABELS[focus]}</MenuTrigger>
                <MenuContent side="top" align="start">
                  <MenuRadioGroup name="exploration-state" value={focus} onValueChange={(next) => NODE_STATES.includes(next as NodeState) && setFocus(next as NodeState)}>
                    {NODE_STATES.map((value) => (
                      <MenuRadioItem key={value} value={value} closeOnSelect>
                        <MenuItemIndicator keepMounted>
                          <Check aria-hidden="true" />
                        </MenuItemIndicator>
                        {NODE_STATE_LABELS[value]}
                      </MenuRadioItem>
                    ))}
                  </MenuRadioGroup>
                </MenuContent>
              </Menu>
            </>
          )}
          <span className="flex-1" />
          {running && <IconButton label="Stop" onClick={() => void onStop()}><Square aria-hidden="true" /></IconButton>}
          <Button type="submit" variant="primary" disabled={!text.trim() || chat?.available === false}>Send</Button>
        </div>
      </form>
    </div>
  );
}
