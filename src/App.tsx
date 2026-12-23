import { useEffect, useMemo, useRef, useState } from "react";
import { buildFallbackReply, type AgentStatus } from "../shared/agent-rules";
import { DEFAULT_SETTINGS, BASE_GROUPS, ENVIRONMENT_SEED, INITIAL_HISTORY, ZOOM_MIN, ZOOM_MAX } from "./data";
import { AboutModal, SettingsModal, ResponseModal } from "./components/Modals";
import { SidebarDivider } from "./components/SidebarDivider";
import { Icon, JsonBlock, Logo, MethodBadge, RichText, TemplateValue } from "./components/Icon";
import { getBridge } from "./lib/bridge";
import {
  createTranslator,
  formatHistoryDate,
  formatRunTime,
  localizedGroupName,
  resolveLocale,
} from "./lib/i18n";
import { applyTheme } from "./lib/theme";
import {
  buildResponse,
  byteSize,
  clockNow,
  clone,
  copyToClipboard,
  flattenApis,
  groupHistory,
  initialChat,
  makeInitialRequestStore,
  makeInitialRuns,
  makeRequestConfig,
  maskSecret,
  statusLabel,
  wait,
} from "./lib/utils";
import type {
  Api,
  AppInfo,
  AppSettings,
  ChatMessage,
  Environment,
  HistoryEntry,
  HistoryFilter,
  LastRun,
  RequestConfig,
  RequestRunResult,
  RequestTab,
  ResponseData,
  SettingsKey,
  LlmConfig,
} from "./types";

