import type { AgentAskRequest, AgentAskResponse, AgentStatus } from "../shared/agent-rules";

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
export type RequestTab = "params" | "headers" | "body" | "auth";
export type HistoryFilter = "all" | "api";
export type LanguageSetting = "zh" | "en" | "system";
export type ThemeSetting = "light" | "dark" | "system";
export type LlmConfig = NonNullable<AgentAskRequest["llm"]>;

export interface EnvVariable {
  key: string;
  value: string;
  secret: boolean;
}

export interface Environment {
  name: string;
  tone: string;
  host: string;
  vars: EnvVariable[];
}

export interface LastRun {
  status: number;
  duration: number;
  time: string;
  body?: unknown;
}

export interface Api {
  id: string;
  method: HttpMethod;
  name: string;
  path: string;
  env: string;
  tag: string;
  sendStatus: number;
  last: LastRun | null;
  description: string;
}

export interface ApiGroup {
  id: string;
  name: string;
  color: string;
  apis: Api[];
}

export interface RequestRow {
  id: string;
  key: string;
  value: string;
  enabled: boolean;
}

export interface RequestConfig {
  params: RequestRow[];
  headers: RequestRow[];
  body: Record<string, unknown> | null;
  auth: { type: string; value: string };
}

export interface RequestSeed {
  params?: Array<Omit<RequestRow, "id">>;
  headers?: Array<Omit<RequestRow, "id">>;
  body?: Record<string, unknown> | null;
}

export interface HistoryEntry extends LastRun {
  id: string;
  apiId: string;
  method: HttpMethod;
  name: string;
  path: string;
  date: string;
}

export interface ResponseData {
  apiId: string;
  method: HttpMethod;
  name: string;
  path: string;
  status: number;
  duration: number;
  body: unknown;
}

export interface AppSettings {
  language: LanguageSetting;
  theme: ThemeSetting;
  zoom: number;
  systemPrompt: string;
  llm: LlmConfig;
  timeout: string;
  followRedirects: boolean;
  verifySSL: boolean;
  autoIdempotency: boolean;
  saveHistory: boolean;
}

export type SettingsKey = keyof AppSettings;

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
}

export interface RequestRunPayload {
  apiId: string;
  method: HttpMethod;
  name: string;
  path: string;
  env: string;
  status: number;
  settings: Pick<AppSettings, "timeout" | "followRedirects" | "verifySSL" | "autoIdempotency">;
}

export interface RequestRunResult {
  status: number;
  duration: number;
  body: unknown;
  headers?: Record<string, string>;
  simulated: true;
}

export interface AppInfo {
  versionLabel: string;
  commit: string;
  appVersion: string;
  platform?: string;
  arch?: string;
}

export interface ApiWolfBridge {
  platform?: string;
  getAppInfo(): Promise<AppInfo>;
  getAgentStatus(): Promise<AgentStatus>;
  askPi(payload: AgentAskRequest): Promise<AgentAskResponse>;
  testLlmConfig(config: LlmConfig): Promise<{ ok: boolean; message: string; status?: number }>;
  runRequest(payload: RequestRunPayload): Promise<RequestRunResult>;
}

declare global {
  interface Window {
    apiwolf?: ApiWolfBridge;
  }
}
