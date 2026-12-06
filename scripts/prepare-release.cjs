const { execFileSync } = require("node:child_process");
const { writeFileSync } = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const now = new Date();
const date = [now.getFullYear().toString().slice(-2), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("");

let commit = "nogit";
try {
  commit = execFileSync("git", ["rev-parse", "--short=7", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
} catch {
  console.warn("prepare-release: no git commit found, using 'nogit'.");
}

const versionLabel = `${date}-${commit}`;
const pkg = require(path.join(root, "package.json"));
const info = {
  versionLabel,
  date,
  commit,
  appVersion: pkg.version,
  builtAt: now.toISOString(),
};
writeFileSync(path.join(root, "release-info.json"), JSON.stringify(info, null, 2) + "\n");
console.log(`release label: ${versionLabel}`);
