import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("apiwolf", {
  platform: process.platform,
  getAppInfo: () => ipcRenderer.invoke("app:info"),
  getAgentStatus: () => ipcRenderer.invoke("agent:status"),
  askPi: (payload: unknown) => ipcRenderer.invoke("agent:ask", payload),
  testLlmConfig: (config: unknown) => ipcRenderer.invoke("agent:test-config", config),
  runRequest: (payload: unknown) => ipcRenderer.invoke("request:run", payload),
});
