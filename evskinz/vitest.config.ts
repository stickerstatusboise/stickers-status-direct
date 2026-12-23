import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)), "server-only": fileURLToPath(new URL("./src/server/test/empty.ts", import.meta.url)) } },
  test: { include: ["src/**/*.test.ts"], testTimeout: 30000, hookTimeout: 60000 },
});
