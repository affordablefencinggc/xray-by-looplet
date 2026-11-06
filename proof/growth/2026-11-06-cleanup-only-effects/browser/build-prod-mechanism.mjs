// Builds the mechanism probe against React's PRODUCTION build (vite build, mode production, nothing minified so React's function names stay readable) into node_modules/.cache/w-tmp.
import { build } from "vite";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "prod-mechanism");
const outDir = resolve(import.meta.dirname, "../../../../node_modules/.cache/w-tmp/prod-mechanism");
await build({ root, configFile: false, mode: "production", logLevel: "warn", define: { "process.env.NODE_ENV": JSON.stringify("production") },
  build: { outDir, emptyOutDir: true, minify: false, sourcemap: false, rollupOptions: { input: resolve(root, "index.html") } } });
console.log("built", outDir);
