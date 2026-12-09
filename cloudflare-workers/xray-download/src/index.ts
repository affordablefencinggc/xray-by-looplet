interface R2Range {
  offset?: number;
  length?: number;
  suffix?: number;
}

interface R2ObjectBody {
  body: ReadableStream;
  size: number;
  etag: string;
  httpEtag: string;
  range?: R2Range;
  writeHttpMetadata(headers: Headers): void;
}

interface R2Bucket {
  get(key: string, options?: { range?: Headers | R2Range }): Promise<R2ObjectBody | null>;
  head(key: string): Promise<{ size: number; httpEtag: string; writeHttpMetadata(headers: Headers): void } | null>;
}

export interface Env {
  DOWNLOADS: R2Bucket;
}

const BUILD = {
  version: "0.1.0",
  commit: "8465e23ac545",
  channel: "Eric's Early Access",
  publishedDate: "9 December 2026",
  aiProvider: "MiniMax (MiniMax-M2.7 via Looplet Edge Proxy)",
  exe: {
    key: "X-Ray-by-Looplet-0.1.0-x64-setup.exe",
    sizeLabel: "252.27 MB",
    sha256: "9cc1268fb62450053e3972a58e49d80d61d3a45a651157b5cc1012bff0e026a1",
    contentType: "application/vnd.microsoft.portable-executable",
  },
  msi: {
    key: "X-Ray-by-Looplet-0.1.0-x64_en-US.msi",
    sizeLabel: "252.55 MB",
    sha256: "68a938d85911ddba34e13fc1d4898634b64f9ead093a527f74e49174ccb8c9d1",
    contentType: "application/x-msi",
  },
} as const;

const ALLOWED_FILES: Record<string, { key: string; contentType: string }> = {
  [BUILD.exe.key]: { key: BUILD.exe.key, contentType: BUILD.exe.contentType },
  [BUILD.msi.key]: { key: BUILD.msi.key, contentType: BUILD.msi.contentType },
};

