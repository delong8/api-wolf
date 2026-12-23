export type AgentSource = "pi-cli" | "local" | "provider";

export interface AgentApiContext {
  id: string;
  method: string;
  name: string;
  path: string;
  description: string;
  env: string;
  headers: Array<{ key: string; value: string; enabled: boolean }>;
  params: Array<{ key: string; value: string; enabled: boolean }>;
}

export interface AgentAskRequest {
  message: string;
  systemPrompt?: string;
  api: AgentApiContext;
  env: string;
  llm?: {
    baseUrl: string;
    apiKey: string;
    model: string;
    apiVersion: "chat-completions" | "response" | "responses" | "anthropic";
  };
}

export interface AgentAskResponse {
  reply: string;
  source: AgentSource;
  detail?: string;
}

export interface AgentStatus {
  available: boolean;
  version: string | null;
  path: string | null;
  mode: "cli" | "local";
}

export function buildFallbackReply(request: AgentAskRequest): string {
  const lower = request.message.toLowerCase();
  const api = request.api;
  const identity = `${api.method} ${api.path}`;

  if (lower.includes("idempotency") || (lower.includes("header") && /(add|set)/.test(lower))) {
    return `Add an \`Idempotency-Key: {{request_id}}\` header. It reuses the ${request.env} request id so retries are safe.`;
  }
  if (lower.includes("run") || lower.includes("send") || lower.includes("execute")) {
    return `I can run \`${identity}\` against ${request.env}. The result will appear in History with its status and latency.`;
  }
  if (lower.includes("explain") || lower.includes("what") || lower.includes("contract")) {
    return `\`${identity}\` ${api.description} Tokens such as \`{{api_key}}\` and \`{{base_url}}\` resolve from the ${request.env} environment before sending.`;
  }
  if (lower.includes("test") || lower.includes("assert")) {
    return `For \`${identity}\`, assert a 2xx status first, then check the response fields used by your client. I can help shape those assertions.`;
  }
  if (lower.includes("error") || lower.includes("fail") || lower.includes("402")) {
    return `Start with the response status and \`request_id\`, then compare enabled headers and parameters. For \`${identity}\`, retry only mutating calls with an idempotency key.`;
  }
  return `I have context on \`${identity}\` in ${request.env}. I can explain the contract, suggest headers or parameters, or help you review the latest response.`;
}
