import { defineConfig } from "vitest/config";

export default defineConfig({
  esbuild: { jsx: "automatic" },
  test: {
    ...(process.env.VID07_TEST_REPORT
      ? {
          reporters: ["default", "json"],
          outputFile: process.env.VID07_TEST_REPORT,
        }
      : {}),
    include: ["tests/**/*.test.{ts,tsx}"],
  },
  coverage: {
    provider: "v8",
    reporter: ["text", "json-summary", "html"],
    reportsDirectory: "coverage",
    exclude: ["**/dist/**", "**/*.d.ts", "**/*.config.*"],
  },
});
