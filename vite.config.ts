import { readFileSync } from "node:fs";
import { defineConfig } from "vitest/config";

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string };

// Served from GitHub Pages under /<repo>/, so assets must be relative to that path.
export default defineConfig({
  base: "/gym-log-prototype/",
  define: {
    __APP_VERSION__: JSON.stringify(process.env.APP_VERSION ?? `v${pkg.version}-dev`),
  },
  test: {
    include: ["src/**/*.test.ts"],
  },
});
