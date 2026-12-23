import { useEffect, useState, type ReactNode, type RefObject } from "react";
import type { AppInfo, AppSettings, LlmConfig, ResponseData, SettingsKey } from "../types";
import pkg from "../../package.json";
import { ZOOM_MIN, ZOOM_MAX } from "../data";
import type { Translator, UiLocale } from "../lib/i18n";
import { byteSize, copyToClipboard, statusLabel } from "../lib/utils";
import { Icon, JsonBlock, MethodBadge, Switch } from "./Icon";

function ModalShell({ children, onClose, className = "", label }: { children: ReactNode; onClose: () => void; className?: string; label?: string }) {
  return (
    <div className="overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className={`modal ${className}`} role="dialog" aria-label={label} aria-modal="true">{children}</div>
    </div>
  );
}

export function AboutModal({ info, t, onClose, trigger }: {
  info: AppInfo | null;
  t: Translator;
  onClose: () => void;
  trigger: RefObject<HTMLButtonElement | null>;
}) {
  useEffect(() => () => trigger.current?.focus(), [trigger]);
  const platform = info?.platform === "darwin" ? "macOS" : info?.platform === "win32" ? "Windows" : info?.platform;
  const repository = "repository" in pkg ? pkg.repository : null;
  const url = typeof repository === "string" && repository.startsWith("https://") ? repository : null;
  return (
    <ModalShell className="about-modal" label={t("about.title")} onClose={onClose}>
      <div className="modal-head">
        <div className="modal-icon"><Icon name="info" size={16} /></div>
        <div className="modal-title-wrap">
          <h2 className="modal-title">{t("about.title")} apiwolf</h2>
          <p className="modal-sub">{t("about.description")}</p>
        </div>
        <button autoFocus className="icon-btn modal-close" onClick={onClose} aria-label={t("about.close")}><Icon name="x" /></button>
      </div>
      <dl className="modal-body about-details">
        <dt>{t("about.version")}</dt><dd>{info?.appVersion || pkg.version}</dd>
        <dt>{t("about.build")}</dt><dd>{info?.versionLabel || "dev"}</dd>
        {platform && <><dt>{t("about.platform")}</dt><dd>{[platform, info?.arch].filter(Boolean).join(" · ")}</dd></>}
        <dt>{t("about.license")}</dt><dd>{pkg.license}</dd>
        <dt>{t("about.repository")}</dt>
        <dd>{url ? <a href={url} target="_blank" rel="noopener noreferrer">{url}</a> : t("about.unset")}</dd>
      </dl>
    </ModalShell>
  );
}

interface SettingsModalProps {
  draft: AppSettings;
  onChange: (key: SettingsKey, value: AppSettings[SettingsKey]) => void;
  onClose: () => void;
  onSave: () => void;
  t: Translator;
  onTestLlm: (config: LlmConfig) => Promise<{ ok: boolean; message: string }>;
}

interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

