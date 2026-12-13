/// <reference types="vitest/config" />
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

// E2E points the preview at its own API; everyone else gets the local backend.
export default defineConfig(({ mode }) => {
  const proxy = { "/api": loadEnv(mode, ".", "API_")["API_PROXY"] ?? "http://localhost:8000" };
  return {
    plugins: [react(), tailwindcss()],
    // The browser calls /api on its own origin; forward it to the backend (dev and `vite preview`).
    server: { proxy },
    preview: { proxy },
    test: {
      environment: "jsdom",
      globals: true,
      // Tests never load Google, whatever .env.local holds.
      env: { VITE_GOOGLE_MAPS_API_KEY: "" },
      setupFiles: ["./src/test-setup.ts"],
      include: ["src/**/*.test.{ts,tsx}"],
      coverage: {
        provider: "v8",
        include: ["src/**"],
        exclude: ["src/main.tsx", "src/**/*.test.*"],
        thresholds: { lines: 80 },
      },
    },
  };
});
