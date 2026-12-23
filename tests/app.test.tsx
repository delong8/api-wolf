import { act, fireEvent, render, screen, within } from "@testing-library/react";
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
    testLlmConfig: vi.fn().mockResolvedValue({ ok: true, message: "LLM reachable (200).", status: 200 }),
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

  it("creates, edits, duplicates and deletes APIs in the targeted group", async () => {
    const user = userEvent.setup();
    render(<App />);
    const group = screen.getByTestId("collections").querySelector<HTMLElement>(".group")!;
    const choose = async (target: Element, name: string) => {
      fireEvent.contextMenu(target);
      await user.click(screen.getByRole("menuitem", { name }));
    };
    await choose(group.querySelector(".group-head")!, "Add API");
    fireEvent.change(screen.getByLabelText("API name"), { target: { value: "Example" } });
    await user.click(screen.getByText("Done"));
    await choose(within(group).getByText("Example"), "Duplicate");
    expect(screen.getByLabelText("API name")).toHaveValue("Example (copy)");
    await choose(within(group).getByText("Example"), "Edit");
    expect(screen.getByLabelText("API name")).toHaveValue("Example");
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    await choose(within(group).getByText("Example (copy)"), "Delete");
    confirm.mockRestore();
    expect(within(group).queryByText("Example (copy)")).toBeNull();
  });

  it("shows application details and returns focus when About closes", async () => {
    const user = userEvent.setup();
    render(<App />);
    const button = screen.getByRole("button", { name: "About" });
    await user.click(button);
    const dialog = within(screen.getByRole("dialog", { name: "About" }));
    for (const value of ["0.1.0", "261206-abc1234", "macOS", "MIT", "Repository"]) {
      expect(dialog.getByText(value)).toBeInTheDocument();
    }
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(button).toHaveFocus();
    await user.click(button);
    await user.click(screen.getByRole("button", { name: "Close About" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("resizes the sidebar at the active zoom, remembers it and resets on double-click", () => {
    localStorage.setItem("apiwolf.settings", JSON.stringify({ zoom: 150 }));
    const view = render(<App />);
    const handle = screen.getByRole("separator", { name: /Resize sidebar/ });
    Object.defineProperty(handle.parentElement!, "offsetWidth", { value: 250 });
    Object.defineProperty(handle, "setPointerCapture", { value: vi.fn() });
    const width = () => screen.getByTestId("app").style.getPropertyValue("--sidebar-width");
    fireEvent.pointerDown(handle, { pointerId: 1, button: 0, clientX: 375 });
    fireEvent.pointerMove(handle, { pointerId: 1, clientX: 450 });
    expect(width()).toBe("300px");
    fireEvent.lostPointerCapture(handle, { pointerId: 1 });
    view.unmount();
    render(<App />);
    expect(width()).toBe("300px");
    fireEvent.doubleClick(screen.getByRole("separator", { name: /Resize sidebar/ }));
    expect(width()).toBe("");
  });

  it("widens the right panel on leftward drag and resets it independently", () => {
    localStorage.setItem("apiwolf.sidebarWidth", "265");
    render(<App />);
    const handle = screen.getByRole("separator", { name: /Resize right sidebar/ });
    Object.defineProperty(handle.parentElement!, "offsetWidth", { value: 300 });
    Object.defineProperty(handle, "setPointerCapture", { value: vi.fn() });
    fireEvent.pointerDown(handle, { pointerId: 2, button: 0, clientX: 900 });
    fireEvent.pointerMove(handle, { pointerId: 2, clientX: 820 });
    fireEvent.lostPointerCapture(handle, { pointerId: 2 });
    expect(localStorage.getItem("apiwolf.railWidth")).toBe("380");
    expect(screen.getByTestId("app").style.getPropertyValue("--rail-width")).toBe("380px");
    fireEvent.doubleClick(handle);
    expect(localStorage.getItem("apiwolf.railWidth")).toBeNull();
    expect(localStorage.getItem("apiwolf.sidebarWidth")).toBe("265");
  });

  it("renders the three-column workspace and switches API scenes", async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(screen.getByText("apiwolf")).toBeInTheDocument();
    expect(screen.queryByText("Atlas Labs")).not.toBeInTheDocument();
    expect(screen.queryByText("PRO")).not.toBeInTheDocument();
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

  it("persists a multiline system prompt and sends it to pi", async () => {
    const user = userEvent.setup();
    const bridge = installBridge();
    const view = render(<App />);
    const prompt = "Explain HTTP.\nUse short examples.";
    await user.click(screen.getByTestId("open-settings"));
    fireEvent.change(screen.getByLabelText("System Prompts"), { target: { value: prompt } });
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    view.unmount();
    render(<App />);
    await user.click(screen.getByRole("button", { name: /Explain this request/i }));
    expect(await screen.findByText(/Explain: POST \/v1\/charges/)).toBeInTheDocument();
    expect(bridge.askPi).toHaveBeenCalledWith(expect.objectContaining({ systemPrompt: prompt }));
  });

  it("edits, persists and tests the configured LLM provider", async () => {
    const user = userEvent.setup();
    const bridge = installBridge();
    const view = render(<App />);
    await user.click(screen.getByTestId("open-settings"));
    const settings = screen.getByRole("dialog");
    await user.type(within(settings).getByLabelText("API Base URL"), "https://llm.example.test/v1");
    await user.type(within(settings).getByLabelText("API Key"), "secret-key");
    await user.type(within(settings).getByLabelText("Model"), "model-test");
    await user.selectOptions(within(settings).getByLabelText("API Version"), "anthropic");
    await user.click(within(settings).getByRole("button", { name: "Test connection" }));
    expect(bridge.testLlmConfig).toHaveBeenCalledWith({
      baseUrl: "https://llm.example.test/v1",
      apiKey: "secret-key",
      model: "model-test",
      apiVersion: "anthropic",
    });
    expect(await within(settings).findByText(/Connection successful/)).toBeInTheDocument();
    await user.click(within(settings).getByRole("button", { name: "Save changes" }));
    expect(JSON.parse(localStorage.getItem("apiwolf.settings") || "{}").llm).toEqual({
      baseUrl: "https://llm.example.test/v1",
      model: "model-test",
      apiVersion: "anthropic",
    });
    view.unmount();
  });

  it("routes free-form questions to the pi agent bridge", async () => {
    const user = userEvent.setup();
    const bridge = installBridge();
    render(<App />);

    await user.click(screen.getByRole("button", { name: /Explain this request/i }));
    expect(await screen.findByText(/Explain: POST \/v1\/charges/)).toBeInTheDocument();
    expect(bridge.askPi).toHaveBeenCalledWith(expect.objectContaining({ message: "Explain this request" }));
  });

  it.each([50, 200])("saves and restores %i%% global zoom", async (zoom) => {
    const user = userEvent.setup();
    const view = render(<App />);
    await user.click(screen.getByTestId("open-settings"));
    const slider = screen.getByRole("slider", { name: "Zoom" });
    expect(slider).toHaveAttribute("min", "50");
    expect(slider).toHaveAttribute("max", "200");
    expect(slider).toHaveValue("100");
    fireEvent.change(slider, { target: { value: String(zoom) } });
    expect(screen.getByTestId("app").style.zoom).toBe("1");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(screen.getByTestId("app").style.zoom).toBe(String(zoom / 100));
    view.unmount();
    render(<App />);
    expect(screen.getByTestId("app").style.zoom).toBe(String(zoom / 100));
  });

  it("drops the retired diagnostics option without resetting other preferences", async () => {
    const user = userEvent.setup();
    localStorage.setItem("apiwolf.settings", JSON.stringify({ diagnostics: true, zoom: 125 }));
    render(<App />);
    await user.click(screen.getByTestId("open-settings"));
    expect(screen.queryByText("Share anonymous diagnostics")).not.toBeInTheDocument();
    const saved = JSON.parse(localStorage.getItem("apiwolf.settings") || "{}");
    expect(saved).not.toHaveProperty("diagnostics");
    expect(saved.zoom).toBe(125);
  });

  it("applies and persists the language and theme settings", async () => {
    const user = userEvent.setup();
    let prefersDark = false;
    const themeListeners = new Set<(event: MediaQueryListEvent) => void>();
    const mediaQuery = {
      get matches() { return prefersDark; },
      media: "(prefers-color-scheme: dark)",
      onchange: null,
      addEventListener: vi.fn((_type: string, listener: (event: MediaQueryListEvent) => void) => {
        themeListeners.add(listener);
      }),
      removeEventListener: vi.fn((_type: string, listener: (event: MediaQueryListEvent) => void) => {
        themeListeners.delete(listener);
      }),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(() => true),
    };
    vi.spyOn(window, "matchMedia").mockReturnValue(mediaQuery as unknown as MediaQueryList);

    const view = render(<App />);
    expect(document.documentElement.dataset.theme).toBe("light");
    await user.click(screen.getByTestId("open-settings"));

    const settings = screen.getByRole("dialog");
    const languageGroup = within(settings).getByRole("group", { name: "Language" });
    const themeGroup = within(settings).getByRole("group", { name: "Theme" });
    expect(within(languageGroup).getAllByRole("button")).toHaveLength(3);
    expect(within(themeGroup).getAllByRole("button")).toHaveLength(3);

    await user.click(within(settings).getByRole("button", { name: "Chinese" }));
    await user.click(within(settings).getByRole("button", { name: "Dark" }));
    await user.click(within(settings).getByRole("button", { name: "Save changes" }));

    expect(document.documentElement.lang).toBe("zh-CN");
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(screen.getByText("全局设置")).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem("apiwolf.settings") || "{}")).toMatchObject({
      language: "zh",
      theme: "dark",
    });

    view.unmount();
    render(<App />);
    expect(screen.getByText("全局设置")).toBeInTheDocument();
    expect(document.documentElement.dataset.theme).toBe("dark");

    await user.click(screen.getByTestId("open-settings"));
    const reopened = screen.getByRole("dialog");
    const themeSelector = within(reopened).getByRole("group", { name: "主题" });
    await user.click(within(themeSelector).getByRole("button", { name: "跟随系统" }));
    await user.click(within(reopened).getByRole("button", { name: "保存更改" }));
    expect(document.documentElement.dataset.theme).toBe("light");

    await act(async () => {
      prefersDark = true;
      themeListeners.forEach((listener) => listener({ matches: true } as MediaQueryListEvent));
    });
    expect(document.documentElement.dataset.theme).toBe("dark");
    vi.restoreAllMocks();
  });

  it("follows live system language changes when language is set to system", async () => {
    let systemLanguage = "en-US";
    Object.defineProperty(navigator, "language", { configurable: true, get: () => systemLanguage });
    render(<App />);

    expect(screen.getByText("Collections")).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("en");

    await act(async () => {
      systemLanguage = "zh-CN";
      window.dispatchEvent(new Event("languagechange"));
    });

    expect(screen.getByText("集合")).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("zh-CN");
    Reflect.deleteProperty(navigator, "language");
  });
});
