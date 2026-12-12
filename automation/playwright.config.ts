import { defineConfig } from "@playwright/test";

// E2E runs against production builds (vite preview), never dev servers, to keep RAM low.
export default defineConfig({
  testDir: "e2e",
  workers: 1,
  webServer: {
    command: "npm --prefix ../frontend/admin run preview",
    url: "http://localhost:4173",
    reuseExistingServer: true,
  },
  use: { baseURL: "http://localhost:4173" },
});