function readStoredSettings(): AppSettings {
  try {
    const raw = localStorage.getItem("apiwolf.settings");
    if (!raw) return DEFAULT_SETTINGS;
    const stored = JSON.parse(raw) as Partial<AppSettings> & { diagnostics?: boolean };
    delete stored.diagnostics;
    const zoom = typeof stored.zoom === "number" && Number.isFinite(stored.zoom)
      ? Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(stored.zoom)))
      : DEFAULT_SETTINGS.zoom;
    const systemPrompt = typeof stored.systemPrompt === "string" ? stored.systemPrompt : "";
    const llm = { ...DEFAULT_SETTINGS.llm, ...stored.llm, apiKey: "" };
    return { ...DEFAULT_SETTINGS, ...stored, zoom, systemPrompt, llm };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function messageId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export default function App() {
  const [allGroups, setAllGroups] = useState(BASE_GROUPS);
  const [editing, setEditing] = useState(false);
  const [menu, setMenu] = useState<{ groupId: string; api?: Api; x: number; y: number } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [selectedId, setSelectedId] = useState("create-charge");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [query, setQuery] = useState("");
  const [environments, setEnvironments] = useState<Record<string, Environment>>(() => clone(ENVIRONMENT_SEED));
  const [activeEnvKey, setActiveEnvKey] = useState("Sandbox");
  const [envByApi, setEnvByApi] = useState<Record<string, string>>({});
  const [envMenuOpen, setEnvMenuOpen] = useState(false);
  const [revealedVars, setRevealedVars] = useState<Record<string, boolean>>({});
  const [requestStore, setRequestStore] = useState<Record<string, RequestConfig>>(() => makeInitialRequestStore(BASE_GROUPS));
  const [activeTab, setActiveTab] = useState<RequestTab>("params");
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [lastRuns, setLastRuns] = useState<Record<string, LastRun | null>>(() => makeInitialRuns(BASE_GROUPS));
  const [history, setHistory] = useState<HistoryEntry[]>(INITIAL_HISTORY);
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>("all");
  const [settings, setSettings] = useState<AppSettings>(readStoredSettings);
  const [draftSettings, setDraftSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const aboutButton = useRef<HTMLButtonElement>(null);
  const [responseData, setResponseData] = useState<ResponseData | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [conversations, setConversations] = useState<Record<string, ChatMessage[]>>({});
  const [typingByApi, setTypingByApi] = useState<Record<string, boolean>>({});
  const [chatInput, setChatInput] = useState("");
  const [favorites, setFavorites] = useState<Set<string>>(() => new Set(["create-charge"]));
  const [draftCounter, setDraftCounter] = useState(1);
  const [agentStatus, setAgentStatus] = useState<AgentStatus>({ available: false, version: null, path: null, mode: "local" });
  const [agentNote, setAgentNote] = useState("");
  const [appInfo, setAppInfo] = useState<AppInfo | null>(null);
  const [preferredLanguage, setPreferredLanguage] = useState(() => (
    typeof navigator !== "undefined" ? navigator.language : "en"
  ));
  const searchRef = useRef<HTMLInputElement>(null);
  const selectedItemRef = useRef<HTMLButtonElement>(null);
  const envMenuRef = useRef<HTMLDivElement>(null);
  const chatBodyRef = useRef<HTMLDivElement>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sendingRef = useRef<string | null>(null);

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const outside = (event: Event) => {
      if (!menuRef.current?.contains(event.target as Node)) close();
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("scroll", close, true);
    window.addEventListener("blur", close);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("scroll", close, true);
      window.removeEventListener("blur", close);
      window.removeEventListener("resize", close);
    };
  }, [menu]);

  const openMenu = (event: React.MouseEvent, groupId: string, api?: Api) => {
    event.preventDefault();
    const scale = settings.zoom / 100;
    setMenu({ groupId, api,
      x: Math.max(0, Math.min(event.clientX / scale, window.innerWidth / scale - 154)),
      y: Math.max(0, Math.min(event.clientY / scale, window.innerHeight / scale - (api ? 106 : 46))),
    });
  };
  const allApis = useMemo(() => flattenApis(allGroups), [allGroups]);
  const locale = resolveLocale(settings.language, preferredLanguage);
  const t = useMemo(() => createTranslator(locale), [locale]);
  const selectedApi = allApis.find((api) => api.id === selectedId) ?? allApis[0] as Api;
  const selectedGroup = allGroups.find((group) => group.apis.some((api) => api.id === selectedApi.id));
  const requestConfig = requestStore[selectedApi.id] || makeRequestConfig(selectedApi);
  const currentEnv = environments[activeEnvKey] || environments.Sandbox;
  const baseUrl = currentEnv.vars.find((item) => item.key === "base_url")?.value || `https://${currentEnv.host}`;
  const currentRun = lastRuns[selectedApi.id] || null;
  const isSending = sendingId === selectedApi.id;
  const hasBody = Boolean(requestConfig.body);
  const requestTabs: Array<{ id: RequestTab; label: string; count?: number }> = [
    { id: "params", label: t("app.tabParams"), count: requestConfig.params.length },
    { id: "headers", label: t("app.tabHeaders"), count: requestConfig.headers.length },
    ...(hasBody ? [{ id: "body" as const, label: t("app.tabBody") }] : []),
    { id: "auth", label: t("app.tabAuth") },
  ];
  const activeRows = activeTab === "headers" ? requestConfig.headers : requestConfig.params;
  const isFav = favorites.has(selectedApi.id);
  const messages = conversations[selectedApi.id] || initialChat(selectedApi, activeEnvKey, locale);
  const isTyping = Boolean(typingByApi[selectedApi.id]);
  const showSuggestions = messages.length <= 1 && !isTyping;
  const normalizedQuery = query.trim().toLowerCase();
  const visibleGroups = useMemo(() => {
    if (!normalizedQuery) return allGroups;
    return allGroups
      .map((group) => ({
        ...group,
        apis: group.apis.filter((api) => `${localizedGroupName(group.id, group.name, t)} ${group.name} ${api.name} ${api.method} ${api.path} ${api.tag}`.toLowerCase().includes(normalizedQuery)),
      }))
      .filter((group) => group.apis.length > 0);
  }, [allGroups, normalizedQuery, t]);
  const visibleHistory = historyFilter === "api" ? history.filter((item) => item.apiId === selectedApi.id) : history;
  const historyGroups = groupHistory(visibleHistory);
  const selectedApiHistoryCount = history.filter((item) => item.apiId === selectedApi.id).length;
  const suggestions = [
    t("chat.suggestionIdempotency"),
    t("chat.suggestionExplain"),
    t("chat.suggestionRun", { env: activeEnvKey }),
  ];

  const notify = (message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2800);
  };

  useEffect(() => {
    try {
      const { baseUrl, model, apiVersion } = settings.llm;
      localStorage.setItem("apiwolf.settings", JSON.stringify({ ...settings, llm: { baseUrl, model, apiVersion } }));
    } catch {
      // Settings persistence is best-effort in restricted browser contexts.
    }
  }, [settings]);

  useEffect(() => applyTheme(settings.theme), [settings.theme]);

  useEffect(() => {
    document.documentElement.lang = locale === "zh" ? "zh-CN" : "en";
  }, [locale]);

  useEffect(() => {
    const handleLanguageChange = () => setPreferredLanguage(navigator.language);
    window.addEventListener("languagechange", handleLanguageChange);
    return () => window.removeEventListener("languagechange", handleLanguageChange);
  }, []);

  useEffect(() => {
    let active = true;
    void getBridge().getAgentStatus().then((status) => {
      if (!active) return;
      setAgentStatus(status);
      setAgentNote("");
    }).catch(() => {
      if (active) setAgentNote("");
    });
    void getBridge().getAppInfo().then((info) => { if (active) setAppInfo(info); }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  const copyValue = (value: string, label: string) => {
    copyToClipboard(String(value), (error) => notify(error || label));
  };

  const selectApi = (api: Api) => {
    setEditing(false);
    setSelectedId(api.id);
    setActiveEnvKey(envByApi[api.id] || api.env);
    setActiveTab("params");
    setEnvMenuOpen(false);
    setQuery("");
  };

  const toggleGroup = (groupId: string) => setCollapsed((prev) => ({ ...prev, [groupId]: !prev[groupId] }));

  const toggleFavorite = () => {
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(selectedApi.id)) next.delete(selectedApi.id);
      else next.add(selectedApi.id);
      return next;
    });
  };

  const updateApi = (changes: Partial<Pick<Api, "method" | "name" | "path" | "description">>) => {
    setAllGroups((groups) => groups.map((group) => group.id !== selectedGroup?.id ? group : {
      ...group, apis: group.apis.map((api) => api.id === selectedId ? { ...api, ...changes } : api),
    }));
  };

  const addApi = (groupId = "scratch", source?: Api) => {
    const number = draftCounter;
    const id = messageId("draft");
    const api: Api = source ? {
      ...source, id, name: t("app.copyName", { name: source.name }),
      env: envByApi[source.id] || source.env, last: null,
    } : {
      id,
      method: "GET",
      name: t("app.newRequestName", { number }),
      path: "/v1/untitled",
      env: activeEnvKey,
      tag: "Draft",
      sendStatus: 200,
      last: null,
      description: t("app.newRequestDescription"),
    };
    setAllGroups((groups) => groups.some((group) => group.id === groupId)
      ? groups.map((group) => group.id === groupId ? { ...group, apis: [...group.apis, api] } : group)
      : [...groups, { id: "scratch", name: "Scratchpad", color: "#98a0ad", apis: [api] }]);
    setRequestStore((prev) => ({ ...prev, [id]: source ? clone(prev[source.id] || makeRequestConfig(source)) : makeRequestConfig(api) }));
    setLastRuns((prev) => ({ ...prev, [api.id]: null }));
    selectApi(api);
    setEditing(true);
    setCollapsed((prev) => ({ ...prev, [groupId]: false }));
    if (!source) setDraftCounter(number + 1);
    if (!source && groupId === "scratch") notify(t("app.newRequestAdded"));
  };

  const deleteApi = (api: Api) => {
    if (!window.confirm(t("app.confirmDelete", { name: api.name }))) return;
    setAllGroups((groups) => groups.map((group) => ({
      ...group, apis: group.apis.filter((item) => item.id !== api.id),
    })));
    setRequestStore((prev) => {
      const next = { ...prev };
      delete next[api.id];
      return next;
    });
    if (api.id === selectedId) {
      const next = allApis.find((item) => item.id !== api.id);
      if (next) selectApi(next);
      else addApi(selectedGroup?.id);
    }
  };

  const openSettings = () => {
    setDraftSettings(settings);
    setSettingsOpen(true);
  };

  const saveSettings = () => {
    const { baseUrl, model, apiKey, apiVersion } = draftSettings.llm;
    setSettings({ ...draftSettings, llm: { baseUrl: baseUrl.trim(), model: model.trim(), apiKey: apiKey.trim(), apiVersion } });
    setAgentNote("");
    setSettingsOpen(false);
    const nextT = createTranslator(resolveLocale(draftSettings.language, preferredLanguage));
    notify(nextT("app.settingsSaved"));
  };

  const testLlm = async (config: LlmConfig): Promise<{ ok: boolean; message: string }> => {
    const { baseUrl, model, apiKey, apiVersion } = config;
    if (!baseUrl.trim() || !model.trim() || !apiKey.trim()) return { ok: false, message: t("settings.required") };
    if (!window.apiwolf) return { ok: false, message: t("settings.desktop") };
    try {
      const { ok, status } = await getBridge().testLlmConfig({ baseUrl: baseUrl.trim(), model: model.trim(), apiKey: apiKey.trim(), apiVersion });
      return { ok, message: (ok ? t("settings.connected") : t("settings.failed")) + (status ? " (HTTP " + status + ")" : "") };
    } catch {
      return { ok: false, message: t("settings.failed") };
    }
  };

  const chooseEnv = (key: string) => {
    setActiveEnvKey(key);
    setEnvByApi((prev) => ({ ...prev, [selectedApi.id]: key }));
    setEnvMenuOpen(false);
    setConversations((prev) => {
      const messagesForApi = prev[selectedApi.id];
      if (!messagesForApi || messagesForApi.length === 1) {
        return { ...prev, [selectedApi.id]: initialChat(selectedApi, key, locale) };
      }
      return prev;
    });
    notify(t("app.envSwitched", { env: key }));
  };

  const toggleReveal = (key: string) => {
    const identity = `${activeEnvKey}:${key}`;
    setRevealedVars((prev) => ({ ...prev, [identity]: !prev[identity] }));
  };

  const addEnvVar = () => {
    setEnvironments((prev) => {
      const env = prev[activeEnvKey];
      return {
        ...prev,
        [activeEnvKey]: {
          ...env,
          vars: [...env.vars, { key: `variable_${env.vars.length + 1}`, value: "value", secret: false }],
        },
      };
    });
    notify(t("app.envVarAdded"));
  };

  const showResponse = (entry: HistoryEntry, fallbackApi?: Api) => {
    const source = fallbackApi || allApis.find((api) => api.id === entry.apiId) || selectedApi;
    setResponseData({
      apiId: entry.apiId || source.id,
      method: entry.method || source.method,
      name: entry.name || source.name,
      path: entry.path || source.path,
      status: entry.status,
      duration: entry.duration,
      body: entry.body || buildResponse(entry.apiId || source.id, entry.status),
    });
  };

  const showCurrentResponse = () => {
    if (!currentRun) return;
    setResponseData({
      apiId: selectedApi.id,
      method: selectedApi.method,
      name: selectedApi.name,
      path: selectedApi.path,
      status: currentRun.status,
      duration: currentRun.duration,
      body: currentRun.body || buildResponse(selectedApi.id, currentRun.status),
    });
  };

  const toggleRow = (kind: "params" | "headers", id: string) => {
    setRequestStore((prev) => {
      const config = prev[selectedApi.id];
      if (!config) return prev;
      return {
        ...prev,
        [selectedApi.id]: {
          ...config,
          [kind]: config[kind].map((row) => row.id === id ? { ...row, enabled: !row.enabled } : row),
        },
      };
    });
  };

  const deleteRow = (kind: "params" | "headers", id: string) => {
    setRequestStore((prev) => {
      const config = prev[selectedApi.id];
      if (!config) return prev;
      return {
        ...prev,
        [selectedApi.id]: {
          ...config,
          [kind]: config[kind].filter((row) => row.id !== id),
        },
      };
    });
  };

  const addRow = () => {
    if (activeTab !== "params" && activeTab !== "headers") {
      notify(t("app.useEditor"));
      return;
    }
    const isHeader = activeTab === "headers";
    const row = {
      id: messageId("row"),
      enabled: true,
      key: isHeader ? "X-Custom-Header" : "new_param",
      value: "value",
    };
    setRequestStore((prev) => {
      const config = prev[selectedApi.id];
      if (!config) return prev;
      return {
        ...prev,
        [selectedApi.id]: {
          ...config,
          [isHeader ? "headers" : "params"]: [...(isHeader ? config.headers : config.params), row],
        },
      };
    });
    notify(isHeader ? t("app.headerAdded") : t("app.parameterAdded"));
  };

  const runRequest = async (api: Api, envName: string): Promise<RequestRunResult | null> => {
    if (sendingRef.current) return null;
    sendingRef.current = api.id;
    setSendingId(api.id);
    try {
      const result = await getBridge().runRequest({
        apiId: api.id,
        method: api.method,
        name: api.name,
        path: api.path,
        env: envName,
        status: api.sendStatus || 200,
        settings: {
          timeout: settings.timeout,
          followRedirects: settings.followRedirects,
          verifySSL: settings.verifySSL,
          autoIdempotency: settings.autoIdempotency,
        },
      });
      const body = result.body;
      const time = clockNow(locale);
      setLastRuns((prev) => ({ ...prev, [api.id]: { status: result.status, duration: result.duration, time: "just now", body } }));
      if (settings.saveHistory) {
        setHistory((prev) => [
          {
            id: messageId("run"),
            apiId: api.id,
            method: api.method,
            name: api.name,
            path: api.path,
            status: result.status,
            duration: result.duration,
            time,
            date: "Today",
            body,
          },
          ...prev,
        ]);
      }
      notify(`${statusLabel(result.status, locale)} · ${api.name} · ${result.duration} ms`);
      return result;
    } catch (error) {
      notify(t("app.requestFailed", { error: error instanceof Error ? error.message : t("app.unknownError") }));
      return null;
    } finally {
      setSendingId(null);
      sendingRef.current = null;
    }
  };

  const addHeaderFromAI = (apiId: string): boolean => {
    const sourceApi = allApis.find((api) => api.id === apiId) || selectedApi;
    const current = requestStore[apiId] || makeRequestConfig(sourceApi);
    if (current.headers.some((row) => row.key.toLowerCase() === "idempotency-key")) return false;
    setRequestStore((prev) => ({
      ...prev,
      [apiId]: {
        ...current,
        headers: [...current.headers, {
          id: messageId("ai-header"),
          enabled: true,
          key: "Idempotency-Key",
          value: "{{request_id}}",
        }],
      },
    }));
    return true;
  };

  const appendAssistantReply = (apiId: string, envName: string, reply: string) => {
    const api = allApis.find((item) => item.id === apiId) || selectedApi;
    setConversations((prev) => ({
      ...prev,
      [apiId]: [
        ...(prev[apiId] || initialChat(api, envName, locale)),
        { id: messageId("assistant"), role: "assistant", content: reply },
      ],
    }));
    setTypingByApi((prev) => ({ ...prev, [apiId]: false }));
  };

  const replyLater = (apiId: string, envName: string, reply: string, delay = 700) => {
    setTimeout(() => appendAssistantReply(apiId, envName, reply), delay);
  };

  const askAgent = async (api: Api, envName: string, content: string) => {
    const config = requestStore[api.id] || makeRequestConfig(api);
    const contextApi = {
      id: api.id,
      method: api.method,
      name: api.name,
      path: api.path,
      description: api.description,
      env: envName,
      headers: config.headers.map(({ key, value, enabled }) => ({ key, value, enabled })),
      params: config.params.map(({ key, value, enabled }) => ({ key, value, enabled })),
    };
    try {
      const [response] = await Promise.all([
        getBridge().askPi({ message: content, api: contextApi, env: envName, systemPrompt: settings.systemPrompt, llm: settings.llm }),
        wait(650),
      ]);
      if (response.source === "local") {
        setAgentStatus((prev) => ({ ...prev, mode: "local" }));
        setAgentNote(response.detail || "");
      } else {
        if (response.source === "pi-cli") setAgentStatus((prev) => ({ ...prev, mode: "cli", available: true }));
        setAgentNote("");
      }
      appendAssistantReply(api.id, envName, response.reply);
    } catch {
      appendAssistantReply(api.id, envName, buildFallbackReply({ message: content, api: contextApi, env: envName }));
      setAgentNote("");
    }
  };

  const sendChat = async (rawText?: string): Promise<void> => {
    const content = String(rawText === undefined ? chatInput : rawText).trim();
    if (!content || isTyping) return;
    const api = selectedApi;
    const envName = activeEnvKey;
    const apiId = api.id;
    const lower = content.toLowerCase();
    const wantsIdempotency = lower.includes("idempotency")
      || lower.includes("幂等")
      || ((lower.includes("header") || lower.includes("headers") || lower.includes("请求头") || lower.includes("头部"))
        && (lower.includes("add") || lower.includes("set") || lower.includes("添加") || lower.includes("设置")));
    const wantsRun = lower.includes("run") || lower.includes("send") || lower.includes("execute")
      || lower.includes("运行") || lower.includes("发送") || lower.includes("执行");
    setConversations((prev) => ({
      ...prev,
      [apiId]: [
        ...(prev[apiId] || initialChat(api, envName, locale)),
        { id: messageId("user"), role: "user", content },
      ],
    }));
    setChatInput("");
    setTypingByApi((prev) => ({ ...prev, [apiId]: true }));

    if (wantsIdempotency) {
      const added = addHeaderFromAI(apiId);
      if (apiId === selectedId) setActiveTab("headers");
      const reply = added
        ? t("chat.replyAddedHeader")
        : t("chat.replyHeaderExists");
      replyLater(apiId, envName, reply);
      return;
    }
    if (wantsRun) {
      const result = await runRequest(api, envName);
      if (!result) {
        appendAssistantReply(apiId, envName, t("chat.replyInFlight"));
        return;
      }
      appendAssistantReply(apiId, envName, t("chat.replySent", {
        env: envName,
        status: statusLabel(result.status, locale),
        duration: result.duration,
      }));
      return;
    }
    await askAgent(api, envName, content);
  };

  const resetChat = () => {
    setConversations((prev) => ({ ...prev, [selectedApi.id]: initialChat(selectedApi, activeEnvKey, locale) }));
    setTypingByApi((prev) => ({ ...prev, [selectedApi.id]: false }));
    notify(t("app.conversationReset"));
  };

  useEffect(() => {
    const api = allApis.find((item) => item.id === selectedId);
    if (!api) return;
    setActiveEnvKey(envByApi[api.id] || api.env);
    setActiveTab("params");
    setEnvMenuOpen(false);
  }, [selectedId]);

  useEffect(() => {
    selectedItemRef.current?.scrollIntoView({ block: "nearest" });
  }, [selectedId]);

  useEffect(() => {
    if (activeTab === "body" && !hasBody) setActiveTab("params");
  }, [activeTab, hasBody]);

  useEffect(() => {
    const node = chatBodyRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [conversations, selectedId, isTyping, activeEnvKey]);

  useEffect(() => {
    if (!envMenuOpen) return undefined;
    const handleOutside = (event: MouseEvent) => {
      if (envMenuRef.current && !envMenuRef.current.contains(event.target as Node)) setEnvMenuOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [envMenuOpen]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (aboutOpen) {
        if (event.key === "Escape") setAboutOpen(false);
        return;
      }
      const modifier = event.metaKey || event.ctrlKey;
      if (modifier && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchRef.current?.focus();
        return;
      }
      if (modifier && event.key === ",") {
        event.preventDefault();
        setDraftSettings(settings);
        setSettingsOpen(true);
        return;
      }
      if (modifier && event.key === "Enter") {
        const tag = document.activeElement ? document.activeElement.tagName : "";
        if (tag !== "TEXTAREA" && !settingsOpen && !responseData) {
          event.preventDefault();
          void runRequest(selectedApi, activeEnvKey);
        }
        return;
      }
      if (event.key === "Escape") {
        setMenu(null);
        setSettingsOpen(false);
        setResponseData(null);
        setEnvMenuOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [aboutOpen, settingsOpen, responseData, selectedApi, activeEnvKey, settings]);

  useEffect(() => () => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
  }, []);

  return (
    <div className="app" data-testid="app" style={{ zoom: settings.zoom / 100 }}>
      <aside id="sidebar" className="sidebar" inert={aboutOpen}>
        <SidebarDivider label={t("app.resizeSidebar")} zoom={settings.zoom / 100} />
        <div className="brand" title={appInfo ? `apiwolf ${appInfo.versionLabel}` : "apiwolf"}>
          <Logo />
          <span className="brand-name">apiwolf</span>
          <button ref={aboutButton} className="icon-btn" title={t("about.title")} aria-label={t("about.title")} aria-haspopup="dialog" onClick={() => setAboutOpen(true)}>
            <Icon name="info" size={15} />
          </button>
          <button className="icon-btn" title={t("app.globalSettings")} aria-label={t("app.globalSettings")} onClick={openSettings}>
            <Icon name="settings" size={14} />
          </button>
        </div>

        <div className="search-wrap">
          <Icon name="search" size={12} className="search-icon" />
          <input
            ref={searchRef}
            className="search-input"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("app.searchPlaceholder")}
            aria-label={t("app.searchAria")}
          />
          <kbd className="search-kbd">⌘K</kbd>
        </div>

        <div className="collection-bar">
          <span className="eyebrow">{t("app.collections")}</span>
          <button className="icon-btn" title={t("app.newRequest")} aria-label={t("app.newRequest")} onClick={() => addApi()}>
            <Icon name="plus" size={12} />
          </button>
        </div>

        <div className="collections" data-testid="collections">
          {visibleGroups.length === 0 && (
            <div className="empty-search">
              <strong>{t("app.noMatching")}</strong>
              {t("app.noMatchingHint")}
            </div>
          )}
          {visibleGroups.map((group) => {
            const isCollapsed = Boolean(collapsed[group.id]) && !normalizedQuery;
            const groupName = localizedGroupName(group.id, group.name, t);
            return (
              <div className={`group ${isCollapsed ? "collapsed" : ""}`} key={group.id}>
                <button className="group-head" onClick={() => toggleGroup(group.id)} aria-expanded={!isCollapsed}
                  onContextMenu={(event) => openMenu(event, group.id)}>
                  <Icon name="chevronDown" size={11} className="group-chevron" />
                  <span className="group-dot" style={{ background: group.color }} />
                  <span className="group-name">{groupName}</span>
                  <span className="group-count">{group.apis.length}</span>
                </button>
                {!isCollapsed && (
                  <div className="api-list">
                    {group.apis.map((api) => (
                      <button
                        key={api.id}
                        ref={selectedApi.id === api.id ? selectedItemRef : null}
                        className={`api-item ${selectedApi.id === api.id ? "active" : ""}`}
                        onClick={() => selectApi(api)}
                        onContextMenu={(event) => openMenu(event, group.id, api)}
                        title={`${api.method} ${api.path}`}
                      >
                        <MethodBadge method={api.method} />
                        <span className="api-name">{api.name}</span>
                        {api.tag === "Draft" && <span className="api-draft-dot" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="sidebar-footer">
          <button className="settings-row" data-testid="open-settings" onClick={openSettings}>
            <Icon name="settings" size={13} />
            <span>{t("app.globalSettings")}</span>
            <kbd>⌘,</kbd>
          </button>
        </div>
      </aside>

      {menu && (
        <div ref={menuRef} className="collection-menu" role="menu" style={{ left: menu.x, top: menu.y }}
          onClick={() => setMenu(null)} onContextMenu={(event) => event.preventDefault()}>
          {menu.api ? <>
            <button role="menuitem" autoFocus onClick={() => { selectApi(menu.api!); setEditing(true); }}>{t("app.edit")}</button>
            <button role="menuitem" className="danger" onClick={() => deleteApi(menu.api!)}>{t("app.delete")}</button>
            <button role="menuitem" onClick={() => addApi(menu.groupId, menu.api)}>{t("app.duplicate")}</button>
          </> : <button role="menuitem" autoFocus onClick={() => addApi(menu.groupId)}>{t("app.addApi")}</button>}
        </div>
      )}
      <main className="center" inert={aboutOpen}>
        <div className="center-scroll scene-enter" data-testid="api-scene" key={selectedApi.id}>
          <div className="crumbs-row">
            <div className="crumbs">
              <Icon name="folder" size={11} className="crumb-icon" />
              <span>{selectedGroup ? localizedGroupName(selectedGroup.id, selectedGroup.name, t) : t("app.requests")}</span>
              <span className="crumb-sep">/</span>
              <span className="crumb-current">{selectedApi.name}</span>
            </div>
            <span className="save-state"><Icon name="check" size={10} strokeWidth={2} />{t("app.autosaved")}</span>
          </div>

          <div className="api-heading">
            <div className="api-heading-main">
              <div className="api-title-row">
                {editing ? <>
                  <select className="api-field" aria-label={t("app.method")} value={selectedApi.method}
                    onChange={(event) => updateApi({ method: event.target.value as Api["method"] })}>
                    {["GET", "POST", "PUT", "PATCH", "DELETE"].map((method) => <option key={method}>{method}</option>)}
                  </select>
                  <input autoFocus onFocus={(event) => event.target.select()} className="api-field api-title" aria-label={t("app.apiName")}
                    value={selectedApi.name} onChange={(event) => updateApi({ name: event.target.value })} />
                </> : <>
                  <MethodBadge method={selectedApi.method} size="lg" />
                  <h1 className="api-title">{selectedApi.name}</h1>
                </>}
                {selectedApi.tag === "Draft" && <span className="draft-chip">{t("app.draft")}</span>}
              </div>
              {editing ? <textarea className="api-field api-description" aria-label={t("app.description")}
                value={selectedApi.description} onChange={(event) => updateApi({ description: event.target.value })} />
                : <p className="api-description">{selectedApi.description}</p>}
            </div>
            <div className="head-actions">
              {editing && <button className="api-field" onClick={() => setEditing(false)}>{t("app.done")}</button>}
              <button
                className={`icon-btn star-btn ${isFav ? "active" : ""}`}
                title={isFav ? t("app.favoriteRemove") : t("app.favoriteAdd")}
                aria-label={isFav ? t("app.favoriteRemove") : t("app.favoriteAdd")}
                onClick={toggleFavorite}
              >
                <Icon name="star" size={13} strokeWidth={isFav ? 2 : 1.7} />
              </button>
              <button className="icon-btn" title={t("app.copyRequestId")} aria-label={t("app.copyRequestId")} onClick={() => copyValue(selectedApi.id, t("app.requestIdCopied"))}>
                <Icon name="copy" size={12} />
              </button>
            </div>
          </div>

          <div className="meta-row">
            <span className="pill env-pill">
              <span className="env-dot" style={{ background: currentEnv.tone }} />
              {activeEnvKey}
            </span>
            <span className="pill tag-pill">{selectedApi.tag}</span>
            <span className="meta-divider" />
            {currentRun ? (
              <>
                <span className={`run-status ${currentRun.status >= 400 ? "error" : ""}`}>
                  <span className="run-dot" />
                  {statusLabel(currentRun.status, locale)}
                </span>
                <span className="run-info mono">{currentRun.duration} ms</span>
                <span className="run-info">· {formatRunTime(currentRun.time, t)}</span>
                <button className="run-view" onClick={showCurrentResponse}>{t("app.viewResponse")}</button>
              </>
            ) : (
              <span className="run-info">{t("app.notRun")}</span>
            )}
          </div>

          <div className="url-card">
            <div className="url-main">
              <span className="url-token">{"{{base_url}}"}</span>
              {editing ? <input className="api-field url-path" aria-label={t("app.path")}
                value={selectedApi.path} onChange={(event) => updateApi({ path: event.target.value })} />
                : <span className="url-path">{selectedApi.path}</span>}
            </div>
            <div className="url-actions">
              <button className="icon-btn url-copy" title={t("app.copyResolvedUrl")} aria-label={t("app.copyResolvedUrl")} onClick={() => copyValue(baseUrl + selectedApi.path, t("app.resolvedUrlCopied"))}>
                <Icon name="copy" size={12} />
              </button>
              <button className="send-btn" data-testid="send-request" onClick={() => void runRequest(selectedApi, activeEnvKey)} disabled={Boolean(sendingId)}>
                {isSending ? <span className="spinner" /> : <Icon name="play" size={11} />}
                <span>{isSending ? t("app.sending") : t("app.send")}</span>
                <kbd>⌘↵</kbd>
              </button>
            </div>
          </div>

          <div className="request-section-head">
            <span className="request-section-title">{t("app.currentRequest")}</span>
            <span className="request-section-meta">{t("app.requestMeta", { params: requestConfig.params.length, headers: requestConfig.headers.length })}</span>
          </div>

          <div className="request-card">
            <div className="request-head">
              <div className="request-tabs">
                {requestTabs.map((tab) => (
                  <button key={tab.id} className={`request-tab ${activeTab === tab.id ? "active" : ""}`} onClick={() => setActiveTab(tab.id)}>
                    {tab.label}
                    {tab.count !== undefined && <span className="tab-count">{tab.count}</span>}
                  </button>
                ))}
              </div>
              <div className="request-head-actions">
                {(activeTab === "params" || activeTab === "headers") && (
                  <button className="ghost-btn" onClick={addRow}><Icon name="plus" size={10} />{t("app.addProperty")}</button>
                )}
                {activeTab === "body" && (
                  <button className="ghost-btn" onClick={() => copyValue(JSON.stringify(requestConfig.body, null, 2), t("app.bodyCopied"))}><Icon name="copy" size={10} />{t("app.copyBody")}</button>
                )}
                {activeTab === "auth" && (
                  <span className="tab-note"><Icon name="lock" size={9} />{t("app.inherited")}</span>
                )}
              </div>
            </div>

            {(activeTab === "params" || activeTab === "headers") && (
              <div className="props-table">
                <div className="props-header">
                  <span />
                  <span>{t("app.key")}</span>
                  <span>{t("app.value")}</span>
                  <span />
                </div>
                {activeRows.length === 0 && (
                  <div className="props-empty">{activeTab === "headers" ? t("app.noHeaders") : t("app.noParams")}</div>
                )}
                {activeRows.map((row) => (
                  <div className={`prop-row ${row.enabled ? "" : "disabled"}`} key={row.id}>
                    <button
                      className={`prop-check ${row.enabled ? "checked" : ""}`}
                      onClick={() => toggleRow(activeTab as "params" | "headers", row.id)}
                      aria-pressed={row.enabled}
                      aria-label={`${row.enabled ? t("app.disable") : t("app.enable")} ${row.key}`}
                    >
                      {row.enabled && <Icon name="check" size={9} strokeWidth={2.4} />}
                    </button>
                    <span className="prop-key">{row.key}</span>
                    <span className="prop-value"><TemplateValue value={row.value} /></span>
                    <button className="icon-btn prop-delete" onClick={() => deleteRow(activeTab as "params" | "headers", row.id)} aria-label={`${t("app.delete")} ${row.key}`}>
                      <Icon name="trash" size={11} />
                    </button>
                  </div>
                ))}
                <button className="add-row-btn" onClick={addRow}>
                  <Icon name="plus" size={10} />
                  {activeTab === "headers" ? t("app.addHeader") : t("app.addParameter")}
                </button>
              </div>
            )}

            {activeTab === "body" && hasBody && (
              <div className="code-pane">
                <div className="code-meta">
                  <span className="json-badge">JSON</span>
                  <span>application/json</span>
                  <span className="code-lines">UTF-8</span>
                </div>
                <JsonBlock data={requestConfig.body} />
              </div>
            )}

            {activeTab === "auth" && (
              <div className="auth-pane">
                <div className="auth-grid">
                  <div>
                    <label className="field-label">{t("app.authType")}</label>
                    <div className="select-fake">{t("app.bearerToken")}<Icon name="chevronDown" size={10} /></div>
                  </div>
                  <div>
                    <label className="field-label">{t("app.token")}</label>
                    <div className="token-fake">
                      <Icon name="lock" size={10} />
                      <span className="token-dots">••••••••••••</span>
                      <span className="token-edit">{"{{api_key}}"}</span>
                    </div>
                  </div>
                </div>
                <div className="auth-note">
                  <Icon name="lock" size={9} />
                  {t("app.authNote", { env: activeEnvKey })}
                </div>
              </div>
            )}
          </div>
        </div>

        <section className="chat scene-enter-soft" key={`chat-${selectedApi.id}`} data-testid="chat-scene">
          <div className="chat-head">
            <div className="pi-avatar">π</div>
            <div className="pi-meta">
              <div className="pi-name">{t("chat.agentName")} <span className="pi-chip">{t("chat.agentChip")}</span></div>
              <div className="pi-sub" title={agentNote || (agentStatus.mode === "cli" ? t("chat.cliConnected") : t("chat.localFallbackReady"))}>
                <span className={`online-dot ${agentStatus.mode === "local" ? "local" : ""}`} />
                {settings.llm.baseUrl && settings.llm.apiKey && settings.llm.model && !agentNote && window.apiwolf
                  ? settings.llm.model : agentStatus.mode === "cli" ? t("chat.cliReady") : t("chat.localFallback")} · {t("chat.environment", { env: activeEnvKey })}
              </div>
            </div>
            <div className="chat-head-right">
              <span className="chat-context">
                <MethodBadge method={selectedApi.method} />
                <span className="context-path">{selectedApi.path}</span>
              </span>
              <button className="icon-btn chat-reset" title={t("chat.newConversation")} aria-label={t("chat.newConversation")} onClick={resetChat}>
                <Icon name="refresh" size={12} />
              </button>
            </div>
          </div>

          <div className="chat-body" ref={chatBodyRef}>
            {messages.map((message) => (
              <div className={`msg ${message.role}`} key={message.id}>
                {message.role === "assistant" && <div className="pi-avatar small">π</div>}
                <div className="msg-content"><RichText text={message.content} /></div>
              </div>
            ))}
            {showSuggestions && (
              <div className="suggestions">
                {suggestions.map((suggestion) => (
                  <button className="suggestion" key={suggestion} onClick={() => void sendChat(suggestion)}>
                    <Icon name="sparkles" size={9} />
                    {suggestion}
                  </button>
                ))}
              </div>
            )}
            {isTyping && (
              <div className="typing-row">
                <div className="pi-avatar small">π</div>
                <div className="typing-dots"><i /><i /><i /></div>
              </div>
            )}
          </div>

          <div className="composer">
            <div className="composer-box">
              <textarea
                value={chatInput}
                onChange={(event) => setChatInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    void sendChat(chatInput);
                  }
                }}
                placeholder={isTyping ? t("chat.thinking") : t("chat.placeholder", { name: selectedApi.name })}
                aria-label={t("chat.messageAria")}
                rows={1}
              />
              <div className="composer-bottom">
                <span className="composer-hint"><Icon name="sparkles" size={9} className="spark" /> {t("chat.canEdit")}</span>
                <span className="composer-spacer" />
                <span className="composer-hint">{t("chat.sendHint")}</span>
                <button
                  className={`chat-send ${chatInput.trim() && !isTyping ? "ready" : ""}`}
                  disabled={!chatInput.trim() || isTyping}
                  onClick={() => void sendChat(chatInput)}
                  aria-label={t("chat.sendAria")}
                >
                  <Icon name="arrowUp" size={13} strokeWidth={2} />
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      <aside id="rail" className="rail" inert={aboutOpen}>
        <SidebarDivider side="right" label={t("app.resizeRail")} zoom={settings.zoom / 100} />
        <div className="rail-top">
          <div className="rail-heading">
            <span className="rail-eyebrow"><span className="env-badge">ENV</span>{t("rail.environment")}</span>
            <span className="rail-tiny">{t("rail.variablesCount", { count: currentEnv.vars.length })}</span>
          </div>

          <div className="env-card scene-enter-soft" key={`env-${selectedApi.id}`}>
            <div className="env-select-wrap" ref={envMenuRef}>
              <button className={`env-select ${envMenuOpen ? "open" : ""}`} onClick={() => setEnvMenuOpen((prev) => !prev)} aria-expanded={envMenuOpen}>
                <span className="env-orb" style={{ borderColor: currentEnv.tone + "2e" }}>
                  <i style={{ background: currentEnv.tone }} />
                </span>
                <span className="env-select-main">
                  <span className="env-name">{activeEnvKey}<span className="env-live">{t("rail.active")}</span></span>
                  <span className="env-host">{currentEnv.host}</span>
                </span>
                <Icon name="chevronDown" size={12} />
              </button>
              {envMenuOpen && (
                <div className="env-pop">
                  {Object.keys(environments).map((key) => {
                    const env = environments[key];
                    return (
                      <button key={key} className={`env-option ${activeEnvKey === key ? "active" : ""}`} onClick={() => chooseEnv(key)}>
                        <span className="opt-dot" style={{ background: env.tone }} />
                        <span className="opt-copy">
                          <span className="opt-name">{env.name}</span>
                          <span className="opt-host">{env.host}</span>
                        </span>
                        {activeEnvKey === key && <Icon name="check" size={10} className="opt-check" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="env-inherit"><span className="pin-dot" />{t("rail.scoped")} <b>{selectedApi.name}</b></div>

            <div className="vars-head">
              <span className="vars-title">{t("rail.variables")} <span className="vars-count">{currentEnv.vars.length}</span></span>
              <button className="icon-btn vars-add" title={t("rail.addVariable")} aria-label={t("rail.addVariable")} onClick={addEnvVar}>
                <Icon name="plus" size={11} />
              </button>
            </div>

            <div className="var-list">
              {currentEnv.vars.map((variable) => {
                const identity = `${activeEnvKey}:${variable.key}`;
                const isRevealed = Boolean(revealedVars[identity]);
                const shownValue = variable.secret && !isRevealed ? maskSecret(variable.value) : variable.value;
                return (
                  <div className="var-row" key={variable.key}>
                    <span className="var-key">{variable.key}</span>
                    <span className={`var-value ${variable.secret && !isRevealed ? "secret" : ""}`} title={variable.secret && !isRevealed ? t("rail.hiddenSecret") : variable.value}>{shownValue}</span>
                    <div className={`var-actions ${variable.secret ? "always" : ""}`}>
                      {variable.secret && (
                        <button className="var-action" title={isRevealed ? t("rail.hideValue") : t("rail.revealValue")} aria-label={isRevealed ? t("rail.hideValue") : t("rail.revealValue")} onClick={() => toggleReveal(variable.key)}>
                          <Icon name={isRevealed ? "eyeOff" : "eye"} size={10} />
                        </button>
                      )}
                      <button className="var-action" title={t("rail.copyValue", { key: variable.key })} aria-label={t("rail.copyValue", { key: variable.key })} onClick={() => copyValue(variable.value, t("rail.variableCopied", { key: variable.key }))}>
                        <Icon name="copy" size={10} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <section className="history">
          <div className="history-head">
            <div className="history-title">{t("rail.history")} <span className="history-count">{history.length}</span></div>
            <span className="rail-tiny">{t("rail.allRuns")}</span>
          </div>
          <div className="history-filters">
            <button className={`hf-btn ${historyFilter === "all" ? "active" : ""}`} onClick={() => setHistoryFilter("all")}>
              {t("rail.all")} <span>{history.length}</span>
            </button>
            <button className={`hf-btn ${historyFilter === "api" ? "active" : ""}`} onClick={() => setHistoryFilter("api")}>
              {t("rail.thisApi")} <span>{selectedApiHistoryCount}</span>
            </button>
          </div>
          <div className="history-list">
            {historyGroups.length === 0 ? (
              <div className="history-empty">
                <Icon name="clock" size={18} />
                <strong>{t("rail.noRuns")}</strong>
                {t("rail.noRunsHint")}
              </div>
            ) : historyGroups.map((group) => (
              <div key={group.date}>
                <div className="history-day">{formatHistoryDate(group.date, t)}</div>
                {group.items.map((item) => (
                  <button className="history-item" key={item.id} onClick={() => showResponse(item)}>
                    <div className="hi-top">
                      <MethodBadge method={item.method} size="xs" />
                      <span className="hi-name">{item.name}</span>
                      <span className={`hi-status ${item.status < 400 ? "ok" : "err"}`}>{item.status}</span>
                    </div>
                    <div className="hi-bottom">
                      <span className="hi-path">{item.path}</span>
                      <span className="hi-meta">{item.duration} ms · {item.time}</span>
                    </div>
                  </button>
                ))}
              </div>
            ))}
          </div>
        </section>
      </aside>

      {aboutOpen && <AboutModal info={appInfo} t={t} onClose={() => setAboutOpen(false)} trigger={aboutButton} />}
      {settingsOpen && (
        <SettingsModal
          draft={draftSettings}
          onChange={(key: SettingsKey, value: AppSettings[SettingsKey]) => setDraftSettings((prev) => ({ ...prev, [key]: value }))}
          onClose={() => setSettingsOpen(false)}
          onSave={saveSettings}
          onTestLlm={testLlm}
          t={t}
        />
      )}
      {responseData && (
        <ResponseModal response={responseData} onClose={() => setResponseData(null)} notify={notify} t={t} locale={locale} />
      )}
      {toast && (
        <div className="toast" role="status" aria-live="polite">
          <span className="toast-icon"><Icon name="check" size={11} strokeWidth={2.2} /></span>
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}

