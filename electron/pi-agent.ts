import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { buildFallbackReply } from "../shared/agent-rules";
import type { AgentAskRequest, AgentAskResponse, AgentStatus } from "../shared/agent-rules";

export type { AgentAskRequest, AgentAskResponse, AgentStatus } from "../shared/agent-rules";

const SYSTEM_PROMPT = [
  "You are pi agent inside apiwolf, a desktop HTTP API client.",
  "Answer in one to three concise sentences. Use inline code for identifiers, methods and paths.",
  "You can explain the current request, suggest headers or parameters, and help debug responses.",
  "The host app applies request edits; do not claim you executed a request unless the host did so.",
  "Never reveal credentials or secret values.",
].join(" ");

function findOnPath(command: string): string | null {
  const finder = process.platform === "win32" ? "where" : "which";
  const result = spawnSync(finder, [command], { encoding: "utf8", timeout: 3000 });
  if (result.status !== 0) return null;
  return result.stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find(Boolean) ?? null;
}

function resolvePiBinary(): string | null {
  const configured = process.env.PI_BIN?.trim();
  if (configured && existsSync(configured)) return configured;
  const found = findOnPath("pi");
  if (found) return found;
  const home = homedir();
  const candidates = process.platform === "win32"
    ? [
        path.join(process.env.LOCALAPPDATA || "", "Programs", "pi", "pi.exe"),
        path.join(process.env.APPDATA || "", "npm", "pi.cmd"),
        path.join(home, "AppData", "Local", "Programs", "pi", "pi.exe"),
      ]
    : [
        "/opt/homebrew/bin/pi",
        "/usr/local/bin/pi",
        path.join(home, ".local", "bin", "pi"),
        path.join(home, ".pi", "bin", "pi"),
        path.join(home, ".npm-global", "bin", "pi"),
      ];
  const installed = candidates.find((candidate) => candidate && existsSync(candidate));
  if (installed) return installed;
  const localBin = path.join(process.cwd(), "node_modules", ".bin", process.platform === "win32" ? "pi.cmd" : "pi");
  return existsSync(localBin) ? localBin : null;
}

