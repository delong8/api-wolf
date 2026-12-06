export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface RequestRunInput {
  apiId: string;
  method: HttpMethod;
  name: string;
  path: string;
  env: string;
  status: number;
  settings?: {
    timeout?: string;
    followRedirects?: boolean;
    verifySSL?: boolean;
    autoIdempotency?: boolean;
  };
}

export interface RequestRunResult {
  status: number;
  duration: number;
  body: unknown;
  headers: Record<string, string>;
  simulated: true;
}

const RESPONSE_BODIES: Record<string, unknown> = {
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
    services: { api: "operational", database: "operational", workers: "degraded" }, latency_ms: 42,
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

export function buildResponse(apiId: string, status: number): unknown {
  if (status >= 400) {
    return {
      error: {
        type: status === 402 ? "card_error" : "api_error",
        code: status === 402 ? "card_declined" : "request_failed",
        message: status === 402
          ? "The test card was declined by the issuer."
          : "The request could not be completed.",
        request_id: "req_demo_9c2",
      },
    };
  }
  return RESPONSE_BODIES[apiId] ?? {
    ok: true, status, request_id: "req_demo_9c2", message: "Demo request completed.",
  };
}

export function simulateRequest(input: RequestRunInput, wait = 640): Promise<RequestRunResult> {
  const duration = 280 + Math.floor(Math.random() * 190);
  return new Promise((resolve) => {
    setTimeout(() => {
      resolve({
        status: input.status,
        duration,
        body: buildResponse(input.apiId, input.status),
        headers: {
          "content-type": "application/json; charset=utf-8",
          "x-request-id": "req_demo_9c2",
          "x-atlas-version": "2026-04-10",
          "x-ratelimit-remaining": "4821",
          "cache-control": "no-store",
          server: "atlas-edge",
        },
        simulated: true,
      });
    }, wait);
  });
}
