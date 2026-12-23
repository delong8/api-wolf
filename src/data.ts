import type {
  ApiGroup,
  Api,
  AppSettings,
  Environment,
  HistoryEntry,
  RequestSeed,
} from "./types";

export const ENVIRONMENT_SEED: Record<string, Environment> = {
  Sandbox: {
    name: "Sandbox",
    tone: "#f5c65a",
    host: "api.sandbox.atlas.dev",
    vars: [
      { key: "base_url", value: "https://api.sandbox.atlas.dev", secret: false },
      { key: "api_key", value: "sk_test_demo_4f2a9c71", secret: true },
      { key: "account_id", value: "acct_7f21", secret: false },
      { key: "request_id", value: "req_demo_9c2", secret: false },
    ],
  },
  Production: {
    name: "Production",
    tone: "#5ee6a8",
    host: "api.atlas.dev",
    vars: [
      { key: "base_url", value: "https://api.atlas.dev", secret: false },
      { key: "api_key", value: "sk_live_demo_9a73b2e1", secret: true },
      { key: "account_id", value: "acct_live_41", secret: false },
      { key: "request_id", value: "req_demo_4f8", secret: false },
    ],
  },
  Local: {
    name: "Local",
    tone: "#7db7ff",
    host: "localhost:8787",
    vars: [
      { key: "base_url", value: "http://localhost:8787", secret: false },
      { key: "api_key", value: "local_dev_key", secret: true },
      { key: "account_id", value: "acct_local", secret: false },
      { key: "debug", value: "true", secret: false },
    ],
  },
};

export const BASE_GROUPS: ApiGroup[] = [
  {
    id: "payments",
    name: "Payments",
    color: "#f5c65a",
    apis: [
      {
        id: "create-charge", method: "POST", name: "Create charge", path: "/v1/charges", env: "Sandbox",
        tag: "Payment Intents", sendStatus: 200, last: { status: 200, duration: 342, time: "2 min ago" },
        description: "Create a new charge for a customer. Supports idempotent retries, saved payment methods, and automatic receipts.",
      },
      {
        id: "get-balance", method: "GET", name: "Get balance", path: "/v1/balance", env: "Production",
        tag: "Balances", sendStatus: 200, last: { status: 200, duration: 118, time: "11:08" },
        description: "Retrieve the current account balance, grouped by currency and settlement status.",
      },
      {
        id: "list-transactions", method: "GET", name: "List transactions", path: "/v1/transactions", env: "Production",
        tag: "Transactions", sendStatus: 200, last: { status: 200, duration: 526, time: "Yesterday" },
        description: "Return a paginated list of transactions with cursor-based pagination and flexible filters.",
      },
      {
        id: "refund-payment", method: "POST", name: "Refund payment", path: "/v1/refunds", env: "Sandbox",
        tag: "Refunds", sendStatus: 200, last: { status: 200, duration: 231, time: "Yesterday" },
        description: "Refund all or part of a settled charge. Refunds are idempotent when an idempotency key is supplied.",
      },
    ],
  },
  {
    id: "identity",
    name: "Identity",
    color: "#7db7ff",
    apis: [
      {
        id: "exchange-token", method: "POST", name: "Exchange token", path: "/v1/oauth/token", env: "Sandbox",
        tag: "OAuth", sendStatus: 201, last: { status: 201, duration: 204, time: "09:31" },
        description: "Exchange client credentials for a short-lived access token scoped to this workspace.",
      },
      {
        id: "current-session", method: "GET", name: "Current session", path: "/v1/me", env: "Production",
        tag: "Sessions", sendStatus: 200, last: null,
        description: "Inspect the identity, roles, and workspace attached to the current access token.",
      },
      {
        id: "revoke-key", method: "DELETE", name: "Revoke API key", path: "/v1/keys/{key_id}", env: "Production",
        tag: "API keys", sendStatus: 204, last: null,
        description: "Permanently revoke an API key. In-flight requests authenticated with the key are not interrupted.",
      },
    ],
  },
  {
    id: "webhooks",
    name: "Webhooks",
    color: "#c99cff",
    apis: [
      {
        id: "replay-webhook", method: "POST", name: "Replay webhook", path: "/v1/webhooks/replay", env: "Sandbox",
        tag: "Webhooks", sendStatus: 202, last: { status: 202, duration: 88, time: "Yesterday" },
        description: "Re-deliver a stored webhook event to a selected endpoint without duplicating side effects.",
      },
      {
        id: "list-events", method: "GET", name: "List events", path: "/v1/events", env: "Production",
        tag: "Events", sendStatus: 200, last: { status: 200, duration: 194, time: "Yesterday" },
        description: "List webhook events emitted by the workspace, newest first.",
      },
    ],
  },
  {
    id: "platform",
    name: "Platform",
    color: "#5ee6a8",
    apis: [
      {
        id: "service-health", method: "GET", name: "Service health", path: "/v1/health", env: "Local",
        tag: "Health", sendStatus: 200, last: null,
        description: "Check the availability of the API edge, database, and background workers.",
      },
      {
        id: "api-versions", method: "GET", name: "API versions", path: "/v1/versions", env: "Production",
        tag: "Platform", sendStatus: 200, last: null,
        description: "List every API version exposed to this workspace and their lifecycle status.",
      },
      {
        id: "usage-report", method: "GET", name: "Usage report", path: "/v1/usage", env: "Production",
        tag: "Usage", sendStatus: 200, last: { status: 200, duration: 611, time: "Nov 30" },
        description: "Aggregate request volume, error rate, and metered usage over a date range.",
      },
    ],
  },
];

