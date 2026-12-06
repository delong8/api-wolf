import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../src/App";
import type { ApiWolfBridge } from "../src/types";

function installBridge(): ApiWolfBridge {
  const bridge: ApiWolfBridge = {
    platform: "darwin",
    getAppInfo: vi.fn().mockResolvedValue({
      versionLabel: "261206-abc1234",
      commit: "abc1234",
      appVersion: "0.1.0",
      platform: "darwin",
    }),
    getAgentStatus: vi.fn().mockResolvedValue({
      available: true,
      version: "1.5.0",
      path: "/opt/homebrew/bin/pi",
      mode: "cli",
    }),
    askPi: vi.fn().mockResolvedValue({
      reply: "Explain: POST /v1/charges uses {{api_key}} from Sandbox.",
      source: "pi-cli",
    }),
    runRequest: vi.fn().mockResolvedValue({
      status: 200,
      duration: 103,
      body: { ok: true, id: "ch_test" },
      headers: { "x-request-id": "req_demo_9c2" },
      simulated: true,
    }),
  };
  Object.defineProperty(window, "apiwolf", {
    configurable: true,
    writable: true,
    value: bridge,
  });
  return bridge;
}

describe("apiwolf desktop UI", () => {
  beforeEach(() => {
    localStorage.clear();
    installBridge();
  });

  it("renders the three-column workspace and switches API scenes", async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(screen.getByText("apiwolf")).toBeInTheDocument();
    expect(screen.getByText("Atlas Labs")).toBeInTheDocument();
    expect(screen.getByText("Environment")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Create charge" })).toBeInTheDocument();

    const firstScene = screen.getByTestId("api-scene");
    expect(firstScene).toHaveClass("scene-enter");

    const apiList = screen.getByTestId("collections");
    await user.click(within(apiList).getByRole("button", { name: /Get balance/i }));
    expect(screen.getByRole("heading", { name: "Get balance" })).toBeInTheDocument();
    expect(screen.getByTestId("api-scene")).toHaveClass("scene-enter");
    expect(screen.getByText("Production", { selector: ".env-name" })).toBeInTheDocument();
  });

  it("sends a request through the Electron bridge and records it", async () => {
    const user = userEvent.setup();
    const bridge = installBridge();
    render(<App />);

    await user.click(screen.getByTestId("send-request"));
    expect(await screen.findByRole("status")).toHaveTextContent("200 OK");
    expect(bridge.runRequest).toHaveBeenCalledWith(expect.objectContaining({
      apiId: "create-charge",
      env: "Sandbox",
      status: 200,
    }));
    expect(screen.getByText(/just now/)).toBeInTheDocument();
  });

  it("lets pi add an idempotency header to the active request", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: /Add an idempotency key/i }));
    expect(await screen.findByText((_, element) => element?.tagName === "CODE"
      && (element.textContent || "").includes("Idempotency-Key"), {}, { timeout: 2000 })).toBeInTheDocument();

    const scene = screen.getByTestId("api-scene");
    const headersTab = within(scene).getByRole("button", { name: /Headers/ });
    expect(headersTab).toHaveClass("active");
    expect(within(scene).getByText("Idempotency-Key", { selector: ".prop-key" })).toBeInTheDocument();
  });

  it("routes free-form questions to the pi agent bridge", async () => {
    const user = userEvent.setup();
    const bridge = installBridge();
    render(<App />);

    await user.click(screen.getByRole("button", { name: /Explain this request/i }));
    expect(await screen.findByText(/Explain: POST \/v1\/charges/)).toBeInTheDocument();
    expect(bridge.askPi).toHaveBeenCalledWith(expect.objectContaining({ message: "Explain this request" }));
  });
});
