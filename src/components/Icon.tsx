import { Fragment, type ReactNode } from "react";
import type { HttpMethod } from "../types";
import { methodClass } from "../lib/utils";

interface IconProps {
  name: string;
  size?: number;
  strokeWidth?: number;
  className?: string;
}

export function Icon({ name, size = 14, strokeWidth = 1.7, className = "" }: IconProps) {
  let content: ReactNode;
  switch (name) {
    case "info":
      content = <><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 7.5v.5" /></>;
      break;
    case "search":
      content = <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.6-3.6" /></>;
      break;
    case "plus":
      content = <path d="M12 5v14M5 12h14" />;
      break;
    case "settings":
      content = <><path d="M4 6h5M15 6h5M4 12h8M18 12h2M4 18h2M12 18h8" /><circle cx="12" cy="6" r="2.3" /><circle cx="16" cy="12" r="2.3" /><circle cx="9" cy="18" r="2.3" /></>;
      break;
    case "chevronDown":
      content = <path d="m6 9 6 6 6-6" />;
      break;
    case "copy":
      content = <><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" /></>;
      break;
    case "play":
      content = <path d="M7 4.7v14.6L20 12 7 4.7Z" />;
      break;
    case "sparkles":
      content = <><path d="m12 3-1.8 5.2L5 10l5.2 1.8L12 17l1.8-5.2L19 10l-5.2-1.8L12 3Z" /><path d="M5 3v4M3 5h4M19 17v4M17 19h4" /></>;
      break;
    case "clock":
      content = <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>;
      break;
    case "check":
      content = <path d="m5 12 4 4L19 6" />;
      break;
    case "eye":
      content = <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></>;
      break;
    case "eyeOff":
      content = <><path d="m3 3 18 18" /><path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" /><path d="M9.9 5.2c.7-.1 1.4-.2 2.1-.2 6.5 0 10 7 10 7a18 18 0 0 1-2.1 3.2" /><path d="M6.6 6.6C3.6 8.4 2 12 2 12s3.5 7 10 7c1.4 0 2.7-.3 3.8-.8" /></>;
      break;
    case "star":
      content = <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z" />;
      break;
    case "x":
      content = <path d="M6 6l12 12M18 6 6 18" />;
      break;
    case "globe":
      content = <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.4 2.5 3.6 5.5 3.6 9S14.4 18.5 12 21c-2.4-2.5-3.6-5.5-3.6-9S9.6 5.5 12 3Z" /></>;
      break;
    case "lock":
      content = <><rect x="4" y="10" width="16" height="10" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></>;
      break;
    case "arrowUp":
      content = <path d="M12 19V5m0 0-6 6m6-6 6 6" />;
      break;
    case "trash":
      content = <><path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13" /><path d="M10 11v5M14 11v5" /></>;
      break;
    case "refresh":
      content = <><path d="M20 11a8 8 0 1 0-.8 4.8" /><path d="M20 4v7h-7" /></>;
      break;
    case "folder":
      content = <path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" />;
      break;
    default:
      content = <circle cx="12" cy="12" r="8" />;
  }
  return (
    <svg className={`icon ${className}`} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {content}
    </svg>
  );
}

export function Logo() {
  return (
    <svg className="logo" viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="awLogoGradient" x1="4" y1="2" x2="29" y2="31" gradientUnits="userSpaceOnUse">
          <stop stopColor="#ffad88" />
          <stop offset="0.55" stopColor="#ff7144" />
          <stop offset="1" stopColor="#f05325" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="url(#awLogoGradient)" />
      <path d="M8 10.2 12 13h8l4-2.8v6c0 4.8-3.35 8.2-8 9.7-4.65-1.5-8-4.9-8-9.7v-6Z" fill="#111216" />
      <path d="m11.6 15.4 2.8 1.6-2.8 1.7v-3.3ZM20.4 15.4l-2.8 1.6 2.8 1.7v-3.3Z" fill="#ff936c" />
      <path d="m14.2 21.3 1.8 1.4 1.8-1.4" stroke="#ff936c" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function MethodBadge({ method, size = "" }: { method: HttpMethod; size?: string }) {
  return <span className={`method ${methodClass(method)} ${size}`}>{method}</span>;
}

export function RichText({ text }: { text: string }) {
  const tick = String.fromCharCode(96);
  const pieces = String(text).split(tick);
  return (
    <>
      {pieces.map((piece, index) => index % 2 === 1
        ? <code key={index}>{piece}</code>
        : <Fragment key={index}>{piece}</Fragment>)}
    </>
  );
}

export function TemplateValue({ value }: { value: string }) {
  const parts = String(value).split(/(\{\{[^}]+\}\})/g);
  return (
    <>
      {parts.map((part, index) => part.startsWith("{{")
        ? <span className="template-token" key={index}>{part}</span>
        : <Fragment key={index}>{part}</Fragment>)}
    </>
  );
}

function colorizeJsonLine(line: string, prefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const backslash = String.fromCharCode(92);
  let index = 0;
  let textStart = 0;
  let sequence = 0;
  const pushText = (text: string) => {
    if (!text) return;
    nodes.push(<Fragment key={`${prefix}-t-${sequence++}`}>{text}</Fragment>);
  };
  while (index < line.length) {
    const char = line[index];
    if (char === '"') {
      pushText(line.slice(textStart, index));
      let ending = index + 1;
      while (ending < line.length) {
        if (line[ending] === backslash) { ending += 2; continue; }
        if (line[ending] === '"') break;
        ending += 1;
      }
      const tokenEnd = Math.min(ending + 1, line.length);
      let lookahead = tokenEnd;
      while (lookahead < line.length && line[lookahead] === " ") lookahead += 1;
      const isKey = line[lookahead] === ":";
      nodes.push(<span key={`${prefix}-s-${sequence++}`} className={isKey ? "json-key" : "json-string"}>{line.slice(index, tokenEnd)}</span>);
      index = tokenEnd;
      textStart = index;
      continue;
    }
    if (char === "-" || (char >= "0" && char <= "9")) {
      pushText(line.slice(textStart, index));
      const numberChars = "0123456789+-.eE";
      let ending = index;
      while (ending < line.length && numberChars.indexOf(line[ending]) !== -1) ending += 1;
      nodes.push(<span key={`${prefix}-n-${sequence++}`} className="json-number">{line.slice(index, ending)}</span>);
      index = ending;
      textStart = index;
      continue;
    }
    if (char === "t" || char === "f" || char === "n") {
      const word = ["true", "false", "null"].find((candidate) => line.slice(index, index + candidate.length) === candidate);
      const previous = index > 0 ? line[index - 1] : "";
      if (word && (!previous || !/[A-Za-z0-9_]/.test(previous))) {
        pushText(line.slice(textStart, index));
        nodes.push(<span key={`${prefix}-b-${sequence++}`} className="json-boolean">{word}</span>);
        index += word.length;
        textStart = index;
        continue;
      }
    }
    index += 1;
  }
  pushText(line.slice(textStart));
  return nodes;
}

export function JsonBlock({ data }: { data: unknown }) {
  const lines = JSON.stringify(data, null, 2).split("\n");
  return (
    <div className="code-wrap">
      <div className="code-gutter">
        {lines.map((_, index) => <div key={index}>{index + 1}</div>)}
      </div>
      <div className="code-body">
        {lines.map((line, index) => <div className="code-line" key={index}>{colorizeJsonLine(line, `line-${index}`)}</div>)}
      </div>
    </div>
  );
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (value: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} className={`switch ${checked ? "on" : ""}`} onClick={() => onChange(!checked)} />
  );
}