export const COMMON_HEADERS: RequestSeed["headers"] = [
  { key: "Authorization", value: "Bearer {{api_key}}", enabled: true },
  { key: "Content-Type", value: "application/json", enabled: true },
  { key: "X-Atlas-Version", value: "2026-04-10", enabled: true },
];

export const REQUEST_TEMPLATES: Record<string, RequestSeed> = {
  "create-charge": {
    params: [
      { key: "expand[]", value: "latest_charge", enabled: true },
      { key: "idempotency_key", value: "{{request_id}}", enabled: true },
      { key: "capture", value: "true", enabled: false },
    ],
    body: {
      amount: 2400,
      currency: "usd",
      customer: "{{customer_id}}",
      description: "Pro plan · December",
      metadata: { order_id: "ord_8f2c" },
    },
  },
  "get-balance": {
    params: [
      { key: "currency", value: "usd", enabled: true },
      { key: "expand[]", value: "available", enabled: true },
    ],
    body: null,
  },
  "list-transactions": {
    params: [
      { key: "limit", value: "20", enabled: true },
      { key: "starting_after", value: "{{cursor}}", enabled: true },
      { key: "status", value: "succeeded", enabled: true },
    ],
    body: null,
  },
  "refund-payment": {
    params: [{ key: "expand[]", value: "charge", enabled: true }],
    body: { charge: "ch_3Qx8k2F9aZ", amount: 1200, reason: "requested_by_customer" },
  },
  "exchange-token": {
    params: [],
    body: { grant_type: "client_credentials", scope: "payments:write webhooks:read" },
  },
  "current-session": {
    params: [{ key: "include", value: "workspace,roles", enabled: true }],
    body: null,
  },
  "revoke-key": { params: [], body: null },
  "replay-webhook": {
    params: [],
    body: { event_id: "evt_9f2c41", endpoint: "{{base_url}}/webhooks", force: false },
  },
  "list-events": {
    params: [
      { key: "limit", value: "10", enabled: true },
      { key: "type", value: "charge.succeeded", enabled: true },
      { key: "created[gte]", value: "2026-12-01", enabled: false },
    ],
    body: null,
  },
  "service-health": {
    params: [
      { key: "verbose", value: "true", enabled: true },
      { key: "region", value: "us-east-1", enabled: true },
    ],
    body: null,
  },
  "api-versions": { params: [], body: null },
  "usage-report": {
    params: [
      { key: "from", value: "2026-11-01", enabled: true },
      { key: "to", value: "2026-12-01", enabled: true },
      { key: "group_by", value: "endpoint", enabled: true },
    ],
    body: null,
  },
};

