import { defineConfig } from "vitest/config";

// Served from GitHub Pages under /<repo>/, so assets must be relative to that path.
export default defineConfig({
  base: "/gym-log-prototype/",
  test: {
    include: ["src/**/*.test.ts"],
  },
});
