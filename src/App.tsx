import { useEffect, useMemo, useRef, useState } from "react";
import { buildFallbackReply, type AgentStatus } from "../shared/agent-rules";
import { DEFAULT_SETTINGS, BASE_GROUPS, ENVIRONMENT_SEED, INITIAL_HISTORY } from "./data";
import { SettingsModal, ResponseModal } from "./components/Modals";
import { Icon, JsonBlock, Logo, MethodBadge, RichText, TemplateValue } from "./components/Icon";
import { getBridge } from "./lib/bridge";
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
} from "./types";

function readStoredSettings(): AppSettings {
  try {
    const raw = localStorage.getItem("apiwolf.settings");
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<AppSettings>) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function messageId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export default function App() {
  const [customApis, setCustomApis] = useState<Api[]>([]);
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
  const [responseData, setResponseData] = useState<ResponseData | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [conversations, setConversations] = useState<Record<string, ChatMessage[]>>({});
  const [typingByApi, setTypingByApi] = useState<Record<string, boolean>>({});
  const [chatInput, setChatInput] = useState("");
  const [favorites, setFavorites] = useState<Set<string>>(() => new Set(["create-charge"]));
  const [draftCounter, setDraftCounter] = useState(1);
  const [agentStatus, setAgentStatus] = useState<AgentStatus>({ available: false, version: null, path: null, mode: "local" });
  const [agentNote, setAgentNote] = useState("offline fallback ready");
  const [appInfo, setAppInfo] = useState<AppInfo | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const selectedItemRef = useRef<HTMLButtonElement>(null);
  const envMenuRef = useRef<HTMLDivElement>(null);
  const chatBodyRef = useRef<HTMLDivElement>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sendingRef = useRef<string | null>(null);

  const allGroups = useMemo(() => {
    if (!customApis.length) return BASE_GROUPS;
    return [...BASE_GROUPS, { id: "scratch", name: "Scratchpad", color: "#98a0ad", apis: customApis }];
  }, [customApis]);
  const allApis = useMemo(() => flattenApis(allGroups), [allGroups]);
  const selectedApi = allApis.find((api) => api.id === selectedId) ?? allApis[0] as Api;
  const selectedGroup = allGroups.find((group) => group.apis.some((api) => api.id === selectedApi.id));
  const requestConfig = requestStore[selectedApi.id] || makeRequestConfig(selectedApi);
  const currentEnv = environments[activeEnvKey] || environments.Sandbox;
  const baseUrl = currentEnv.vars.find((item) => item.key === "base_url")?.value || `https://${currentEnv.host}`;
  const currentRun = lastRuns[selectedApi.id] || null;
  const isSending = sendingId === selectedApi.id;
  const hasBody = Boolean(requestConfig.body);
  const requestTabs: Array<{ id: RequestTab; label: string; count?: number }> = [
    { id: "params", label: "Params", count: requestConfig.params.length },
    { id: "headers", label: "Headers", count: requestConfig.headers.length },
    ...(hasBody ? [{ id: "body" as const, label: "Body" }] : []),
    { id: "auth", label: "Auth" },
  ];
  const activeRows = activeTab === "headers" ? requestConfig.headers : requestConfig.params;
  const isFav = favorites.has(selectedApi.id);
  const messages = conversations[selectedApi.id] || initialChat(selectedApi, activeEnvKey);
  const isTyping = Boolean(typingByApi[selectedApi.id]);
  const showSuggestions = messages.length <= 1 && !isTyping;
  const normalizedQuery = query.trim().toLowerCase();
  const visibleGroups = useMemo(() => {
    if (!normalizedQuery) return allGroups;
    return allGroups
      .map((group) => ({
        ...group,
        apis: group.apis.filter((api) => `${group.name} ${api.name} ${api.method} ${api.path} ${api.tag}`.toLowerCase().includes(normalizedQuery)),
      }))
      .filter((group) => group.apis.length > 0);
  }, [allGroups, normalizedQuery]);
  const visibleHistory = historyFilter === "api" ? history.filter((item) => item.apiId === selectedApi.id) : history;
  const historyGroups = groupHistory(visibleHistory);
  const selectedApiHistoryCount = history.filter((item) => item.apiId === selectedApi.id).length;
  const suggestions = ["Add an idempotency key", "Explain this request", `Run in ${activeEnvKey.toLowerCase()}`];

  const notify = (message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2800);
  };

  useEffect(() => {
    try {
      localStorage.setItem("apiwolf.settings", JSON.stringify(settings));
    } catch {
      // Settings persistence is best-effort in restricted browser contexts.
    }
  }, [settings]);

  useEffect(() => {
    let active = true;
    void getBridge().getAgentStatus().then((status) => {
      if (!active) return;
      setAgentStatus(status);
      setAgentNote(status.mode === "cli" ? "pi cli connected" : "local fallback ready");
    }).catch(() => {
      if (active) setAgentNote("local fallback ready");
    });
    void getBridge().getAppInfo().then((info) => { if (active) setAppInfo(info); }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  const copyValue = (value: string, label: string) => {
    copyToClipboard(String(value), (error) => notify(error || label));
  };

  const selectApi = (api: Api) => {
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

  const addApi = () => {
    const number = draftCounter;
    const api: Api = {
      id: `draft-${Date.now()}`,
      method: "GET",
      name: `Untitled request ${number}`,
      path: "/v1/untitled",
      env: activeEnvKey,
      tag: "Draft",
      sendStatus: 200,
      last: null,
      description: "A fresh request. Ask pi to shape it, or add parameters and headers below.",
    };
    setCustomApis((prev) => [...prev, api]);
    setRequestStore((prev) => ({ ...prev, [api.id]: makeRequestConfig(api) }));
    setLastRuns((prev) => ({ ...prev, [api.id]: null }));
    setSelectedId(api.id);
    setActiveEnvKey(api.env);
    setActiveTab("params");
    setCollapsed((prev) => ({ ...prev, scratch: false }));
    setQuery("");
    setDraftCounter(number + 1);
    notify("New request added to Scratchpad");
  };

  const openSettings = () => {
    setDraftSettings(settings);
    setSettingsOpen(true);
  };

  const saveSettings = () => {
    setSettings(draftSettings);
    setSettingsOpen(false);
    notify("Global settings saved");
  };

  const chooseEnv = (key: string) => {
    setActiveEnvKey(key);
    setEnvByApi((prev) => ({ ...prev, [selectedApi.id]: key }));
    setEnvMenuOpen(false);
    setConversations((prev) => {
      const messagesForApi = prev[selectedApi.id];
      if (!messagesForApi || messagesForApi.length === 1) {
        return { ...prev, [selectedApi.id]: initialChat(selectedApi, key) };
      }
      return prev;
    });
    notify(`Environment switched to ${key}`);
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
    notify("Environment variable added");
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
      notify("Use the request editor for this tab");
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
    notify(isHeader ? "Header added" : "Parameter added");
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
        settings,
      });
      const body = result.body;
      const time = clockNow();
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
      notify(`${statusLabel(result.status)} · ${api.name} · ${result.duration} ms`);
      return result;
    } catch (error) {
      notify(`Request failed · ${error instanceof Error ? error.message : "unknown error"}`);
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
        ...(prev[apiId] || initialChat(api, envName)),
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
        getBridge().askPi({ message: content, api: contextApi, env: envName }),
        wait(650),
      ]);
      if (response.source === "local") {
        setAgentStatus((prev) => ({ ...prev, mode: "local" }));
        setAgentNote(response.detail || "local fallback ready");
      } else {
        setAgentStatus((prev) => ({ ...prev, mode: "cli", available: true }));
        setAgentNote("pi cli connected");
      }
      appendAssistantReply(api.id, envName, response.reply);
    } catch {
      appendAssistantReply(api.id, envName, buildFallbackReply({ message: content, api: contextApi, env: envName }));
      setAgentNote("local fallback ready");
    }
  };

  const sendChat = async (rawText?: string): Promise<void> => {
    const content = String(rawText === undefined ? chatInput : rawText).trim();
    if (!content || isTyping) return;
    const api = selectedApi;
    const envName = activeEnvKey;
    const apiId = api.id;
    const lower = content.toLowerCase();
    setConversations((prev) => ({
      ...prev,
      [apiId]: [
        ...(prev[apiId] || initialChat(api, envName)),
        { id: messageId("user"), role: "user", content },
      ],
    }));
    setChatInput("");
    setTypingByApi((prev) => ({ ...prev, [apiId]: true }));

    if (lower.includes("idempotency") || (lower.includes("header") && (lower.includes("add") || lower.includes("set")))) {
      const added = addHeaderFromAI(apiId);
      if (apiId === selectedId) setActiveTab("headers");
      const reply = added
        ? "Added `Idempotency-Key: {{request_id}}` to Headers. It reuses this environment’s request id, so retries stay safe."
        : "That request already has an `Idempotency-Key` header. It is reusing `{{request_id}}` for safe retries.";
      replyLater(apiId, envName, reply);
      return;
    }
    if (lower.includes("run") || lower.includes("send") || lower.includes("execute")) {
      const result = await runRequest(api, envName);
      if (!result) {
        appendAssistantReply(apiId, envName, "Another request is already in flight. Try again in a moment.");
        return;
      }
      appendAssistantReply(apiId, envName, `Sent to ${envName}. \`${statusLabel(result.status)}\` in ${result.duration} ms — the run is now in History.`);
      return;
    }
    await askAgent(api, envName, content);
  };

  const resetChat = () => {
    setConversations((prev) => ({ ...prev, [selectedApi.id]: initialChat(selectedApi, activeEnvKey) }));
    setTypingByApi((prev) => ({ ...prev, [selectedApi.id]: false }));
    notify("Conversation reset");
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
        setSettingsOpen(false);
        setResponseData(null);
        setEnvMenuOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [settingsOpen, responseData, selectedApi, activeEnvKey, settings]);

  useEffect(() => () => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
  }, []);

  return (
    <div className="app" data-testid="app">
      <aside className="sidebar">
        <div className="brand" title={appInfo ? `apiwolf ${appInfo.versionLabel}` : "apiwolf"}>
          <Logo />
          <div className="brand-lockup">
            <span className="brand-name">apiwolf</span>
            <span className="brand-beta">BETA</span>
          </div>
          <button className="icon-btn" title="Global settings" aria-label="Global settings" onClick={openSettings}>
            <Icon name="settings" size={14} />
          </button>
        </div>

        <div className="workspace">
          <div className="workspace-avatar">A</div>
          <div className="workspace-copy">
            <span>Atlas Labs</span>
            <small>Engineering workspace</small>
          </div>
          <span className="workspace-plan">PRO</span>
        </div>

        <div className="search-wrap">
          <Icon name="search" size={12} className="search-icon" />
          <input
            ref={searchRef}
            className="search-input"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search requests"
            aria-label="Search requests"
          />
          <kbd className="search-kbd">⌘K</kbd>
        </div>

        <div className="collection-bar">
          <span className="eyebrow">Collections</span>
          <button className="icon-btn" title="New request" aria-label="New request" onClick={addApi}>
            <Icon name="plus" size={12} />
          </button>
        </div>

        <div className="collections" data-testid="collections">
          {visibleGroups.length === 0 && (
            <div className="empty-search">
              <strong>No matching requests</strong>
              Try a method, path, or collection name.
            </div>
          )}
          {visibleGroups.map((group) => {
            const isCollapsed = Boolean(collapsed[group.id]) && !normalizedQuery;
            return (
              <div className={`group ${isCollapsed ? "collapsed" : ""}`} key={group.id}>
                <button className="group-head" onClick={() => toggleGroup(group.id)} aria-expanded={!isCollapsed}>
                  <Icon name="chevronDown" size={11} className="group-chevron" />
                  <span className="group-dot" style={{ background: group.color }} />
                  <span className="group-name">{group.name}</span>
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
          <button className="settings-row" onClick={openSettings}>
            <Icon name="settings" size={13} />
            <span>Global settings</span>
            <kbd>⌘,</kbd>
          </button>
          <div className="identity">
            <div className="avatar">WL</div>
            <div className="identity-copy">
              <span className="identity-name">Will Lin</span>
              <span className="identity-sub">Pro workspace</span>
            </div>
            <span className="sync-pill"><i />Synced</span>
          </div>
          <div className="build-label" title="Release version">v{appInfo?.versionLabel ?? "dev"}</div>
        </div>
      </aside>

      <main className="center">
        <div className="center-scroll scene-enter" data-testid="api-scene" key={selectedApi.id}>
          <div className="crumbs-row">
            <div className="crumbs">
              <Icon name="folder" size={11} className="crumb-icon" />
              <span>{selectedGroup ? selectedGroup.name : "Requests"}</span>
              <span className="crumb-sep">/</span>
              <span className="crumb-current">{selectedApi.name}</span>
            </div>
            <span className="save-state"><Icon name="check" size={10} strokeWidth={2} />Autosaved</span>
          </div>

          <div className="api-heading">
            <div className="api-heading-main">
              <div className="api-title-row">
                <MethodBadge method={selectedApi.method} size="lg" />
                <h1 className="api-title">{selectedApi.name}</h1>
                {selectedApi.tag === "Draft" && <span className="draft-chip">Draft</span>}
              </div>
              <p className="api-description">{selectedApi.description}</p>
            </div>
            <div className="head-actions">
              <button
                className={`icon-btn star-btn ${isFav ? "active" : ""}`}
                title={isFav ? "Remove from favorites" : "Add to favorites"}
                aria-label={isFav ? "Remove from favorites" : "Add to favorites"}
                onClick={toggleFavorite}
              >
                <Icon name="star" size={13} strokeWidth={isFav ? 2 : 1.7} />
              </button>
              <button className="icon-btn" title="Copy request ID" aria-label="Copy request ID" onClick={() => copyValue(selectedApi.id, "Request ID copied")}>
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
                  {statusLabel(currentRun.status)}
                </span>
                <span className="run-info mono">{currentRun.duration} ms</span>
                <span className="run-info">· {currentRun.time}</span>
                <button className="run-view" onClick={showCurrentResponse}>View response</button>
              </>
            ) : (
              <span className="run-info">Not run yet</span>
            )}
          </div>

          <div className="url-card">
            <div className="url-main">
              <span className="url-token">{"{{base_url}}"}</span>
              <span className="url-path">{selectedApi.path}</span>
            </div>
            <div className="url-actions">
              <button className="icon-btn url-copy" title="Copy resolved URL" aria-label="Copy resolved URL" onClick={() => copyValue(baseUrl + selectedApi.path, "Resolved URL copied")}>
                <Icon name="copy" size={12} />
              </button>
              <button className="send-btn" data-testid="send-request" onClick={() => void runRequest(selectedApi, activeEnvKey)} disabled={Boolean(sendingId)}>
                {isSending ? <span className="spinner" /> : <Icon name="play" size={11} />}
                <span>{isSending ? "Sending" : "Send"}</span>
                <kbd>⌘↵</kbd>
              </button>
            </div>
          </div>

          <div className="request-section-head">
            <span className="request-section-title">Current request</span>
            <span className="request-section-meta">{requestConfig.params.length} params · {requestConfig.headers.length} headers</span>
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
                  <button className="ghost-btn" onClick={addRow}><Icon name="plus" size={10} />Add property</button>
                )}
                {activeTab === "body" && (
                  <button className="ghost-btn" onClick={() => copyValue(JSON.stringify(requestConfig.body, null, 2), "Request body copied")}><Icon name="copy" size={10} />Copy body</button>
                )}
                {activeTab === "auth" && (
                  <span className="tab-note"><Icon name="lock" size={9} />Inherited</span>
                )}
              </div>
            </div>

            {(activeTab === "params" || activeTab === "headers") && (
              <div className="props-table">
                <div className="props-header">
                  <span />
                  <span>Key</span>
                  <span>Value</span>
                  <span />
                </div>
                {activeRows.length === 0 && (
                  <div className="props-empty">No {activeTab === "headers" ? "headers" : "parameters"} yet.</div>
                )}
                {activeRows.map((row) => (
                  <div className={`prop-row ${row.enabled ? "" : "disabled"}`} key={row.id}>
                    <button
                      className={`prop-check ${row.enabled ? "checked" : ""}`}
                      onClick={() => toggleRow(activeTab as "params" | "headers", row.id)}
                      aria-pressed={row.enabled}
                      aria-label={`${row.enabled ? "Disable" : "Enable"} ${row.key}`}
                    >
                      {row.enabled && <Icon name="check" size={9} strokeWidth={2.4} />}
                    </button>
                    <span className="prop-key">{row.key}</span>
                    <span className="prop-value"><TemplateValue value={row.value} /></span>
                    <button className="icon-btn prop-delete" onClick={() => deleteRow(activeTab as "params" | "headers", row.id)} aria-label={`Delete ${row.key}`}>
                      <Icon name="trash" size={11} />
                    </button>
                  </div>
                ))}
                <button className="add-row-btn" onClick={addRow}>
                  <Icon name="plus" size={10} />
                  Add {activeTab === "headers" ? "header" : "parameter"}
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
                    <label className="field-label">Auth type</label>
                    <div className="select-fake">Bearer token<Icon name="chevronDown" size={10} /></div>
                  </div>
                  <div>
                    <label className="field-label">Token</label>
                    <div className="token-fake">
                      <Icon name="lock" size={10} />
                      <span className="token-dots">••••••••••••</span>
                      <span className="token-edit">{"{{api_key}}"}</span>
                    </div>
                  </div>
                </div>
                <div className="auth-note">
                  <Icon name="lock" size={9} />
                  Inherited from <b>{activeEnvKey}</b> · updates automatically when the environment changes.
                </div>
              </div>
            )}
          </div>
        </div>

        <section className="chat scene-enter-soft" key={`chat-${selectedApi.id}`} data-testid="chat-scene">
          <div className="chat-head">
            <div className="pi-avatar">π</div>
            <div className="pi-meta">
              <div className="pi-name">pi agent <span className="pi-chip">AGENT</span></div>
              <div className="pi-sub" title={agentNote}>
                <span className={`online-dot ${agentStatus.mode === "local" ? "local" : ""}`} />
                {agentStatus.mode === "cli" ? `pi cli ready` : "local fallback"} · {activeEnvKey} environment
              </div>
            </div>
            <div className="chat-head-right">
              <span className="chat-context">
                <MethodBadge method={selectedApi.method} />
                <span className="context-path">{selectedApi.path}</span>
              </span>
              <button className="icon-btn chat-reset" title="New conversation" aria-label="New conversation" onClick={resetChat}>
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
                placeholder={isTyping ? "pi is thinking…" : `Ask pi to tune ${selectedApi.name}…`}
                aria-label="Message pi agent"
                rows={1}
              />
              <div className="composer-bottom">
                <span className="composer-hint"><Icon name="sparkles" size={9} className="spark" /> pi can edit this request</span>
                <span className="composer-spacer" />
                <span className="composer-hint">↵ to send</span>
                <button
                  className={`chat-send ${chatInput.trim() && !isTyping ? "ready" : ""}`}
                  disabled={!chatInput.trim() || isTyping}
                  onClick={() => void sendChat(chatInput)}
                  aria-label="Send message"
                >
                  <Icon name="arrowUp" size={13} strokeWidth={2} />
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      <aside className="rail">
        <div className="rail-top">
          <div className="rail-heading">
            <span className="rail-eyebrow"><span className="env-badge">ENV</span>Environment</span>
            <span className="rail-tiny">{currentEnv.vars.length} variables</span>
          </div>

          <div className="env-card scene-enter-soft" key={`env-${selectedApi.id}`}>
            <div className="env-select-wrap" ref={envMenuRef}>
              <button className={`env-select ${envMenuOpen ? "open" : ""}`} onClick={() => setEnvMenuOpen((prev) => !prev)} aria-expanded={envMenuOpen}>
                <span className="env-orb" style={{ borderColor: currentEnv.tone + "2e" }}>
                  <i style={{ background: currentEnv.tone }} />
                </span>
                <span className="env-select-main">
                  <span className="env-name">{activeEnvKey}<span className="env-live">ACTIVE</span></span>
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

            <div className="env-inherit"><span className="pin-dot" />Scoped to <b>{selectedApi.name}</b></div>

            <div className="vars-head">
              <span className="vars-title">Variables <span className="vars-count">{currentEnv.vars.length}</span></span>
              <button className="icon-btn vars-add" title="Add variable" aria-label="Add environment variable" onClick={addEnvVar}>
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
                    <span className={`var-value ${variable.secret && !isRevealed ? "secret" : ""}`} title={variable.secret && !isRevealed ? "Hidden secret" : variable.value}>{shownValue}</span>
                    <div className={`var-actions ${variable.secret ? "always" : ""}`}>
                      {variable.secret && (
                        <button className="var-action" title={isRevealed ? "Hide value" : "Reveal value"} aria-label={isRevealed ? "Hide value" : "Reveal value"} onClick={() => toggleReveal(variable.key)}>
                          <Icon name={isRevealed ? "eyeOff" : "eye"} size={10} />
                        </button>
                      )}
                      <button className="var-action" title="Copy value" aria-label={`Copy ${variable.key}`} onClick={() => copyValue(variable.value, variable.key + " copied")}>
                        <Icon name="copy" size={10} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="env-foot"><Icon name="lock" size={10} />Encrypted at rest · synced 2m ago</div>
          </div>
        </div>

        <section className="history">
          <div className="history-head">
            <div className="history-title">History <span className="history-count">{history.length}</span></div>
            <span className="rail-tiny">All runs</span>
          </div>
          <div className="history-filters">
            <button className={`hf-btn ${historyFilter === "all" ? "active" : ""}`} onClick={() => setHistoryFilter("all")}>
              All <span>{history.length}</span>
            </button>
            <button className={`hf-btn ${historyFilter === "api" ? "active" : ""}`} onClick={() => setHistoryFilter("api")}>
              This API <span>{selectedApiHistoryCount}</span>
            </button>
          </div>
          <div className="history-list">
            {historyGroups.length === 0 ? (
              <div className="history-empty">
                <Icon name="clock" size={18} />
                <strong>No runs yet</strong>
                Send this request to start a trace.
              </div>
            ) : historyGroups.map((group) => (
              <div key={group.date}>
                <div className="history-day">{group.date}</div>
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

      {settingsOpen && (
        <SettingsModal
          draft={draftSettings}
          onChange={(key: SettingsKey, value: AppSettings[SettingsKey]) => setDraftSettings((prev) => ({ ...prev, [key]: value }))}
          onClose={() => setSettingsOpen(false)}
          onSave={saveSettings}
        />
      )}
      {responseData && (
        <ResponseModal response={responseData} onClose={() => setResponseData(null)} notify={notify} />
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