function stripAnsi(value: string): string {
  return value.replace(/\u001b\[[0-?]*[ -/]*[@-~]/g, "").trim();
}

function buildPrompt(request: AgentAskRequest): string {
  const api = request.api;
  const headers = api.headers
    .filter((row) => row.enabled)
    .map((row) => `${row.key}: ${row.value}`)
    .join("\n");
  const params = api.params
    .filter((row) => row.enabled)
    .map((row) => `${row.key}=${row.value}`)
    .join("&");
  return [
    `Workspace environment: ${request.env}`,
    `Current API: ${api.method} ${api.path} (${api.name})`,
    `Description: ${api.description}`,
    `Enabled headers:\n${headers || "(none)"}`,
    `Enabled params: ${params || "(none)"}`,
    "",
    `User message: ${request.message}`,
  ].join("\n");
}

export class PiAgent {
  private statusCache: AgentStatus | null = null;
  private unavailableUntil = 0;
  private lastFailure = "";

  private configuredEndpoint(config: NonNullable<AgentAskRequest["llm"]>): string {
    const url = new URL(config.baseUrl.trim());
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if ((url.protocol !== "https:" && !(local && url.protocol === "http:")) || url.username || url.password || url.search || url.hash) throw new Error("Invalid endpoint");
    const base = url.href.replace(/\/+$/, "");
    const suffix = { "chat-completions": "/chat/completions", responses: "/responses", response: "/response", anthropic: "/messages" }[config.apiVersion];
    if (typeof suffix !== "string") throw new Error("Invalid protocol");
    if (base.endsWith(suffix)) return base;
    return base + suffix;
  }

  private async requestConfiguredLlm(config: NonNullable<AgentAskRequest["llm"]>, request?: AgentAskRequest): Promise<AgentAskResponse> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), request ? 30_000 : 15_000);
    try {
      const prompt = request ? buildPrompt(request) : "Reply with OK.";
      const system = request ? request.systemPrompt?.trim() || SYSTEM_PROMPT : undefined;
      const headers: Record<string, string> = { "content-type": "application/json" };
      let body: Record<string, unknown>;
      if (config.apiVersion === "anthropic") {
        headers["x-api-key"] = config.apiKey;
        headers["anthropic-version"] = "2023-06-01";
        body = { model: config.model, max_tokens: request ? 1024 : 32, system, messages: [{ role: "user", content: prompt }] };
      } else {
        headers.authorization = "Bearer " + config.apiKey;
        body = config.apiVersion !== "chat-completions"
          ? { model: config.model, instructions: system, input: prompt }
          : { model: config.model, messages: [...(system ? [{ role: "system", content: system }] : []), { role: "user", content: prompt }] };
      }
      const response = await fetch(this.configuredEndpoint(config), { method: "POST", redirect: "error", headers, body: JSON.stringify(body), signal: controller.signal });
      if (!response.ok) throw new Error("HTTP " + response.status);
      type Block = { text?: string };
      const data = await response.json() as { choices?: Array<{ message?: { content?: string } }>; output_text?: string; output?: Array<{ content?: Block[] }>; content?: Block[] };
      const reply = config.apiVersion === "anthropic" ? data.content?.map(item => item.text).join("")
        : config.apiVersion === "chat-completions" ? data.choices?.[0]?.message?.content
        : data.output_text || data.output?.flatMap(item => item.content || []).map(item => item.text).join("");
      if (typeof reply !== "string" || !reply.trim()) throw new Error("Invalid reply");
      return { reply, source: "provider" };
    } finally { clearTimeout(timer); }
  }

  async testLlmConfig(config: NonNullable<AgentAskRequest["llm"]>): Promise<{ ok: boolean; message: string; status?: number }> {
    if (!config.baseUrl.trim() || !config.apiKey.trim() || !config.model.trim()) return { ok: false, message: "Base URL, API key and model are required." };
    try {
      await this.requestConfiguredLlm(config);
      return { ok: true, message: "Connected" };
    } catch (error) {
      const status = error instanceof Error && /^HTTP \d{3}$/.test(error.message) ? Number(error.message.slice(5)) : undefined;
      return { ok: false, status, message: "Connection failed" };
    }
  }

  getStatus(): AgentStatus {
    if (this.statusCache) return this.statusCache;
    const binary = resolvePiBinary();
    if (!binary) {
      this.statusCache = { available: false, version: null, path: null, mode: "local" };
      return this.statusCache;
    }
    const result = spawnSync(binary, ["--version"], { encoding: "utf8", timeout: 4000, env: { ...process.env, NO_COLOR: "1" } });
    const version = stripAnsi(result.stdout || "").split(/\r?\n/)[0] || null;
    this.statusCache = {
      available: result.status === 0,
      version,
      path: binary,
      mode: result.status === 0 ? "cli" : "local",
    };
    return this.statusCache;
  }

  async ask(request: AgentAskRequest): Promise<AgentAskResponse> {
    const message = request.message.trim();
    if (!message) throw new Error("A message is required.");
    if (request.llm?.baseUrl.trim() && request.llm.apiKey.trim() && request.llm.model.trim()) {
      try { return await this.requestConfiguredLlm(request.llm, request); }
      catch { return { reply: buildFallbackReply(request), source: "local", detail: "Configured LLM request failed" }; }
    }
    const status = this.getStatus();
    if (!status.available || !status.path || Date.now() < this.unavailableUntil) {
      return { reply: buildFallbackReply(request), source: "local", detail: this.lastFailure || undefined };
    }

    const customPrompt = typeof request.systemPrompt === "string" ? request.systemPrompt.trim() : "";
    const args = [
      "--print",
      "--no-session",
      "--no-tools",
      "--no-extensions",
      "--no-skills",
      "--no-prompt-templates",
      "--no-context-files",
      "--no-mcp",
      "--no-approve",
      customPrompt ? "--system-prompt" : "--append-system-prompt",
      customPrompt || SYSTEM_PROMPT,
      "--",
      buildPrompt(request),
    ];

    return await new Promise<AgentAskResponse>((resolve) => {
      let stdout = "";
      let stderr = "";
      let settled = false;
      const child = spawn(status.path as string, args, {
        cwd: process.cwd(),
        env: { ...process.env, NO_COLOR: "1", CI: "1" },
        stdio: ["ignore", "pipe", "pipe"],
      });
      const finish = (response: AgentAskResponse) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(response);
      };
      const timer = setTimeout(() => {
        child.kill("SIGTERM");
        this.lastFailure = "pi CLI timed out";
        this.unavailableUntil = Date.now() + 30_000;
        finish({ reply: buildFallbackReply(request), source: "local", detail: this.lastFailure });
      }, 30_000);

      child.stdout?.on("data", (chunk: Buffer) => { stdout += chunk.toString("utf8"); });
      child.stderr?.on("data", (chunk: Buffer) => { stderr += chunk.toString("utf8"); });
      child.on("error", (error) => {
        this.lastFailure = error.message;
        this.unavailableUntil = Date.now() + 60_000;
        finish({ reply: buildFallbackReply(request), source: "local", detail: this.lastFailure });
      });
      child.on("close", (code) => {
        const reply = stripAnsi(stdout);
        if (code === 0 && reply) {
          finish({ reply, source: "pi-cli" });
          return;
        }
        const diagnostic = stripAnsi(stderr || stdout).split(/\r?\n/).slice(-2).join(" ").trim();
        this.lastFailure = diagnostic || `pi CLI exited with code ${String(code)}`;
        this.unavailableUntil = Date.now() + 60_000;
        finish({ reply: buildFallbackReply(request), source: "local", detail: this.lastFailure });
      });
    });
  }
}
