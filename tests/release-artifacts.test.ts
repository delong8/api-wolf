// @vitest-environment node
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const releaseDir = path.join(root, "release");

describe("release artifacts", () => {
  it("has a YYMMDD-commit release label tied to HEAD", () => {
    const info = JSON.parse(readFileSync(path.join(root, "release-info.json"), "utf8")) as { versionLabel: string; commit: string };
    expect(info.versionLabel).toMatch(/^\d{6}-[0-9a-f]{7}$/);
    expect(info.versionLabel.endsWith(info.commit)).toBe(true);
    const head = execFileSync("git", ["rev-parse", "--short=7", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
    expect(info.commit).toBe(head);
  });

  it("contains a macOS arm64 release file with the version in its name", () => {
    const info = JSON.parse(readFileSync(path.join(root, "release-info.json"), "utf8")) as { versionLabel: string };
    const files = readdirSync(releaseDir);
    const mac = files.find((file) => file.startsWith(`apiwolf-${info.versionLabel}-`)
      && /(?:mac|darwin)-arm64/.test(file)
      && (file.endsWith(".dmg") || file.endsWith(".zip")));
    expect(mac, `macOS artifact missing; saw ${files.join(", ")}`).toBeTruthy();
    expect(statSync(path.join(releaseDir, mac as string)).size).toBeGreaterThan(20 * 1024 * 1024);
  });

  it("contains a Windows x64 release file with the version in its name", () => {
    const info = JSON.parse(readFileSync(path.join(root, "release-info.json"), "utf8")) as { versionLabel: string };
    const files = readdirSync(releaseDir);
    const win = files.find((file) => file.startsWith(`apiwolf-${info.versionLabel}-`)
      && /win(?:32|64)?-x64/.test(file)
      && (file.endsWith(".exe") || file.endsWith(".zip")));
    expect(win, `Windows artifact missing; saw ${files.join(", ")}`).toBeTruthy();
    expect(statSync(path.join(releaseDir, win as string)).size).toBeGreaterThan(20 * 1024 * 1024);
  });

  it("keeps the packaged main entry and renderer together", () => {
    expect(existsSync(path.join(root, "dist-electron", "electron", "main.js"))).toBe(true);
    expect(existsSync(path.join(root, "dist", "renderer", "index.html"))).toBe(true);
  });
});