function renderPageHtml(): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>X-Ray by Looplet — Eric's Early Access Download</title>
  <meta name="robots" content="noindex, nofollow" />
  <style>
    :root {
      --bg: #f4efe6;
      --paper: #fbfaf7;
      --card: #ffffff;
      --ink: #111827;
      --muted: #4b5563;
      --line: #ddd5c7;
      --accent: #b91c1c;
      --accent-dark: #991b1b;
      --ok-bg: #ecfdf5;
      --ok-line: #a7f3d0;
      --ok-ink: #065f46;
      --info-bg: #eff6ff;
      --info-line: #bfdbfe;
      --info-ink: #1e40af;
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: var(--bg);
      color: var(--ink);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      line-height: 1.55;
      -webkit-font-smoothing: antialiased;
    }
    .bookmark-bar {
      background: #111827;
      color: #f9fafb;
      padding: 12px 16px;
      border-bottom: 1px solid rgba(255,255,255,0.12);
    }
    .bookmark-inner {
      max-width: 980px;
      margin: 0 auto;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      font-size: 13px;
    }
    .bookmark-left {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }
    .ea-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      background: var(--accent);
      color: #ffffff;
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      padding: 4px 10px;
      border-radius: 999px;
      white-space: nowrap;
    }
    .kbd {
      display: inline-block;
      background: rgba(255,255,255,0.16);
      border: 1px solid rgba(255,255,255,0.28);
      border-radius: 5px;
      padding: 1px 6px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 12px;
      font-weight: 600;
    }
    .copy-btn {
      background: rgba(255,255,255,0.12);
      color: #ffffff;
      border: 1px solid rgba(255,255,255,0.28);
      border-radius: 999px;
      padding: 7px 14px;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
      min-height: 36px;
      transition: background 140ms ease;
    }
    .copy-btn:hover { background: rgba(255,255,255,0.22); }
    main {
      max-width: 980px;
      margin: 0 auto;
      padding: 28px 16px 56px;
      display: grid;
      gap: 20px;
    }
    .hero {
      background: var(--card);
      border: 1px solid var(--line);
      border-radius: 18px;
      padding: 28px;
      box-shadow: 0 12px 30px -18px rgba(17, 24, 39, 0.25);
    }
    .brand-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 12px;
      margin-bottom: 14px;
    }
    .brand-mark {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: var(--ink);
    }
    .brand-dot {
      width: 26px;
      height: 26px;
      border-radius: 999px;
      background: #111827;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      color: #ffffff;
      font-size: 13px;
      font-weight: 800;
    }
    .status-pill {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 5px 12px;
      border-radius: 999px;
      background: var(--ok-bg);
      border: 1px solid var(--ok-line);
      color: var(--ok-ink);
      font-size: 12px;
      font-weight: 700;
    }
    .status-dot {
      width: 8px;
      height: 8px;
      border-radius: 999px;
      background: #10b981;
      flex-shrink: 0;
    }
    h1 {
      margin: 0 0 8px;
      font-size: clamp(26px, 4vw, 34px);
      line-height: 1.18;
      letter-spacing: -0.02em;
    }
    .subtitle {
      margin: 0 0 22px;
      color: var(--muted);
      font-size: 15px;
      max-width: 72ch;
    }
    .cta-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
      margin-bottom: 16px;
    }
    .btn-primary {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      min-height: 50px;
      padding: 12px 24px;
      border-radius: 12px;
      background: var(--accent);
      color: #ffffff;
      text-decoration: none;
      font-size: 15px;
      font-weight: 700;
      box-shadow: 0 8px 20px -8px rgba(185, 28, 28, 0.55);
      transition: background 140ms ease, transform 120ms ease;
    }
    .btn-primary:hover { background: var(--accent-dark); transform: translateY(-1px); }
    .btn-secondary {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      min-height: 50px;
      padding: 12px 18px;
      border-radius: 12px;
      background: var(--paper);
      color: var(--ink);
      border: 1px solid var(--line);
      text-decoration: none;
      font-size: 14px;
      font-weight: 600;
    }
    .btn-secondary:hover { background: #ede6da; }
    .quick-note {
      background: var(--info-bg);
      border: 1px solid var(--info-line);
      color: var(--info-ink);
      border-radius: 12px;
      padding: 12px 14px;
      font-size: 13px;
      margin-top: 14px;
    }
    .meta-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
      gap: 12px;
      margin-top: 20px;
      padding-top: 18px;
      border-top: 1px solid var(--line);
    }
    .meta-box {
      background: var(--paper);
      border: 1px solid var(--line);
      border-radius: 12px;
      padding: 12px 14px;
    }
    .meta-label {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--muted);
      margin-bottom: 4px;
    }
    .meta-value {
      font-size: 14px;
      font-weight: 700;
      color: var(--ink);
      word-break: break-word;
    }
    .mono {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    }
    .two-col {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
      gap: 20px;
    }
    .card {
      background: var(--card);
      border: 1px solid var(--line);
      border-radius: 16px;
      padding: 22px 24px;
    }
    .card h2 {
      margin: 0 0 12px;
      font-size: 18px;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .tag-added {
      font-size: 11px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      padding: 3px 8px;
      border-radius: 999px;
      background: var(--ok-bg);
      color: var(--ok-ink);
      border: 1px solid var(--ok-line);
    }
    .tag-next {
      font-size: 11px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      padding: 3px 8px;
      border-radius: 999px;
      background: #fef3c7;
      color: #92400e;
      border: 1px solid #fde68a;
    }
    ul.clean {
      margin: 0;
      padding-left: 18px;
      display: grid;
      gap: 10px;
      font-size: 14px;
      color: #1f2937;
    }
    ul.clean li strong { color: var(--ink); }
    .steps {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 14px;
      margin-top: 8px;
    }
    .step {
      background: var(--paper);
      border: 1px solid var(--line);
      border-radius: 12px;
      padding: 14px;
      font-size: 13.5px;
    }
    .step-num {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 24px;
      height: 24px;
      border-radius: 999px;
      background: #111827;
      color: #ffffff;
      font-size: 12px;
      font-weight: 800;
      margin-bottom: 8px;
    }
    details.checksums {
      margin-top: 14px;
      font-size: 12.5px;
      color: var(--muted);
    }
    details.checksums summary {
      cursor: pointer;
      font-weight: 600;
      color: var(--ink);
    }
    .hash-list {
      margin: 10px 0 0;
      padding: 10px 12px;
      background: var(--paper);
      border: 1px solid var(--line);
      border-radius: 10px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 11.5px;
      overflow-x: auto;
      line-height: 1.7;
    }
    footer {
      text-align: center;
      font-size: 12.5px;
      color: var(--muted);
      padding-top: 8px;
    }
    @media (max-width: 600px) {
      .hero { padding: 20px; }
      .card { padding: 18px; }
      .btn-primary, .btn-secondary { width: 100%; }
    }
  </style>
</head>
<body>
  <div class="bookmark-bar" role="region" aria-label="Bookmark reminder">
    <div class="bookmark-inner">
      <div class="bookmark-left">
        <span class="ea-pill">${BUILD.channel}</span>
        <span>
          <strong>Bookmark this page</strong> (<span class="kbd">Ctrl + D</span>) — every new Windows build publishes right here at this same link.
        </span>
      </div>
      <button type="button" class="copy-btn" id="copy-link-btn">Copy page link</button>
    </div>
  </div>

  <main>
    <section class="hero">
      <div class="brand-row">
        <div class="brand-mark">
          <span class="brand-dot" aria-hidden="true">X</span>
          <span>X-RAY BY LOOPLET · DESKTOP</span>
        </div>
        <span class="status-pill">
          <span class="status-dot" aria-hidden="true"></span>
          MiniMax AI Pre-Connected · No Login Needed
        </span>
      </div>

      <h1>Download X-Ray for Windows</h1>
      <p class="subtitle">
        Early Access Windows desktop build for Eric. Opens straight into the workspace with no sign-in required, local CAD/BIM/PDF processing, and the <strong>MiniMax Live Assistant</strong> already connected out of the box.
      </p>

      <div class="cta-row">
        <a class="btn-primary" href="/download/${BUILD.exe.key}" download="${BUILD.exe.key}">
          <span>Download Windows Installer (.exe · ${BUILD.exe.sizeLabel})</span>
        </a>
        <a class="btn-secondary" href="/download/${BUILD.msi.key}" download="${BUILD.msi.key}">
          <span>Alternative MSI Installer (.msi · ${BUILD.msi.sizeLabel})</span>
        </a>
      </div>

      <div class="quick-note">
        <strong>Windows SmartScreen tip:</strong> Because this is an Early Access preview build, Windows Defender SmartScreen may show <em>"Windows protected your PC"</em> the first time you run the installer. Click <strong>More info</strong> &rarr; <strong>Run anyway</strong> to install cleanly.
      </div>

      <div class="meta-grid" aria-label="Current build information">
        <div class="meta-box">
          <div class="meta-label">Version &amp; Build</div>
          <div class="meta-value mono">v${BUILD.version} · ${BUILD.commit}</div>
        </div>
        <div class="meta-box">
          <div class="meta-label">Published</div>
          <div class="meta-value">${BUILD.publishedDate}</div>
        </div>
        <div class="meta-box">
          <div class="meta-label">AI Assistant</div>
          <div class="meta-value">MiniMax-M2.7 (Live)</div>
        </div>
        <div class="meta-box">
          <div class="meta-label">Platform &amp; Access</div>
          <div class="meta-value">Windows 10/11 (64-bit) · No Login</div>
        </div>
      </div>

      <details class="checksums">
        <summary>Verify installer SHA-256 checksums</summary>
        <div class="hash-list">
          <div>${BUILD.exe.key}<br/>SHA-256: ${BUILD.exe.sha256}</div>
          <div style="margin-top:8px;">${BUILD.msi.key}<br/>SHA-256: ${BUILD.msi.sha256}</div>
        </div>
      </details>
    </section>

    <section class="card">
      <h2>Getting started in 60 seconds</h2>
      <div class="steps">
        <div class="step">
          <div class="step-num">1</div>
          <div><strong>Install &amp; launch</strong><br/>Run the <code>.exe</code> installer above. X-Ray opens straight into an empty project — no account or API key setup needed.</div>
        </div>
        <div class="step">
          <div class="step-num">2</div>
          <div><strong>Drop your plans &amp; choose a trade</strong><br/>Pick your trade from the top bar and drop PDF, DWG, DXF, IFC, STEP, Rhino 3DM, or E57/LAZ point clouds directly into <strong>Drawings</strong>.</div>
        </div>
        <div class="step">
          <div class="step-num">3</div>
          <div><strong>Use MiniMax &amp; the red Help? tour</strong><br/>Open <strong>Live Assistant</strong> (bottom-right) to ask MiniMax to trace plans or inspect schedules, or hit the red <strong>Help?</strong> button for step-by-step tours and walkthrough videos.</div>
        </div>
      </div>
    </section>

    <div class="two-col">
      <section class="card">
        <h2>What's been added <span class="tag-added">In ${BUILD.commit}</span></h2>
        <ul class="clean">
          <li><strong>MiniMax Live Assistant pre-wired:</strong> Connected securely via Looplet's cloud proxy (no raw keys on device) with one-step <code>build_design_from_plan_trace</code> plan reconstruction and locked conversation view while running.</li>
          <li><strong>38 CAD, BIM, GIS &amp; LiDAR formats (100% local):</strong> PDF, DXF, DWG (native ACadSharp), IFC, STEP/STP, IGES, Rhino <code>.3dm</code>, ASTM <code>.e57</code> &amp; <code>.laz</code> scans, KML, zipped Shapefile, GeoTIFF DEM, GLTF/OBJ/FBX/STL, SketchUp <code>.skp</code> inspector, and Revit <code>.rvt</code> conversion guidance.</li>
          <li><strong>Accurate Takeoff, GST Quotes &amp; Clean Exports:</strong> Unified AUD Quote PDF (Subtotal ex GST, GST 10%, Total inc GST), zero-double-counting Summary CSV (<code>RowType</code> + separate Per-sheet CSV), frozen-pane formula XLSX, AutoCAD-clean <code>ezdxf</code> DXF export, and IFC/BCF with 480&times;360 plan snapshots.</li>
          <li><strong>Architectural Design &amp; Plan-to-3D:</strong> Exact coordinate entry (<code>9000,0</code> &amp; <code>@3000,0</code>), remembered wall types, sliding doors, stair going/level checks, 5&deg; skillion roof &amp; 90&times;45 MGP10 framing trace, and taller drag-resizable 2D/3D previews.</li>
          <li><strong>Multi-Project Folder Tabs &amp; Interactive Help Tour:</strong> Keep multiple jobs open side-by-side (<code>+</code>), filter screens by 13 trades, and run the pulsing-highlight <strong>Help?</strong> guided tour with cursor-highlighted walkthrough videos + full-size lightbox.</li>
        </ul>
      </section>

      <section class="card">
        <h2>What's being added next <span class="tag-next">Up next</span></h2>
        <ul class="clean">
          <li><strong>Global Back &amp; Forward Navigation (<code>Alt+&larr;</code> / <code>Alt+&rarr;</code>):</strong> Built and ready for the very next bundle — step straight back to your previous workspace screen from the top bar, plus a clearer Back button inside Live Assistant drawers and a non-overlapping tour exit bar.</li>
          <li><strong>Round 6 Live AI Audit Polish:</strong> Final live verification pass on MiniMax plan reconstruction, faithful exterior renders, and Australian standards edition/state citations across Engineering 3D panels.</li>
          <li><strong>Code-Signed Installer &amp; In-App Auto-Updates:</strong> Removing the Windows SmartScreen warning and adding automatic update prompts so new builds install in one click.</li>
          <li><strong>macOS Apple Silicon Build &amp; Optional Project Sync:</strong> Native <code>.dmg</code> desktop release plus optional cross-device project sharing for engineer &amp; builder handoffs.</li>
        </ul>
      </section>
    </div>

    <footer>
      X-Ray by Looplet · Eric's Early Access Portal · Hosted on Cloudflare R2 (Oceania) · Bookmark <span class="mono">https://xray.looplet.com.au/</span> for future releases.
    </footer>
  </main>

  <script>
    (function () {
      var btn = document.getElementById("copy-link-btn");
      if (!btn) return;
      btn.addEventListener("click", function () {
        var url = window.location.href;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(url).then(function () {
            btn.textContent = "Link copied!";
            setTimeout(function () { btn.textContent = "Copy page link"; }, 2200);
          }).catch(function () {
            window.prompt("Copy this Early Access URL to bookmark:", url);
          });
        } else {
          window.prompt("Copy this Early Access URL to bookmark:", url);
        }
      });
    })();
  </script>
