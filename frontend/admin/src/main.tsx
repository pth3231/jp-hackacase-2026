import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

import "./index.css";
import { App } from "./App";

// shortcut: no OIDC session yet, so always unauthenticated; wire OIDC+MFA with the auth feature.
const root = document.getElementById("root");
if (!root) throw new Error("#root missing");
createRoot(root).render(
  <StrictMode>
    <BrowserRouter>
      <App session={null} />
    </BrowserRouter>
  </StrictMode>,
);
