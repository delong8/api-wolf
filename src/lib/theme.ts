import type { ThemeSetting } from "../types";

export type ResolvedTheme = "light" | "dark";

const THEME_QUERY = "(prefers-color-scheme: dark)";

export function resolveTheme(setting: ThemeSetting, prefersDark: boolean): ResolvedTheme {
  if (setting === "light" || setting === "dark") return setting;
  return prefersDark ? "dark" : "light";
}

export function readStoredTheme(): ThemeSetting {
  try {
    const raw = localStorage.getItem("apiwolf.settings");
    if (!raw) return "system";
    const theme = (JSON.parse(raw) as { theme?: unknown }).theme;
    return theme === "light" || theme === "dark" || theme === "system" ? theme : "system";
  } catch {
    return "system";
  }
}

export function applyTheme(setting: ThemeSetting): () => void {
  if (typeof window === "undefined" || typeof document === "undefined") return () => undefined;
  const media = window.matchMedia(THEME_QUERY);
  const sync = () => {
    const resolved = resolveTheme(setting, media.matches);
    document.documentElement.dataset.theme = resolved;
    document.documentElement.style.colorScheme = resolved;
  };
  sync();

  if (setting !== "system") return () => undefined;
  if (typeof media.addEventListener === "function") {
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }
  media.addListener(sync);
  return () => media.removeListener(sync);
}

export function applyStoredTheme(): void {
  applyTheme(readStoredTheme());
}
