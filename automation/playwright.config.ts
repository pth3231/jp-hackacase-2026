import { defineConfig } from "@playwright/test";

// E2E runs against production builds (vite preview), never dev servers, to keep RAM low.
// Its own ports and no server reuse: a developer's running stack (and database) is never touched.
const API = "http://localhost:8100";
const app = (name: string, port: number) => ({
  command: `npm --prefix ../frontend/${name} run preview -- --port ${port.toString()} --strictPort`,
  url: `http://localhost:${port.toString()}`,
  env: { API_PROXY: API },
  reuseExistingServer: false,
});

export default defineConfig({
  testDir: "e2e",
  workers: 1,
  webServer: [
    app("admin", 4273),
    app("LINE", 4274),
    {
      command: "./start-backend.sh",
      url: `${API}/health`,
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
  use: { baseURL: "http://localhost:4273" },
});
