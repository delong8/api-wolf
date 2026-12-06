import { describe, expect, it } from "vitest";
import { buildResponse, simulateRequest } from "../electron/request-runner";

describe("Electron request runner", () => {
  it("returns the seeded response for a successful API", () => {
    const body = buildResponse("create-charge", 200) as Record<string, unknown>;
    expect(body).toMatchObject({ object: "charge", amount: 2400, status: "succeeded" });
  });

  it("returns a structured error for declined requests", () => {
    const body = buildResponse("refund-payment", 402) as { error: Record<string, unknown> };
    expect(body.error).toMatchObject({ code: "card_declined", request_id: "req_demo_9c2" });
  });

  it("simulates a run with status, latency and headers", async () => {
    const result = await simulateRequest({
      apiId: "get-balance",
      method: "GET",
      name: "Get balance",
      path: "/v1/balance",
      env: "Production",
      status: 200,
    }, 0);
    expect(result.simulated).toBe(true);
    expect(result.status).toBe(200);
    expect(result.duration).toBeGreaterThanOrEqual(280);
    expect(result.headers["x-request-id"]).toBe("req_demo_9c2");
    expect(result.body).toMatchObject({ object: "balance" });
  });
});
