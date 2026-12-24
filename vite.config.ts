import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vitest/config";

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [svelte()],
  base: "./",
  // Tests need Svelte's browser build, or $state and $effect don't run.
  resolve: mode === "test" ? { conditions: ["browser"] } : {},
  test: { environment: "jsdom", setupFiles: "src/test/setup.ts" },
}));
