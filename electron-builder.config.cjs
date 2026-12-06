const path = require("node:path");
const info = require(path.join(__dirname, "release-info.json"));

const artifactName = `apiwolf-${info.versionLabel}-\${os}-\${arch}.\${ext}`;

module.exports = {
  appId: "dev.apiwolf.app",
  productName: "apiwolf",
  copyright: "Copyright © 2026 apiwolf",
  directories: {
    output: "release",
    buildResources: "build",
  },
  files: [
    "dist/renderer/**/*",
    "dist-electron/**/*",
    "package.json",
  ],
  extraResources: [
    { from: "release-info.json", to: "release-info.json" },
  ],
  asar: true,
  compression: "maximum",
  artifactName,
  mac: {
    category: "public.app-category.developer-tools",
    icon: "build/icon.icns",
    identity: null,
    hardenedRuntime: false,
    gatekeeperAssess: false,
    target: [
      { target: "dmg", arch: ["arm64"] },
      { target: "zip", arch: ["arm64"] },
    ],
  },
  dmg: {
    title: `apiwolf ${info.versionLabel}`,
    window: { width: 560, height: 380 },
    contents: [
      { x: 150, y: 190, type: "file" },
      { x: 410, y: 190, type: "link", path: "/Applications" },
    ],
  },
  win: {
    target: [{ target: "nsis", arch: ["x64"] }],
    icon: "build/icon.ico",
    signAndEditExecutable: false,
  },
  nsis: {
    oneClick: false,
    perMachine: false,
    allowToChangeInstallationDirectory: true,
    createDesktopShortcut: true,
    shortcutName: "apiwolf",
  },
};
