import { bindings, defineConfig, defineWorker } from "@cloudflare/config";

export default defineConfig({
  worker: defineWorker({
    name: "xray-download",
    compatibilityDate: "2026-12-09",
    entrypoint: "./src/index.ts",
    workersDev: true,
    domains: ["xray.looplet.com.au"],
    observability: {
      enabled: true,
      logs: { enabled: true },
      traces: { enabled: true },
    },
    env: {
      DOWNLOADS: bindings.r2({ name: "xray-downloads" }),
    },
  }),
});
