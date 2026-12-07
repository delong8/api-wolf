import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { getPlatform } from "./lib/bridge";
import { applyStoredTheme } from "./lib/theme";
import "./renderer/styles.css";
import "./renderer/electron.css";

document.documentElement.dataset.platform = getPlatform();
applyStoredTheme();

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
