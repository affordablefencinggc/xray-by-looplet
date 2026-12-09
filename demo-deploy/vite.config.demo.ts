import { cpSync, existsSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath, URL } from "node:url";
import { join, resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const repoRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));
const outDir = resolve(repoRoot, "dist-demo");
const publicDir = resolve(repoRoot, "public");

function copyDemoPublicAssetsPlugin(): Plugin {
  return {
    name: "xray-demo-public-assets",
    closeBundle() {
      const copyFiltered = (src: string, dest: string) => {
        if (!existsSync(src)) return;
        const stat = statSync(src);
        if (stat.isDirectory()) {
          mkdirSync(dest, { recursive: true });
          for (const entry of readdirSync(src)) {
            if (entry === "sources" || entry === "industry-coverage") continue;
            copyFiltered(join(src, entry), join(dest, entry));
          }
          return;
        }
        // Keep bundle crisp and well under Cloudflare Workers 25 MiB asset limit;
        // demo viewer renders from source-building.json + source-page-*.png + wireframe-*.svg.
        if (src.toLowerCase().endsWith(".pdf") || src.toLowerCase().endsWith(".exe")) return;
        if (stat.size > 20 * 1024 * 1024) return;
        mkdirSync(resolve(dest, ".."), { recursive: true });
        cpSync(src, dest);
      };
      copyFiltered(publicDir, outDir);
    },
  };
}

export default defineConfig({
  root: repoRoot,
  base: "/",
  publicDir: false,
  define: {
    "import.meta.env.VITE_ENGINEER_DEMO": JSON.stringify("1"),
    "import.meta.env.VITE_DISABLE_UPLOADS": JSON.stringify("1"),
  },
  plugins: [tailwindcss(), viteReact(), copyDemoPublicAssetsPlugin()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("../src", import.meta.url)),
    },
  },
  build: {
    outDir,
    emptyOutDir: true,
    sourcemap: false,
  },
});
