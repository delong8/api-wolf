import { COMMON_HEADERS, REQUEST_TEMPLATES, RESPONSE_BODIES, STATUS_TEXT } from "../data";
import { createTranslator, type UiLocale } from "./i18n";
import type {
  Api,
  ApiGroup,
  ChatMessage,
  HistoryEntry,
  LastRun,
  RequestConfig,
} from "../types";

export function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function flattenApis(groups: ApiGroup[]): Api[] {
  return groups.flatMap((group) => group.apis);
}

export function methodClass(method: string | undefined): string {
  return String(method || "get").toLowerCase();
}

const STATUS_TEXT_ZH: Record<number, string> = {
  200: "成功", 201: "已创建", 202: "已接受", 204: "无内容",
  400: "错误请求", 401: "未授权", 402: "需要支付",
  403: "禁止访问", 404: "未找到", 422: "无法处理", 500: "服务器错误",
};

export function statusLabel(status: number, locale: UiLocale = "en"): string {
  const text = locale === "zh" ? STATUS_TEXT_ZH[status] || STATUS_TEXT[status] : STATUS_TEXT[status];
  return `${status} ${text || ""}`.trim();
}

export function makeRequestConfig(api: Pick<Api, "id">): RequestConfig {
  const template = REQUEST_TEMPLATES[api.id] || { params: [], body: null };
  const addIds = (rows: Array<{ key: string; value: string; enabled?: boolean }> | undefined, kind: string) =>
    (rows || []).map((row, index) => ({
      ...row,
      id: `${api.id}-${kind}-${index}`,
      enabled: row.enabled !== false,
    }));
  return {
    params: addIds(template.params, "param"),
    headers: addIds(template.headers || COMMON_HEADERS, "header"),
    body: template.body ? clone(template.body) : null,
    auth: { type: "Bearer token", value: "{{api_key}}" },
  };
}

export function makeInitialRequestStore(groups: ApiGroup[]): Record<string, RequestConfig> {
  const store: Record<string, RequestConfig> = {};
  flattenApis(groups).forEach((api) => { store[api.id] = makeRequestConfig(api); });
  return store;
}

export function makeInitialRuns(groups: ApiGroup[]): Record<string, LastRun | null> {
  const runs: Record<string, LastRun | null> = {};
  flattenApis(groups).forEach((api) => { runs[api.id] = api.last ? clone(api.last) : null; });
  return runs;
}

export function buildResponse(apiId: string, status: number): unknown {
  if (status >= 400) {
    return {
      error: {
        type: status === 402 ? "card_error" : "api_error",
        code: status === 402 ? "card_declined" : "request_failed",
        message: status === 402 ? "The test card was declined by the issuer." : "The request could not be completed.",
        request_id: "req_demo_9c2",
      },
    };
  }
  return RESPONSE_BODIES[apiId] || {
    ok: true, status, request_id: "req_demo_9c2", message: "Demo request completed.",
  };
}

export function maskSecret(value: string): string {
  return `••••••••••${String(value || "").slice(-4)}`;
}

export function initialChat(api: Api, envName: string, locale: UiLocale = "en"): ChatMessage[] {
  const t = createTranslator(locale);
  return [{
    id: `welcome-${api.id}`,
    role: "assistant",
    content: t("chat.welcome", { method: api.method, path: api.path, env: envName }),
  }];
}

export function groupHistory(items: HistoryEntry[]): Array<{ date: string; items: HistoryEntry[] }> {
  const groups: Array<{ date: string; items: HistoryEntry[] }> = [];
  items.forEach((item) => {
    let group = groups.find((entry) => entry.date === item.date);
    if (!group) {
      group = { date: item.date, items: [] };
      groups.push(group);
    }
    group.items.push(item);
  });
  return groups;
}

export function byteSize(value: unknown): string {
  const size = new Blob([JSON.stringify(value, null, 2)]).size;
  return size < 1024 ? `${size} B` : `${(size / 1024).toFixed(1)} KB`;
}

export function clockNow(locale: UiLocale = "en"): string {
  return new Date().toLocaleTimeString(locale === "zh" ? "zh-CN" : "en-US", { hour: "2-digit", minute: "2-digit" });
}

export function copyToClipboard(value: string, done: (error?: string) => void): void {
  const fallback = () => {
    try {
      const area = document.createElement("textarea");
      area.value = value;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      document.body.removeChild(area);
      done();
    } catch {
      done("Copy is unavailable in this browser.");
    }
  };
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(value).then(() => done()).catch(fallback);
  } else {
    fallback();
  }
}

export function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
