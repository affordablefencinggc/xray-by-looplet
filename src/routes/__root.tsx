import { useEffect } from "react";
import { createRootRoute, HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import { AuthProvider } from "@/lib/auth/provider";
import { PreviewHostBridge } from "@/components/preview-host-bridge";
import { BOOT_GUARD_SOURCE } from "@/lib/boot-guard";
import { OFFLINE_SHELL_PREP_SOURCE, registerOfflineShell } from "@/lib/offline-shell";
import { installStaleChunkPreloadGuard } from "../studio/staleChunkGuard";
// Let Start's client manifest supply the SSR stylesheet URL. A separate ?url
// transform can produce a server-only CSS hash that the client build never emits.
import "../styles.css";

const APP_NAME = "X-Ray by Looplet";

/** B-05: once the page has loaded, keep a copy of the app on this device so it opens again with no connection. */
function OfflineShell() {
  useEffect(() => {
    let cancelled = false;
    const start = () => {
      void registerOfflineShell().then((status) => {
        if (!cancelled) document.documentElement.dataset.offlineShell = status.state;
      });
    };
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
    return () => { cancelled = true; window.removeEventListener("load", start); };
  }, []);
  return null;
}

/** One-shot auto-reload when a stale tab requests a dynamic chunk hash from an earlier build. */
function StaleChunkGuard() {
  useEffect(() => installStaleChunkPreloadGuard(), []);
  return null;
}

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: APP_NAME },
      {
        name: "description",
        content:
          "Multi-discipline construction-plan takeoff studio for engineers, architects, civil & structural engineers, draftsmen and builders. PDF/DXF/IFC in — scale, mark, evidence, BOM. Quantities never invented.",
      },
      { name: "theme-color", content: "#ebe4d4" },
    ],
    links: [
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500;600&display=swap",
      },
      { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
      { rel: "manifest", href: "/__grok/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/__grok/icon-180.png" },
    ],
  }),
  component: () => (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Before any module loads: lets the offline copy be told about every file the page loads. */}
        <script dangerouslySetInnerHTML={{ __html: OFFLINE_SHELL_PREP_SOURCE }} />
        <HeadContent />
      </head>
      <body>
        <PreviewHostBridge />
        <OfflineShell />
        <StaleChunkGuard />
        <AuthProvider>
          <Outlet />
        </AuthProvider>
        {/* A classic inline script runs before any deferred module, so this is
            the one place that executes ahead of every dependency in the bundle.
            polygon-clipping's bundled splaytree assigns Tree.prototype.toString
            at module-evaluation time; were toString read-only, that throw would
            abort the route module, and no render boundary can catch a module
            that never finished evaluating. */}
        <script dangerouslySetInnerHTML={{ __html: BOOT_GUARD_SOURCE }} />
        <Scripts />
      </body>
    </html>
  ),
});
