import { defineConfig } from "vitest/config";
import path from "path";

// Unit tests for the web app: `npm test`. They run in Node, with no browser,
// Firebase or backend; modules that reach those are mocked in the test.
export default defineConfig({
    resolve: { alias: { "@": path.resolve(__dirname, "src") } },
    test: { environment: "node", include: ["src/**/*.test.ts"] },
});
