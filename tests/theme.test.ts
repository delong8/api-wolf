import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applyStoredTheme } from "../src/lib/theme";

describe("theme bootstrapping", () => {
  beforeEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset.theme;
    document.documentElement.style.removeProperty("color-scheme");
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("paints the stored system theme before React mounts without subscribing", () => {
    localStorage.setItem("apiwolf.settings", JSON.stringify({ theme: "system" }));
    const addEventListener = vi.fn();
    vi.spyOn(window, "matchMedia").mockReturnValue({
      matches: false,
      media: "(prefers-color-scheme: dark)",
      onchange: null,
      addEventListener,
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(() => true),
    } as unknown as MediaQueryList);

    applyStoredTheme();

    expect(document.documentElement.dataset.theme).toBe("light");
    expect(document.documentElement.style.colorScheme).toBe("light");
    expect(addEventListener).not.toHaveBeenCalled();
  });
});
