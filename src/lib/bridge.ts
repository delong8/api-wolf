import { buildFallbackReply } from "../../shared/agent-rules";
import type { AgentAskRequest, AgentAskResponse, AgentStatus } from "../../shared/agent-rules";
import type { ApiWolfBridge, AppInfo, RequestRunPayload, RequestRunResult } from "../types";
import { buildResponse, wait } from "./utils";

function localStatus(): AgentStatus {
  return {
    available: false,
    version: null,
    path: null,
    mode: "local",
  };
}

async function localAsk(payload: AgentAskRequest): Promise<AgentAskResponse> {
  await wait(420);
  return { reply: buildFallbackReply(payload), source: "local" };
}

async function localRun(payload: RequestRunPayload): Promise<RequestRunResult> {
  await wait(760);
  return {
    status: payload.status,
    duration: 280 + Math.floor(Math.random() * 190),
    body: buildResponse(payload.apiId, payload.status),
    headers: {
      "content-type": "application/json; charset=utf-8",
      "x-request-id": "req_demo_9c2",
      "x-atlas-version": "2026-04-10",
      "x-ratelimit-remaining": "4821",
      "cache-control": "no-store",
      server: "atlas-edge",
    },
    simulated: true,
  };
}

const browserFallback: ApiWolfBridge = {
  platform: navigator.platform.toLowerCase().includes("mac") ? "darwin" : "win32",
  async getAppInfo(): Promise<AppInfo> {
    return {
      versionLabel: "dev-preview",
      commit: "dev",
      appVersion: "0.1.0",
      platform: navigator.platform,
    };
  },
  async getAgentStatus() {
    return localStatus();
  },
  askPi: localAsk,
  async testLlmConfig() {
    return { ok: false, message: "LLM testing is available in the desktop app." };
  },
  runRequest: localRun,
};

export function getBridge(): ApiWolfBridge {
  return window.apiwolf ?? browserFallback;
}

export function getPlatform(): string {
  return getBridge().platform || (navigator.platform.toLowerCase().includes("mac") ? "darwin" : "win32");
}
