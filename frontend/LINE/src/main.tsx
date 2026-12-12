import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import "./index.css";
import { RouteList } from "./RouteList";

const env: unknown = import.meta.env.VITE_API_BASE;
const apiBase = typeof env === "string" ? env : "http://localhost:8000";
const root = document.getElementById("root");
if (!root) throw new Error("#root missing");
// shortcut: LIFF init/login is not wired yet; add liff.init + server-side ID-token verification with the auth feature.
createRoot(root).render(
  <StrictMode>
    <RouteList apiBase={apiBase} />
  </StrictMode>,
);