</body>
</html>`;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method Not Allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
    }

    if (path === "/" || path === "/index.html") {
      const html = renderPageHtml();
      return new Response(request.method === "HEAD" ? null : html, {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-cache, max-age=0, must-revalidate",
          "X-Robots-Tag": "noindex, nofollow",
        },
      });
    }

    if (path === "/health") {
      return Response.json({
        ok: true,
        version: BUILD.version,
        commit: BUILD.commit,
        channel: BUILD.channel,
      });
    }

    const cleanName = path.replace(/^\/(download\/)?/, "");
    const allowed = ALLOWED_FILES[cleanName];
    if (!allowed) {
      return new Response("Not Found", { status: 404 });
    }

    if (request.method === "HEAD") {
      const headObj = await env.DOWNLOADS.head(allowed.key);
      if (!headObj) return new Response("Installer not found in storage.", { status: 404 });
      const headers = new Headers();
      headObj.writeHttpMetadata(headers);
      headers.set("Content-Type", allowed.contentType);
      headers.set("Content-Length", String(headObj.size));
      headers.set("Content-Disposition", `attachment; filename="${allowed.key}"`);
      headers.set("ETag", headObj.httpEtag);
      headers.set("Accept-Ranges", "bytes");
      headers.set("Cache-Control", "public, max-age=3600");
      return new Response(null, { status: 200, headers });
    }

    const rangeHeader = request.headers.get("range");
    const obj = await env.DOWNLOADS.get(allowed.key, rangeHeader ? { range: request.headers } : undefined);
    if (!obj) {
      return new Response("Installer not found in storage.", { status: 404 });
    }

    const headers = new Headers();
    obj.writeHttpMetadata(headers);
    headers.set("Content-Type", allowed.contentType);
    headers.set("Content-Disposition", `attachment; filename="${allowed.key}"`);
    headers.set("ETag", obj.httpEtag);
    headers.set("Accept-Ranges", "bytes");
    headers.set("Cache-Control", "public, max-age=3600");

    if (rangeHeader && obj.range) {
      const offset = obj.range.offset ?? 0;
      const length = obj.range.length ?? obj.size - offset;
      const end = offset + length - 1;
      headers.set("Content-Range", `bytes ${offset}-${end}/${obj.size}`);
      headers.set("Content-Length", String(length));
      return new Response(obj.body, { status: 206, headers });
    }

    headers.set("Content-Length", String(obj.size));
    return new Response(obj.body, { status: 200, headers });
  },
};
