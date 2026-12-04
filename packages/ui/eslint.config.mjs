import { defineConfig } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// Same rules as the apps (React hooks, a11y basics, TypeScript).
export default defineConfig([...nextVitals, ...nextTs, { settings: { next: { rootDir: "." } } }]);
