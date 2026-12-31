export interface AgentTool {
  name: string;
  description: string;
  parameters: Record<string, { type: "string" | "number" | "boolean" | "strings"; optional?: boolean; description?: string }>;
  execute: (args: Record<string, unknown>) => unknown | Promise<unknown>;
}

export type AgentEvent =
  | { type: "text"; text: string }
  | { type: "progress"; text: string };

export interface AgentRunResult {
  status: "finished" | "cancelled" | "error";
  message?: string;
}

export interface AgentSession {
  id: string;
  send(prompt: string, onEvent: (event: AgentEvent) => void): Promise<AgentRunResult>;
  cancel(): Promise<void>;
  dispose(): Promise<void>;
}

export interface AgentStartOptions {
  cwd: string;
  apiKey?: string;
  model?: string;
  tools: AgentTool[];
}

export interface AgentReady {
  apiKey?: string;
  unavailable?: string;
}

export interface AgentAdapter {
  id: string;
  label: string;
  ready?(projectDir: string): AgentReady;
  failedAuth?(message: string): string | undefined;
  start(options: AgentStartOptions): Promise<AgentSession>;
  resume(id: string, options: AgentStartOptions): Promise<AgentSession>;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  text: string;
  scope?: string;
  detail?: string;
}

export interface ChatChoice {
  id: string;
  label: string;
}

export interface ChatQuestion {
  text: string;
  choices: ChatChoice[];
}

export interface QueuedRequest {
  id: string;
  message: string;
  scope?: string;
}

export interface ChatState {
  available: boolean;
  unavailable?: string;
  running: boolean;
  progress?: string;
  messages: ChatMessage[];
  question?: ChatQuestion;
  focus?: string;
  working?: string[];
  external?: boolean;
  queued?: QueuedRequest[];
  paused?: boolean;
  seq?: number;
}