function SegmentedControl<T extends string>({ value, options, onChange, label }: {
  value: T;
  options: Array<SegmentOption<T>>;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div className="segmented-control" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={`segment ${value === option.value ? "active" : ""}`}
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function SettingsModal({ draft, onChange, onClose, onSave, t, onTestLlm }: SettingsModalProps) {
  const [testingLlm, setTestingLlm] = useState(false);
  const [tested, setTested] = useState<{ config: LlmConfig; ok: boolean; message: string } | null>(null);
  const testConnection = async () => {
    setTestingLlm(true);
    setTested(null);
    try {
      setTested({ config: draft.llm, ...await onTestLlm(draft.llm) });
    } finally {
      setTestingLlm(false);
    }
  };
  const languageOptions: Array<SegmentOption<AppSettings["language"]>> = [
    { value: "zh", label: t("settings.languageChinese") },
    { value: "en", label: t("settings.languageEnglish") },
    { value: "system", label: t("settings.languageSystem") },
  ];
  const themeOptions: Array<SegmentOption<AppSettings["theme"]>> = [
    { value: "light", label: t("settings.themeLight") },
    { value: "dark", label: t("settings.themeDark") },
    { value: "system", label: t("settings.themeSystem") },
  ];
  return (
    <ModalShell onClose={onClose} className="settings-modal">
      <div className="modal-head">
        <div className="modal-icon"><Icon name="settings" size={14} /></div>
        <div className="modal-title-wrap">
          <h2 className="modal-title">{t("settings.title")}</h2>
          <p className="modal-sub">{t("settings.subtitle")}</p>
        </div>
        <button className="icon-btn modal-close" onClick={onClose} aria-label={t("settings.close")}><Icon name="x" size={14} /></button>
      </div>
      <div className="modal-body">
        <section className="settings-section">
          <div className="settings-section-title">{t("settings.sectionAppearance")}</div>
          <div className="setting-row">
            <div className="setting-copy">
              <span className="setting-name">{t("settings.language")}</span>
              <span className="setting-desc">{t("settings.languageDesc")}</span>
            </div>
            <SegmentedControl
              value={draft.language}
              options={languageOptions}
              onChange={(value) => onChange("language", value)}
              label={t("settings.language")}
            />
          </div>
          <div className="setting-row">
            <div className="setting-copy">
              <span className="setting-name">{t("settings.theme")}</span>
              <span className="setting-desc">{t("settings.themeDesc")}</span>
            </div>
            <SegmentedControl
              value={draft.theme}
              options={themeOptions}
              onChange={(value) => onChange("theme", value)}
              label={t("settings.theme")}
            />
          </div>
          <div className="setting-row">
            <div className="setting-copy">
              <label className="setting-name" htmlFor="settings-zoom">{t("settings.zoom")}</label>
              <span className="setting-desc">{t("settings.zoomDesc")}</span>
            </div>
            <input id="settings-zoom" type="range" min={ZOOM_MIN} max={ZOOM_MAX}
              value={draft.zoom} aria-valuetext={draft.zoom + "%"}
              onChange={(event) => onChange("zoom", event.currentTarget.valueAsNumber)} />
            <output className="zoom-value" htmlFor="settings-zoom">{draft.zoom}%</output>
          </div>
        </section>
        <section className="settings-section">
          <div className="settings-section-title">{t("settings.sectionRequest")}</div>
          <div className="setting-row">
            <div className="setting-copy">
              <span className="setting-name">{t("settings.requestTimeout")}</span>
              <span className="setting-desc">{t("settings.requestTimeoutDesc")}</span>
            </div>
            <select className="select-input" value={draft.timeout} onChange={(event) => onChange("timeout", event.target.value)} aria-label={t("settings.requestTimeout")}>
              <option value="10 seconds">{t("settings.timeout10")}</option>
              <option value="30 seconds">{t("settings.timeout30")}</option>
              <option value="60 seconds">{t("settings.timeout60")}</option>
              <option value="No timeout">{t("settings.timeoutNone")}</option>
            </select>
          </div>
          <div className="setting-row">
            <div className="setting-copy">
              <span className="setting-name">{t("settings.followRedirects")}</span>
              <span className="setting-desc">{t("settings.followRedirectsDesc")}</span>
            </div>
            <Switch checked={draft.followRedirects} onChange={(value) => onChange("followRedirects", value)} label={t("settings.followRedirects")} />
          </div>
          <div className="setting-row">
            <div className="setting-copy">
              <span className="setting-name">{t("settings.verifyTls")}</span>
              <span className="setting-desc">{t("settings.verifyTlsDesc")}</span>
            </div>
            <Switch checked={draft.verifySSL} onChange={(value) => onChange("verifySSL", value)} label={t("settings.verifyTls")} />
          </div>
          <div className="setting-row">
            <div className="setting-copy">
              <span className="setting-name">{t("settings.autoIdempotency")}</span>
              <span className="setting-desc">{t("settings.autoIdempotencyDesc")}</span>
            </div>
            <Switch checked={draft.autoIdempotency} onChange={(value) => onChange("autoIdempotency", value)} label={t("settings.autoIdempotency")} />
          </div>
        </section>
        <section className="settings-section">
          <div className="settings-section-title">pi agent</div>
          <div className="llm-fields">
            <label className="llm-field"><span className="setting-name">{t("settings.apiBaseUrl")}</span>
              <input className="text-input" aria-label={t("settings.apiBaseUrl")} value={draft.llm.baseUrl} placeholder="https://api.openai.com/v1"
                onChange={(event) => onChange("llm", { ...draft.llm, baseUrl: event.currentTarget.value, apiKey: "" })} />
            </label>
            <label className="llm-field"><span className="setting-name">{t("settings.apiKey")}</span>
              <input className="text-input" type="password" aria-label={t("settings.apiKey")} value={draft.llm.apiKey} placeholder={t("settings.apiKeyPlaceholder")} onChange={(event) => onChange("llm", { ...draft.llm, apiKey: event.currentTarget.value })} />
            </label>
            <label className="llm-field"><span className="setting-name">{t("settings.model")}</span>
              <input className="text-input" aria-label={t("settings.model")} value={draft.llm.model} placeholder="gpt-4o-mini" onChange={(event) => onChange("llm", { ...draft.llm, model: event.currentTarget.value })} />
            </label>
            <label className="llm-field"><span className="setting-name">{t("settings.apiVersion")}</span>
              <select className="select-input llm-version" aria-label={t("settings.apiVersion")} value={draft.llm.apiVersion} onChange={(event) => onChange("llm", { ...draft.llm, apiVersion: event.currentTarget.value as LlmConfig["apiVersion"] })}>
                <option value="chat-completions">/chat/completions</option>
                <option value="response">/response</option>
                <option value="responses">OpenAI /responses</option>
                <option value="anthropic">Anthropic /messages</option>
              </select>
            </label>
            <div className="llm-test-row">
              <button className="btn" type="button" disabled={testingLlm} onClick={testConnection}>
                {testingLlm ? t("settings.testingLlm") : t("settings.testLlm")}
              </button>
              {tested?.config === draft.llm && <span role="status" className="llm-test-message"
                style={{ color: tested.ok ? "var(--green)" : "var(--red)" }}>{tested.message}</span>}
            </div>
          </div>
          <span className="setting-desc llm-help">{t("settings.llmDesc")}</span>
          <label className="setting-name" htmlFor="system-prompt">{t("settings.systemPrompts")}</label>
          <span className="setting-desc" id="system-prompt-desc">{t("settings.systemPromptsDesc")}</span>
          <textarea id="system-prompt" aria-describedby="system-prompt-desc" rows={4}
            value={draft.systemPrompt} placeholder={t("settings.systemPromptsPlaceholder")}
            onChange={(event) => onChange("systemPrompt", event.currentTarget.value)} />
        </section>
        <section className="settings-section">
          <div className="settings-section-title">{t("settings.sectionGeneral")}</div>
          <div className="setting-row">
            <div className="setting-copy">
              <span className="setting-name">{t("settings.saveHistory")}</span>
              <span className="setting-desc">{t("settings.saveHistoryDesc")}</span>
            </div>
            <Switch checked={draft.saveHistory} onChange={(value) => onChange("saveHistory", value)} label={t("settings.saveHistory")} />
          </div>
        </section>
      </div>
      <div className="modal-foot">
        <span className="modal-foot-note">{t("settings.footer")}</span>
        <button className="btn" onClick={onClose}>{t("settings.cancel")}</button>
        <button className="btn primary" onClick={onSave}>{t("settings.save")}</button>
      </div>
    </ModalShell>
  );
}

interface ResponseModalProps {
  response: ResponseData;
  onClose: () => void;
  notify: (message: string) => void;
  t: Translator;
  locale: UiLocale;
}

export function ResponseModal({ response, onClose, notify, t, locale }: ResponseModalProps) {
  const [tab, setTab] = useState<"body" | "headers">("body");
  const isError = response.status >= 400;
  const headers = [
    ["content-type", "application/json; charset=utf-8"],
    ["x-request-id", "req_demo_9c2"],
    ["x-atlas-version", "2026-04-10"],
    ["x-ratelimit-remaining", "4821"],
    ["cache-control", "no-store"],
    ["server", "atlas-edge"],
  ];
  const copyResponse = () => copyToClipboard(JSON.stringify(response.body, null, 2), (error) => notify(error || t("response.copied")));
  return (
    <ModalShell onClose={onClose} className="response-modal">
      <div className="modal-head response-head">
        <div className="resp-identity">
          <MethodBadge method={response.method} size="lg" />
          <div className="resp-identity-copy">
            <div className="resp-title">{response.name}</div>
            <div className="resp-path">{response.path}</div>
          </div>
        </div>
        <div className="resp-metrics">
          <span className={`resp-status ${isError ? "err" : "ok"}`}>{statusLabel(response.status, locale)}</span>
          <span className="resp-metric">{response.duration} ms</span>
          <span className="resp-metric">{byteSize(response.body)}</span>
        </div>
        <button className="icon-btn modal-close" onClick={onClose} aria-label={t("response.close")}><Icon name="x" size={14} /></button>
      </div>
      <div className="resp-toolbar">
        <div className="resp-tabs">
          <button className={`resp-tab ${tab === "body" ? "active" : ""}`} onClick={() => setTab("body")}>{t("response.body")}</button>
          <button className={`resp-tab ${tab === "headers" ? "active" : ""}`} onClick={() => setTab("headers")}>{t("response.headers")}</button>
        </div>
        <div style={{ marginLeft: "auto", display: "flex", gap: "3px" }}>
          <button className="icon-btn" title={t("response.copy")} onClick={copyResponse}><Icon name="copy" size={12} /></button>
        </div>
      </div>
      <div className="resp-body">
        {tab === "body"
          ? <div className="resp-code"><JsonBlock data={response.body} /></div>
          : (
            <div className="resp-headers">
              {headers.map(([key, value]) => (
                <div className="resp-header-row" key={key}>
                  <span className="resp-header-key">{key}</span>
                  <span className="resp-header-value">{value}</span>
                </div>
              ))}
            </div>
          )}
      </div>
      <div className="response-foot">
        <Icon name="lock" size={11} />
        <span>{t("response.footer")}</span>
        <span className="demo-tag">{t("response.demo")}</span>
      </div>
    </ModalShell>
  );
}
