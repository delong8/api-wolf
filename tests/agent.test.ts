import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { buildFallbackReply, type AgentAskRequest } from "../shared/agent-rules";
import { PiAgent } from "../electron/pi-agent";

const request: AgentAskRequest = {
  message: "Explain this request",
  env: "Sandbox",
  api: {
    id: "create-charge",
    method: "POST",
    name: "Create charge",
    path: "/v1/charges",
    description: "Create a new charge for a customer.",
    env: "Sandbox",
    headers: [{ key: "Authorization", value: "Bearer {{api_key}}", enabled: true }],
    params: [{ key: "expand[]", value: "latest_charge", enabled: true }],
  },
};

describe("pi agent fallback", () => {
  it("explains the selected endpoint and environment", () => {
    const reply = buildFallbackReply(request);
    expect(reply).toContain("POST /v1/charges");
    expect(reply).toContain("Create a new charge");
    expect(reply).toContain("Sandbox");
  });

  it("suggests an idempotency header for retry safety", () => {
    const reply = buildFallbackReply({ ...request, message: "Add an idempotency key" });
    expect(reply).toContain("Idempotency-Key");
    expect(reply).toContain("request_id");
  });

  it("returns a request-aware default reply", () => {
    const reply = buildFallbackReply({ ...request, message: "What should I check first?" });
    expect(reply).toContain("POST /v1/charges");
    expect(reply.length).toBeGreaterThan(40);
  });
});

describe("pi CLI bridge", () => {
  const previous = process.env.PI_BIN;
  let temp: string | null = null;

  afterEach(() => {
    if (previous === undefined) delete process.env.PI_BIN;
    else process.env.PI_BIN = previous;
    if (temp) rmSync(temp, { recursive: true, force: true });
    temp = null;
  });

  it("replaces the default role for custom prompts and restores it for blank input", async () => {
    if (process.platform === "win32") return;
    temp = mkdtempSync(path.join(tmpdir(), "apiwolf-pi-"));
    const bin = path.join(temp, "pi");
    writeFileSync(bin, '#!/bin/sh\nprintf "%s\\n" "$@"\n');
    chmodSync(bin, 0o755);
    process.env.PI_BIN = bin;
    const agent = new PiAgent();
    const systemPrompt = "Explain HTTP.\nUse short examples.";
    const custom = await agent.ask({ ...request, systemPrompt });
    expect(custom.reply).toContain("--system-prompt\n" + systemPrompt + "\n--\n");
    expect(custom.reply).not.toContain("You are pi agent inside apiwolf");
    expect(custom.reply).toContain("POST /v1/charges");
    const reset = await agent.ask({ ...request, systemPrompt: "  \n" });
    expect(reset.reply).toContain("--append-system-prompt\nYou are pi agent inside apiwolf");
  });

  it("returns CLI output when the pi executable succeeds", async () => {
    if (process.platform === "win32") return;
    temp = mkdtempSync(path.join(tmpdir(), "apiwolf-pi-"));
    const bin = path.join(temp, "pi");
    writeFileSync(bin, "#!/bin/sh\necho \"pi says: context loaded\"\n");
    chmodSync(bin, 0o755);
    process.env.PI_BIN = bin;

    const agent = new PiAgent();
    expect(agent.getStatus()).toMatchObject({ available: true, mode: "cli", path: bin });
    const response = await agent.ask(request);
    expect(response).toEqual({ reply: "pi says: context loaded", source: "pi-cli" });
  });
});
