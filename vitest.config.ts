import { defineConfig } from "vitest/config";
import path from "node:path";

const r = (p: string) => path.resolve(__dirname, p);

export default defineConfig({
  resolve: {
    alias: {
      "@fdl/finance-engine": r("packages/finance-engine/src/index.ts"),
      "@fdl/tax-rules": r("packages/tax-rules/src/index.ts"),
      "@fdl/test-fixtures": r("packages/test-fixtures/src/index.ts"),
      "@/": r("apps/web/") + "/",
    },
  },
  test: {
    include: ["packages/*/test/**/*.test.ts", "apps/web/test/**/*.test.ts"],
    environment: "node",
    reporters: ["default"],
  },
});
