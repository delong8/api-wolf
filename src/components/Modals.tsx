import { useState, type ReactNode } from "react";
import type { AppSettings, ResponseData, SettingsKey } from "../types";
import { byteSize, copyToClipboard, statusLabel } from "../lib/utils";
import { Icon, JsonBlock, MethodBadge, Switch } from "./Icon";

function ModalShell({ children, onClose, className = "" }: { children: ReactNode; onClose: () => void; className?: string }) {
  return (
    <div className="overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className={`modal ${className}`} role="dialog" aria-modal="true">{children}</div>
    </div>
  );
}

interface SettingsModalProps {
  draft: AppSettings;
  onChange: (key: SettingsKey, value: AppSettings[SettingsKey]) => void;
  onClose: () => void;
  onSave: () => void;
}

export function SettingsModal({ draft, onChange, onClose, onSave }: SettingsModalProps) {
  return (
    <ModalShell onClose={onClose} className="settings-modal">
      <div className="modal-head">
        <div className="modal-icon"><Icon name="settings" size={14} /></div>
        <div className="modal-title-wrap">
          <h2 className="modal-title">Global settings</h2>
          <p className="modal-sub">Defaults applied to every request in the Atlas Labs workspace.</p>
        </div>
        <button className="icon-btn modal-close" onClick={onClose} aria-label="Close settings"><Icon name="x" size={14} /></button>
      </div>
      <div className="modal-body">
        <section className="settings-section">
          <div className="settings-section-title">Request defaults</div>
          <div className="setting-row">
            <div className="setting-copy">
              <span className="setting-name">Request timeout</span>
              <span className="setting-desc">Abort a request when it exceeds this duration.</span>
            </div>
            <select className="select-input" value={draft.timeout} onChange={(event) => onChange("timeout", event.target.value)} aria-label="Request timeout">
              <option>10 seconds</option>
              <option>30 seconds</option>
              <option>60 seconds</option>
              <option>No timeout</option>
            </select>
          </div>
          <div className="setting-row">
            <div className="setting-copy">
              <span className="setting-name">Follow redirects</span>
              <span className="setting-desc">Automatically follow 3xx responses, up to 5 hops.</span>
            </div>
            <Switch checked={draft.followRedirects} onChange={(value) => onChange("followRedirects", value)} label="Follow redirects" />
          </div>
          <div className="setting-row">
            <div className="setting-copy">
              <span className="setting-name">Verify TLS certificates</span>
              <span className="setting-desc">Reject untrusted or expired certificates.</span>
            </div>
            <Switch checked={draft.verifySSL} onChange={(value) => onChange("verifySSL", value)} label="Verify TLS certificates" />
          </div>
          <div className="setting-row">
            <div className="setting-copy">
              <span className="setting-name">Auto-generate idempotency keys</span>
              <span className="setting-desc">Attach a key to every mutating request automatically.</span>
            </div>
            <Switch checked={draft.autoIdempotency} onChange={(value) => onChange("autoIdempotency", value)} label="Auto-generate idempotency keys" />
          </div>
        </section>
        <section className="settings-section">
          <div className="settings-section-title">Workspace</div>
          <div className="setting-row">
            <div className="setting-copy">
              <span className="setting-name">Save request history</span>
              <span className="setting-desc">Keep the last 500 responses available on this device.</span>
            </div>
            <Switch checked={draft.saveHistory} onChange={(value) => onChange("saveHistory", value)} label="Save request history" />
          </div>
          <div className="setting-row">
            <div className="setting-copy">
              <span className="setting-name">Share anonymous diagnostics</span>
              <span className="setting-desc">Send crash reports and performance samples to apiwolf.</span>
            </div>
            <Switch checked={draft.diagnostics} onChange={(value) => onChange("diagnostics", value)} label="Share anonymous diagnostics" />
          </div>
        </section>
      </div>
      <div className="modal-foot">
        <span className="modal-foot-note">Preferences are stored locally by the Electron app.</span>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn primary" onClick={onSave}>Save changes</button>
      </div>
    </ModalShell>
  );
}

interface ResponseModalProps {
  response: ResponseData;
  onClose: () => void;
  notify: (message: string) => void;
}

export function ResponseModal({ response, onClose, notify }: ResponseModalProps) {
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
  const copyResponse = () => copyToClipboard(JSON.stringify(response.body, null, 2), (error) => notify(error || "Response copied to clipboard"));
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
          <span className={`resp-status ${isError ? "err" : "ok"}`}>{statusLabel(response.status)}</span>
          <span className="resp-metric">{response.duration} ms</span>
          <span className="resp-metric">{byteSize(response.body)}</span>
        </div>
        <button className="icon-btn modal-close" onClick={onClose} aria-label="Close response"><Icon name="x" size={14} /></button>
      </div>
      <div className="resp-toolbar">
        <div className="resp-tabs">
          <button className={`resp-tab ${tab === "body" ? "active" : ""}`} onClick={() => setTab("body")}>Body</button>
          <button className={`resp-tab ${tab === "headers" ? "active" : ""}`} onClick={() => setTab("headers")}>Headers</button>
        </div>
        <div style={{ marginLeft: "auto", display: "flex", gap: "3px" }}>
          <button className="icon-btn" title="Copy response" onClick={copyResponse}><Icon name="copy" size={12} /></button>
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
        <span>Response captured in Electron · request simulated by the local runner.</span>
        <span className="demo-tag">DEMO</span>
      </div>
    </ModalShell>
  );
}
