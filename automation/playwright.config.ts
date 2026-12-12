import { defineConfig } from "@playwright/test";

// E2E runs against production builds (vite preview), never dev servers, to keep RAM low.
export default defineConfig({
  testDir: "e2e",
  workers: 1,
  webServer: [
    {
      command: "npm --prefix ../frontend/admin run preview",
      url: "http://localhost:4173",
      reuseExistingServer: true,
    },
    {
      command: "npm --prefix ../frontend/LINE run preview",
      url: "http://localhost:4174",
      reuseExistingServer: true,
    },
    {
      command: "./start-backend.sh",
      url: "http://localhost:8000/health",
      reuseExistingServer: true,
      timeout: 120_000,
    },
  ],
  use: { baseURL: "http://localhost:4173" },
});
