import { app, BrowserWindow, ipcMain, nativeTheme, shell } from "electron";
import { readFileSync } from "node:fs";
import path from "node:path";
import { PiAgent } from "./pi-agent";
import { simulateRequest, type RequestRunInput } from "./request-runner";

const isDev = Boolean(process.env.VITE_DEV_SERVER_URL);
const agent = new PiAgent();

function readReleaseInfo() {
  const candidates = [
    path.join(process.resourcesPath, "release-info.json"),
    path.join(process.cwd(), "release-info.json"),
  ];
  for (const candidate of candidates) {
    try {
      return JSON.parse(readFileSync(candidate, "utf8")) as Record<string, string>;
    } catch {
      // Try the next location.
    }
  }
  return { versionLabel: `dev-${app.getVersion()}`, commit: "dev", appVersion: app.getVersion() };
}

function createWindow(): void {
  nativeTheme.themeSource = "dark";
  const win = new BrowserWindow({
    width: 1500,
    height: 980,
    minWidth: 1120,
    minHeight: 700,
    show: false,
    backgroundColor: "#0b0c0f",
    titleBarStyle: process.platform === "darwin" ? "hiddenInset" : "default",
    trafficLightPosition: process.platform === "darwin" ? { x: 18, y: 18 } : undefined,
    autoHideMenuBar: process.platform !== "darwin",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.once("ready-to-show", () => win.show());
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) void shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (event, url) => {
    const allowed = isDev ? url.startsWith("http://127.0.0.1:5173") : false;
    if (!allowed) event.preventDefault();
  });

  if (isDev) {
    void win.loadURL(process.env.VITE_DEV_SERVER_URL as string);
  } else {
    void win.loadFile(path.join(__dirname, "../../dist/renderer/index.html"));
  }
}

function registerIpc(): void {
  ipcMain.handle("app:info", () => ({
    ...readReleaseInfo(),
    appVersion: app.getVersion(),
    platform: process.platform,
    arch: process.arch,
  }));
  ipcMain.handle("agent:status", () => agent.getStatus());
  ipcMain.handle("agent:ask", async (_event, payload) => {
    if (!payload || typeof payload.message !== "string") throw new Error("Invalid agent request.");
    return await agent.ask(payload);
  });
  ipcMain.handle("agent:test-config", async (_event, payload) => {
    if (!payload || typeof payload !== "object") throw new Error("Invalid LLM configuration.");
    return await agent.testLlmConfig(payload as Parameters<PiAgent["testLlmConfig"]>[0]);
  });
  ipcMain.handle("request:run", async (_event, payload: RequestRunInput) => {
    if (!payload || typeof payload.apiId !== "string") throw new Error("Invalid request payload.");
    return await simulateRequest(payload);
  });
}

app.whenReady().then(() => {
  registerIpc();
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