export const RESPONSE_BODIES: Record<string, unknown> = {
  "create-charge": {
    id: "ch_3Qx8k2F9aZ", object: "charge", amount: 2400, currency: "usd",
    status: "succeeded", customer: "cus_N7r2x", description: "Pro plan · December",
    livemode: false, receipt_email: "finance@atlas.dev", created: "2026-12-06T12:42:08Z",
  },
  "get-balance": {
    object: "balance", livemode: false,
    available: [{ amount: 1842300, currency: "usd" }],
    pending: [{ amount: 48900, currency: "usd" }],
    connect_reserved: [{ amount: 0, currency: "usd" }],
  },
  "list-transactions": {
    object: "list", url: "/v1/transactions", has_more: true,
    data: [
      { id: "txn_8a2c1", amount: 2400, currency: "usd", status: "succeeded" },
      { id: "txn_8a1f9", amount: 1200, currency: "usd", status: "refunded" },
    ],
  },
  "refund-payment": {
    id: "re_3Qx9m4LkP", object: "refund", amount: 1200, currency: "usd",
    charge: "ch_3Qx8k2F9aZ", reason: "requested_by_customer", status: "succeeded",
  },
  "exchange-token": {
    access_token: "at_demo_8c1f7b02", token_type: "Bearer", expires_in: 3600,
    scope: "payments:write webhooks:read",
  },
  "current-session": {
    id: "usr_5f8c2", object: "user", email: "dev@atlas.dev", name: "Will Lin",
    workspace: { id: "ws_atlas", name: "Atlas Labs", role: "admin" },
  },
  "revoke-key": { id: "key_9d3f", object: "api_key", revoked: true, revoked_at: "2026-12-06T12:42:08Z" },
  "replay-webhook": {
    event_id: "evt_9f2c41", replayed: true, endpoint: "https://api.sandbox.atlas.dev/webhooks",
    delivered_at: "2026-12-06T12:42:08Z", attempts: 1,
  },
  "list-events": {
    object: "list", url: "/v1/events", has_more: false,
    data: [
      { id: "evt_9f2c41", type: "charge.succeeded", created: "2026-12-06T12:42:08Z" },
      { id: "evt_9f1a88", type: "invoice.paid", created: "2026-12-05T18:03:11Z" },
    ],
  },
  "service-health": {
    status: "ok", version: "2026.12.1", region: "us-east-1",
    services: { api: "operational", database: "operational", workers: "degraded" },
    latency_ms: 42,
  },
  "api-versions": {
    object: "list", default: "2026-04-10",
    data: [
      { version: "2026-04-10", status: "current" },
      { version: "2025-09-01", status: "supported" },
    ],
  },
  "usage-report": {
    object: "usage_report", period: { from: "2026-11-01", to: "2026-12-01" },
    requests: 184230, error_rate: 0.0042, p95_latency_ms: 188,
    by_endpoint: [
      { endpoint: "/v1/charges", requests: 92210 },
      { endpoint: "/v1/transactions", requests: 45022 },
    ],
  },
};

export const INITIAL_HISTORY: HistoryEntry[] = [
  { id: "run_01", apiId: "create-charge", method: "POST", name: "Create charge", path: "/v1/charges", status: 200, duration: 342, time: "12:42", date: "Today" },
  { id: "run_02", apiId: "get-balance", method: "GET", name: "Get balance", path: "/v1/balance", status: 200, duration: 118, time: "11:08", date: "Today" },
  { id: "run_03", apiId: "exchange-token", method: "POST", name: "Exchange token", path: "/v1/oauth/token", status: 201, duration: 204, time: "09:31", date: "Today" },
  { id: "run_04", apiId: "list-transactions", method: "GET", name: "List transactions", path: "/v1/transactions", status: 200, duration: 526, time: "17:46", date: "Yesterday" },
  { id: "run_05", apiId: "refund-payment", method: "POST", name: "Refund payment", path: "/v1/refunds", status: 402, duration: 231, time: "17:20", date: "Yesterday" },
  { id: "run_06", apiId: "replay-webhook", method: "POST", name: "Replay webhook", path: "/v1/webhooks/replay", status: 202, duration: 88, time: "15:04", date: "Yesterday" },
];

export const ZOOM_MIN = 50;
export const ZOOM_MAX = 200;

export const DEFAULT_SETTINGS: AppSettings = {
  language: "system",
  theme: "system",
  zoom: 100,
  systemPrompt: "",
  llm: { baseUrl: "", apiKey: "", model: "", apiVersion: "chat-completions" },
  timeout: "30 seconds",
  followRedirects: true,
  verifySSL: true,
  autoIdempotency: true,
  saveHistory: true,
};

export const STATUS_TEXT: Record<number, string> = {
  200: "OK", 201: "Created", 202: "Accepted", 204: "No Content",
  400: "Bad Request", 401: "Unauthorized", 402: "Payment Required",
  403: "Forbidden", 404: "Not Found", 422: "Unprocessable", 500: "Server Error",
};

export const SUGGESTIONS = ["Add an idempotency key", "Explain this request", "Run this request"];

export function findApi(apiId: string, apis: Api[]): Api | undefined {
  return apis.find((api) => api.id === apiId);
}
