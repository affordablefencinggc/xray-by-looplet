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
  text(): Promise<string>;
  json<T = unknown>(): Promise<T>;
  writeHttpMetadata(headers: Headers): void;
}

interface R2Bucket {
  get(key: string, options?: { range?: Headers | R2Range }): Promise<R2ObjectBody | null>;
  head(key: string): Promise<{ size: number; httpEtag: string; writeHttpMetadata(headers: Headers): void } | null>;
  put(key: string, value: string | ArrayBuffer | ReadableStream, options?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
}

export interface Env {
  DOWNLOADS: R2Bucket;
}

const BUILD = {
  version: "2.0.0",
  commit: "aefa265ab",
  channel: "Eric's Early Access",
  publishedDate: "21 December 2026",
  aiProvider: "Claude, ChatGPT, Gemini (1-Click Login) & MiniMax",
  exe: {
    key: "X-Ray-by-Looplet-2.0.0-x64-setup.exe",
    sizeLabel: "261.64 MB",
    sha256: "fb381cbb65f6d4e7bb9c292fba2018cf3682ee5003fdbd0b7c5317bf31cfd154",
    contentType: "application/vnd.microsoft.portable-executable",
  },
  msi: {
    key: "X-Ray-by-Looplet-2.0.0-x64_en-US.msi",
    sizeLabel: "262.31 MB",
    sha256: "de22299593b4c57135e698a9a73ed2de95c8a0c33df140a80386d3412a2741ec",
    contentType: "application/x-msi",
  },
} as const;

const SCREENS = [
  {
    id: "drawings",
    num: "1",
    label: "Drawings",
    file: "01-drawings.png",
    caption: "Drop PDF, DWG, DXF, IFC, STEP, Rhino 3DM, or E57/LAZ point clouds straight into the project with SHA-256 identity and multi-project folder tabs.",
  },
  {
    id: "takeoff-measure",
    num: "2",
    label: "Takeoff · Measure",
    file: "02-takeoff-measure.png",
    caption: "Lock a two-point or printed PDF scale and trace calibrated runs, areas, rectangles, circles, and gate deductions with vector snapping.",
  },
  {
    id: "takeoff-quantities",
    num: "3",
    label: "Quantities & BOM",
    file: "03-takeoff-quantities.png",
    caption: "Project material takeoff register with resizable 2D/3D measured previews, zero-double-counting Summary CSV, Per-sheet CSV, and formula XLSX.",
  },
  {
    id: "design-studio",
    num: "4",
    label: "Design · 2D & 3D",
    file: "04-design-studio.png",
    caption: "Parametric 2D drafting + live 3D cutaway with exact mm coordinate entry, remembered wall types, sliding doors, stairs, columns, roofs, and sections.",
  },
  {
    id: "visualise-3d",
    num: "5",
    label: "Visualise · 3D & Eng",
    file: "05-visualise-3d.png",
    caption: "Source-linked 3D plan reconstruction plus interactive Engineering 3D demonstrations (AS/NZS 3679.1 section stiffness, retaining walls, services).",
  },
  {
    id: "visualise-renders",
    num: "6",
    label: "Visualise · Renders",
    file: "06-visualise-renders.png",
    caption: "Record camera angles, pick exterior/interior appearance briefs, import site boundaries, and generate faithful AI real-life visualisations.",
  },
  {
    id: "estimate-pricing",
    num: "7",
    label: "Estimate & Quote",
    file: "07-estimate-pricing.png",
    caption: "Trade-specific worksheets, supplier CSV/XLSX price books, AU GST 10% tax status validation, and unified AUD grand-total Quote PDFs.",
  },
  {
    id: "checks-evidence",
    num: "8",
    label: "Checks & Export",
    file: "08-checks-evidence.png",
    caption: "Model geometry & quote readiness checks, state NCC edition lookup, source SHA-256 register, and AutoCAD-clean DXF, IFC & BCF exports.",
  },
] as const;

const ALLOWED_FILES: Record<string, { key: string; contentType: string }> = {
  [BUILD.exe.key]: { key: BUILD.exe.key, contentType: BUILD.exe.contentType },
  [BUILD.msi.key]: { key: BUILD.msi.key, contentType: BUILD.msi.contentType },
};

const ALLOWED_SCREENS = new Set<string>(SCREENS.map((s) => s.file));
const VALID_SCREEN_IDS = new Set<string>(SCREENS.map((s) => s.id));
const VALID_TAGS = new Set(["feedback", "bug", "idea", "question", "great"]);
const COMMENTS_KEY = "feedback/comments.json";

interface FeedbackComment {
  id: string;
  screenId: string;
  author: string;
  tag: "feedback" | "bug" | "idea" | "question" | "great";
  text: string;
  xPct: number | null;
  yPct: number | null;
  buildCommit: string;
  createdAt: string;
  resolved: boolean;
}

async function readComments(env: Env): Promise<FeedbackComment[]> {
  const obj = await env.DOWNLOADS.get(COMMENTS_KEY);
  if (!obj) return [];
  try {
    const parsed = await obj.json<{ comments?: unknown }>();
    return Array.isArray(parsed?.comments) ? (parsed.comments as FeedbackComment[]) : [];
  } catch {
    return [];
  }
}

async function writeComments(env: Env, comments: FeedbackComment[]): Promise<void> {
  await env.DOWNLOADS.put(
    COMMENTS_KEY,
    JSON.stringify({ updatedAt: new Date().toISOString(), comments: comments.slice(-500) }, null, 2),
    { httpMetadata: { contentType: "application/json; charset=utf-8" } },
  );
}

function renderPageHtml(): string {
  const screensJson = JSON.stringify(SCREENS).replace(/</g, "\\u003c");
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>X-Ray by Looplet — Eric's Early Access Download &amp; Review</title>
  <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='16' fill='%23111827'/%3E%3Ctext x='16' y='22' text-anchor='middle' font-family='system-ui,sans-serif' font-weight='800' font-size='18' fill='%23fff'%3EX%3C/text%3E%3C/svg%3E" />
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
      max-width: 1180px;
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
      max-width: 1180px;
      margin: 0 auto;
      padding: 28px 16px 64px;
      display: grid;
      gap: 22px;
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
      max-width: 74ch;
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
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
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
      flex-wrap: wrap;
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
    .tag-live {
      font-size: 11px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      padding: 3px 9px;
      border-radius: 999px;
      background: #fee2e2;
      color: #991b1b;
      border: 1px solid #fecaca;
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
    details.checksums { margin-top: 14px; font-size: 12.5px; color: var(--muted); }
    details.checksums summary { cursor: pointer; font-weight: 600; color: var(--ink); }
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

    /* Interactive Screen Review & Pinned Comments Studio (Claude Artifacts style) */
    .review-header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 14px;
    }
    .review-sub {
      margin: 4px 0 0;
      font-size: 13.5px;
      color: var(--muted);
    }
    .review-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .pill-btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-height: 36px;
      padding: 6px 12px;
      border-radius: 999px;
      border: 1px solid var(--line);
      background: var(--paper);
      color: var(--ink);
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .pill-btn:hover { background: #ebe4d7; }
    .screen-tabs {
      display: flex;
      flex-wrap: wrap;
      gap: 7px;
      margin-bottom: 16px;
    }
    .screen-tab {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-height: 38px;
      padding: 6px 12px;
      border-radius: 10px;
      border: 1px solid var(--line);
      background: var(--paper);
      color: var(--ink);
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
      transition: all 120ms ease;
    }
    .screen-tab:hover { background: #ede6da; }
    .screen-tab.is-active {
      background: #111827;
      border-color: #111827;
      color: #ffffff;
    }
    .tab-count {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 19px;
      height: 19px;
      padding: 0 5px;
      border-radius: 999px;
      background: var(--accent);
      color: #ffffff;
      font-size: 10.5px;
      font-weight: 800;
    }
    .screen-tab.is-active .tab-count {
      background: #ef4444;
    }
    .review-grid {
      display: grid;
      grid-template-columns: minmax(0, 1.85fr) minmax(300px, 1fr);
      gap: 18px;
      align-items: start;
    }
    .stage-panel {
      display: grid;
      gap: 10px;
    }
    .stage-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 12.5px;
      color: var(--muted);
    }
    .stage-hint {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      font-weight: 600;
      color: var(--ink);
    }
    .stage-hint-dot {
      width: 9px;
      height: 9px;
      border-radius: 999px;
      background: #dc2626;
      box-shadow: 0 0 0 4px rgba(220, 38, 38, 0.22);
    }
    .stage-frame {
      position: relative;
      border: 1px solid var(--line);
      border-radius: 14px;
      overflow: hidden;
      background: #e5e0d6;
      cursor: crosshair;
      user-select: none;
    }
    .stage-frame img {
      display: block;
      width: 100%;
      height: auto;
      pointer-events: none;
    }
    .pin {
      position: absolute;
      transform: translate(-50%, -50%);
      width: 28px;
      height: 28px;
      border-radius: 999px;
      border: 2.5px solid #ffffff;
      background: #dc2626;
      color: #ffffff;
      font-size: 12px;
      font-weight: 800;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 4px 12px rgba(15, 23, 42, 0.45);
      cursor: pointer;
      z-index: 5;
      transition: transform 140ms ease, box-shadow 140ms ease;
    }
    .pin:hover, .pin.is-highlighted {
      transform: translate(-50%, -50%) scale(1.22);
      box-shadow: 0 0 0 6px rgba(220, 38, 38, 0.34), 0 6px 16px rgba(15, 23, 42, 0.5);
      z-index: 9;
    }
    .pin.is-resolved {
      background: #059669;
      opacity: 0.78;
    }
    .pin.is-draft {
      background: #2563eb;
      box-shadow: 0 0 0 7px rgba(37, 99, 235, 0.32);
      z-index: 10;
    }
    .stage-caption {
      margin: 0;
      font-size: 13px;
      color: var(--muted);
      background: var(--paper);
      border: 1px solid var(--line);
      border-radius: 10px;
      padding: 10px 12px;
    }
    .thread-panel {
      display: flex;
      flex-direction: column;
      gap: 12px;
      background: var(--paper);
      border: 1px solid var(--line);
      border-radius: 14px;
      padding: 14px;
    }
    .composer {
      display: grid;
      gap: 8px;
      background: var(--card);
      border: 1px solid var(--line);
      border-radius: 12px;
      padding: 12px;
    }
    .composer-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
    }
    .composer input, .composer select, .composer textarea {
      width: 100%;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 8px 10px;
      font-family: inherit;
      font-size: 13px;
      color: var(--ink);
      background: #ffffff;
    }
    .composer textarea {
      min-height: 76px;
      resize: vertical;
    }
    .pin-status {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 11.5px;
      font-weight: 600;
      color: var(--muted);
      background: #f1f5f9;
      border-radius: 8px;
      padding: 6px 9px;
    }
    .pin-status.has-pin {
      background: #eff6ff;
      color: #1d4ed8;
    }
    .pin-clear {
      border: 0;
      background: transparent;
      color: inherit;
      text-decoration: underline;
      font-size: 11.5px;
      font-weight: 700;
      cursor: pointer;
    }
    .post-btn {
      min-height: 40px;
      border: 0;
      border-radius: 10px;
      background: #111827;
      color: #ffffff;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
    }
    .post-btn:hover { background: #1f2937; }
    .post-btn:disabled { opacity: 0.55; cursor: not-allowed; }
    .composer-msg {
      margin: 0;
      font-size: 12px;
      font-weight: 600;
      min-height: 16px;
    }
    .thread-filters {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
      font-size: 12px;
      font-weight: 600;
      color: var(--muted);
    }
    .filter-pills {
      display: inline-flex;
      gap: 4px;
    }
    .filter-pill {
      border: 1px solid var(--line);
      background: #ffffff;
      color: var(--ink);
      border-radius: 999px;
      padding: 4px 10px;
      font-size: 11.5px;
      font-weight: 700;
      cursor: pointer;
    }
    .filter-pill.is-active {
      background: #111827;
      border-color: #111827;
      color: #ffffff;
    }
    .comment-list {
      display: grid;
      gap: 9px;
      max-height: 460px;
      overflow-y: auto;
      padding-right: 2px;
    }
    .comment-card {
      background: var(--card);
      border: 1px solid var(--line);
      border-radius: 11px;
      padding: 10px 12px;
      display: grid;
      gap: 6px;
      transition: border-color 120ms ease, box-shadow 120ms ease;
    }
    .comment-card.is-highlighted {
      border-color: #dc2626;
      box-shadow: 0 0 0 2px rgba(220, 38, 38, 0.22);
    }
    .comment-card.is-resolved {
      opacity: 0.68;
      background: #f8fafc;
    }
    .comment-meta {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 6px;
      font-size: 11.5px;
    }
    .comment-pin-tag {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 22px;
      height: 22px;
      padding: 0 6px;
      border-radius: 999px;
      background: #dc2626;
      color: #ffffff;
      font-size: 11px;
      font-weight: 800;
    }
    .comment-pin-tag.is-resolved { background: #059669; }
    .comment-pin-tag.is-general { background: #64748b; }
    .comment-author { font-weight: 700; color: var(--ink); }
    .comment-badge {
      padding: 1px 7px;
      border-radius: 999px;
      font-size: 10.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      background: #f1f5f9;
      color: #334155;
    }
    .comment-badge.bug { background: #fee2e2; color: #991b1b; }
    .comment-badge.idea { background: #fef3c7; color: #92400e; }
    .comment-badge.great { background: #dcfce7; color: #166534; }
    .comment-badge.question { background: #e0f2fe; color: #075985; }
    .comment-body {
      margin: 0;
      font-size: 13px;
      color: #1f2937;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .comment-foot {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 11px;
      color: var(--muted);
    }
    .resolve-btn {
      border: 1px solid var(--line);
      background: var(--paper);
      color: var(--ink);
      border-radius: 999px;
      padding: 3px 9px;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
    }
    .resolve-btn:hover { background: #e7dfd2; }
    .empty-thread {
      text-align: center;
      padding: 20px 12px;
      font-size: 12.5px;
      color: var(--muted);
      border: 1px dashed var(--line);
      border-radius: 10px;
      background: #ffffff;
    }

    /* Fullscreen zoom lightbox */
    .lightbox {
      position: fixed;
      inset: 0;
      z-index: 9999;
      background: rgba(15, 23, 42, 0.88);
      display: none;
      align-items: center;
      justify-content: center;
      padding: 20px;
    }
    .lightbox.is-open { display: flex; }
    .lightbox-inner {
      max-width: min(1360px, 96vw);
      max-height: 92vh;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .lightbox-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      color: #ffffff;
      font-size: 14px;
      font-weight: 700;
    }
    .lightbox-close {
      border: 1px solid rgba(255,255,255,0.3);
      background: #dc2626;
      color: #ffffff;
      border-radius: 999px;
      padding: 6px 14px;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }
    .lightbox-img {
      max-width: 100%;
      max-height: 82vh;
      border-radius: 12px;
      object-fit: contain;
      background: #ffffff;
    }
    footer {
      text-align: center;
      font-size: 12.5px;
      color: var(--muted);
      padding-top: 8px;
    }
    @media (max-width: 900px) {
      .review-grid { grid-template-columns: 1fr; }
    }
    @media (max-width: 600px) {
      .hero { padding: 20px; }
      .card { padding: 18px; }
      .btn-primary, .btn-secondary { width: 100%; }
      .composer-row { grid-template-columns: 1fr; }
    }
  </style>
</head>
<body>
  <div class="bookmark-bar" role="region" aria-label="Bookmark reminder">
    <div class="bookmark-inner">
      <div class="bookmark-left">
        <span class="ea-pill">${BUILD.channel}</span>
        <span>
          <strong>Bookmark this page</strong> (<span class="kbd">Ctrl + D</span>) — every new Windows build &amp; live review board lives right here.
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
          1-Click AI Login (Claude · ChatGPT · Gemini) &amp; MiniMax Pre-Connected
        </span>
      </div>

      <h1>Download X-Ray for Windows</h1>
      <p class="subtitle">
        Early Access Windows desktop build for Eric. Opens straight into the workspace as <strong>Builder</strong> with no sign-in required, local CAD/BIM/PDF processing, <strong>1-click browser login for Claude, ChatGPT &amp; Google Gemini</strong> (zero API keys), zero-terminal 1-click MCP app connections, and <strong>MiniMax Live Assistant</strong> ready out of the box.
      </p>

      <div class="cta-row">
        <a class="btn-primary" href="/download/${BUILD.exe.key}" download="${BUILD.exe.key}">
          <span>Download for Windows PC — Recommended (.exe · ${BUILD.exe.sizeLabel})</span>
        </a>
        <a class="btn-secondary" href="/download/${BUILD.msi.key}" download="${BUILD.msi.key}">
          <span>Windows IT / Managed PC Installer (.msi · ${BUILD.msi.sizeLabel})</span>
        </a>
        <a class="btn-secondary" href="#screen-review">
          <span>Preview Screens &amp; Leave Comments &darr;</span>
        </a>
      </div>

      <p class="subtitle" style="margin-top:12px;margin-bottom:0;font-size:13px;">
        <strong>Which one do I pick?</strong> Both buttons install the exact same <strong>Windows 10/11 desktop &amp; laptop</strong> app (neither is for iPad or Android tablets). Click the red <strong>.exe</strong> button on almost all Windows PCs — only use <strong>.msi</strong> if your company IT policy blocks <code>.exe</code> installers.
      </p>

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
          <div class="meta-value">Claude · ChatGPT · Gemini · MiniMax</div>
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

    <!-- Interactive Screen Preview & Click-to-Pin Comment Studio -->
    <section class="card" id="screen-review" aria-label="Interactive screen review and pinned comments">
      <div class="review-header">
        <div>
          <h2>Screen-by-Screen Preview &amp; Comments <span class="tag-live">Click anywhere to pin</span></h2>
          <p class="review-sub">Inspect every workspace screen below. Click directly on any part of a screenshot to drop a numbered pin and leave feedback for Daniel — saved live and shared across devices.</p>
        </div>
        <div class="review-actions">
          <button type="button" class="pill-btn" id="zoom-screen-btn">Full-size preview</button>
          <button type="button" class="pill-btn" id="copy-comments-btn">Copy all comments</button>
        </div>
      </div>

      <div class="screen-tabs" id="screen-tabs" role="tablist" aria-label="X-Ray workspace screens"></div>

      <div class="review-grid">
        <div class="stage-panel">
          <div class="stage-bar">
            <span class="stage-hint"><span class="stage-hint-dot" aria-hidden="true"></span>Click anywhere on the screenshot to place a comment pin</span>
            <span id="stage-screen-counter" class="mono">Screen 1 / 8</span>
          </div>
          <div class="stage-frame" id="stage-frame" title="Click anywhere on this screen to drop a comment pin">
            <img id="stage-img" alt="X-Ray workspace screenshot" src="/screens/${SCREENS[0].file}" />
            <div id="stage-pins"></div>
          </div>
          <p class="stage-caption" id="stage-caption"></p>
        </div>

        <aside class="thread-panel" aria-label="Comments thread">
          <form class="composer" id="comment-form">
            <div class="composer-row">
              <input type="text" id="comment-author" maxlength="40" placeholder="Your name (e.g. Eric)" required />
              <select id="comment-tag" aria-label="Comment type">
                <option value="feedback">Feedback</option>
                <option value="bug">Bug / Issue</option>
                <option value="idea">Feature idea</option>
                <option value="question">Question</option>
                <option value="great">Looks great</option>
              </select>
            </div>
            <div class="pin-status" id="pin-status">
              <span id="pin-status-text">General screen note (or click screenshot to pin)</span>
              <button type="button" class="pin-clear" id="pin-clear-btn" hidden>Clear pin</button>
            </div>
            <textarea id="comment-text" maxlength="1200" placeholder="Write your comment about this screen or pinned spot..." required></textarea>
            <button type="submit" class="post-btn" id="post-comment-btn">Post comment</button>
            <p class="composer-msg" id="composer-msg" role="status"></p>
          </form>

          <div class="thread-filters">
            <div class="filter-pills">
              <button type="button" class="filter-pill is-active" id="filter-this-btn">This screen</button>
              <button type="button" class="filter-pill" id="filter-all-btn">All screens</button>
            </div>
            <label style="display:inline-flex;align-items:center;gap:5px;cursor:pointer;">
              <input type="checkbox" id="show-resolved-chk" checked />
              <span>Show resolved</span>
            </label>
          </div>

          <div class="comment-list" id="comment-list">
            <div class="empty-thread">Loading live comments...</div>
          </div>
        </aside>
      </div>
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
          <li><strong>Zero-Terminal 1-Click AI Login &amp; MCP App Hub:</strong> Click <strong>MCP</strong> in the top bar for 1-click browser sign-in with <strong>Claude</strong>, <strong>ChatGPT</strong>, or <strong>Google Gemini</strong> (no API keys, automatic setup if missing), plus 1-click <strong>Connect all detected</strong> wiring for Claude Code, Claude Desktop, Gemini CLI, Codex, Cursor, and VS Code over X-Ray's live 62-tool Streamable HTTP MCP bridge.</li>
          <li><strong>Fast Native Claude &amp; Gemini Desktop Bridges (~4 s Turns + Vision):</strong> Direct native <code>claude.exe</code> execution with real base64 multimodal viewport vision, Gemini Google-login trusted-workspace fix, and normalized tool-call parsing — eliminating slow stalls and Windows argument corruption.</li>
          <li><strong>Direct Chat-PDF Plan Trace, Guided Tour Fix &amp; Silent Auto-Compaction:</strong> Drop a PDF straight into Live Assistant chat and ask it to rebuild without re-uploading in Drawings; conversations now compact automatically with a calm <em>Optimising conversation…</em> pill (no manual chat reset wall), paired with per-model animated running-legs mascots, smooth Guided Tour Step 2 trade-pick progression, and reliable 3D viewer handoff.</li>
          <li><strong>High-Rise Engineering, Fire Stairs &amp; Live AIQS Cost Plan:</strong> Native elevator banks and fire-isolated escape stairs (<code>&ge;2.1 m</code> doorway headroom, inset treads), curtain-wall facades, persistent 3D MEP vertical risers, live 3D/2D DCR heat-map, 2D Dijkstra NCC egress path overlay, live AIQS shell &amp; core cost ticker, 1-click Auto-Size, clean <code>Builder</code> default trade, and <code>PCFShadowMap</code> Three.js cleanup.</li>
          <li><strong>Revit LT 2026 IFC4, Drawing-Set Checks &amp; 500 MB Uploads:</strong> Exact IFC4 <code>NetArea</code> / <code>NetVolume</code> &amp; terrain/entourage toggles, cross-sheet area checks, 300,000+ point clouds, 500 MB / <code>.ifczip</code> auto-unwrap, unified AUD Quote PDFs, and AutoCAD-clean DXF/IFC/BCF exports.</li>
        </ul>
      </section>

      <section class="card">
        <h2>What's being added next <span class="tag-next">Up next</span></h2>
        <ul class="clean">
          <li><strong>Interactive Portal Feedback Loop:</strong> Every pinned comment you drop on the 8 screen previews above flows directly into the next weekly build queue.</li>
          <li><strong>Full Standards Edition &amp; State Citations:</strong> Completing state-by-state NCC 2022 / NCC 2025 &amp; AS/NZS edition badges across every Engineering 3D demonstration card.</li>
          <li><strong>Code-Signed Installer &amp; In-App Auto-Updates:</strong> Removing the Windows SmartScreen warning and adding automatic update prompts so new builds install in one click.</li>
          <li><strong>macOS Apple Silicon Build &amp; Optional Project Sync:</strong> Native <code>.dmg</code> desktop release plus optional cross-device project sharing for engineer &amp; builder handoffs.</li>
        </ul>
      </section>
    </div>

    <footer>
      X-Ray by Looplet · Eric's Early Access Portal · Hosted on Cloudflare R2 (Oceania) · Bookmark <span class="mono">https://xray.looplet.com.au/</span> for future releases.
    </footer>
  </main>

  <div class="lightbox" id="lightbox" role="dialog" aria-modal="true" aria-label="Full-size screen preview">
    <div class="lightbox-inner">
      <div class="lightbox-top">
        <span id="lightbox-title">Screen preview</span>
        <button type="button" class="lightbox-close" id="lightbox-close">Close (ESC)</button>
      </div>
      <img class="lightbox-img" id="lightbox-img" alt="Full-size X-Ray screenshot" />
    </div>
  </div>

  <script>
    (function () {
      var SCREENS = ${screensJson};
      var activeScreenId = SCREENS[0].id;
      var comments = [];
      var draftPin = null;
      var filterScope = "screen";
      var showResolved = true;
      var highlightedId = null;

      var copyLinkBtn = document.getElementById("copy-link-btn");
      var tabsEl = document.getElementById("screen-tabs");
      var stageFrame = document.getElementById("stage-frame");
      var stageImg = document.getElementById("stage-img");
      var stagePins = document.getElementById("stage-pins");
      var stageCaption = document.getElementById("stage-caption");
      var stageCounter = document.getElementById("stage-screen-counter");
      var formEl = document.getElementById("comment-form");
      var authorEl = document.getElementById("comment-author");
      var tagEl = document.getElementById("comment-tag");
      var textEl = document.getElementById("comment-text");
      var postBtn = document.getElementById("post-comment-btn");
      var msgEl = document.getElementById("composer-msg");
      var pinStatusEl = document.getElementById("pin-status");
      var pinStatusText = document.getElementById("pin-status-text");
      var pinClearBtn = document.getElementById("pin-clear-btn");
      var listEl = document.getElementById("comment-list");
      var filterThisBtn = document.getElementById("filter-this-btn");
      var filterAllBtn = document.getElementById("filter-all-btn");
      var showResolvedChk = document.getElementById("show-resolved-chk");
      var copyCommentsBtn = document.getElementById("copy-comments-btn");
      var zoomBtn = document.getElementById("zoom-screen-btn");
      var lightbox = document.getElementById("lightbox");
      var lightboxImg = document.getElementById("lightbox-img");
      var lightboxTitle = document.getElementById("lightbox-title");
      var lightboxClose = document.getElementById("lightbox-close");

      try {
        var savedName = localStorage.getItem("xray-ea-reviewer-name");
        authorEl.value = savedName || "Eric";
      } catch (e) {
        authorEl.value = "Eric";
      }

      if (copyLinkBtn) {
        copyLinkBtn.addEventListener("click", function () {
          var u = window.location.href.split("#")[0];
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(u).then(function () {
              copyLinkBtn.textContent = "Link copied!";
              setTimeout(function () { copyLinkBtn.textContent = "Copy page link"; }, 2200);
            }).catch(function () { window.prompt("Copy this Early Access URL:", u); });
          } else {
            window.prompt("Copy this Early Access URL:", u);
          }
        });
      }

      function getScreen(id) {
        for (var i = 0; i < SCREENS.length; i++) if (SCREENS[i].id === id) return SCREENS[i];
        return SCREENS[0];
      }

      function tagLabel(tag) {
        if (tag === "bug") return "Bug";
        if (tag === "idea") return "Idea";
        if (tag === "question") return "Question";
        if (tag === "great") return "Looks great";
        return "Feedback";
      }

      function formatTime(iso) {
        try {
          var d = new Date(iso);
          return d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
        } catch (e) {
          return iso;
        }
      }

      function setDraftPin(pin) {
        draftPin = pin;
        if (pin) {
          pinStatusEl.classList.add("has-pin");
          pinStatusText.textContent = "Pinned at (" + pin.xPct.toFixed(0) + "%, " + pin.yPct.toFixed(0) + "%) on " + getScreen(activeScreenId).label;
          pinClearBtn.hidden = false;
        } else {
          pinStatusEl.classList.remove("has-pin");
          pinStatusText.textContent = "General screen note (or click screenshot to pin)";
          pinClearBtn.hidden = true;
        }
        renderPins();
      }

      function renderTabs() {
        tabsEl.textContent = "";
        SCREENS.forEach(function (scr) {
          var btn = document.createElement("button");
          btn.type = "button";
          btn.className = "screen-tab" + (scr.id === activeScreenId ? " is-active" : "");
          btn.setAttribute("role", "tab");
          btn.setAttribute("aria-selected", scr.id === activeScreenId ? "true" : "false");
          btn.textContent = scr.num + ". " + scr.label;
          var openCount = comments.filter(function (c) { return c.screenId === scr.id && !c.resolved; }).length;
          if (openCount > 0) {
            var badge = document.createElement("span");
            badge.className = "tab-count";
            badge.textContent = String(openCount);
            btn.appendChild(badge);
          }
          btn.addEventListener("click", function () {
            activeScreenId = scr.id;
            setDraftPin(null);
            renderAll();
          });
          tabsEl.appendChild(btn);
        });
      }

      function renderStage() {
        var scr = getScreen(activeScreenId);
        stageImg.src = "/screens/" + scr.file;
        stageImg.alt = "X-Ray " + scr.label + " screen";
        stageCaption.textContent = scr.num + ". " + scr.label + " — " + scr.caption;
        stageCounter.textContent = "Screen " + scr.num + " / " + SCREENS.length;
        renderPins();
      }

      function renderPins() {
        stagePins.textContent = "";
        var screenComments = comments.filter(function (c) {
          return c.screenId === activeScreenId && (showResolved || !c.resolved) && typeof c.xPct === "number" && typeof c.yPct === "number";
        });
        screenComments.forEach(function (c, idx) {
          var pin = document.createElement("button");
          pin.type = "button";
          pin.className = "pin" + (c.resolved ? " is-resolved" : "") + (highlightedId === c.id ? " is-highlighted" : "");
          pin.style.left = c.xPct + "%";
          pin.style.top = c.yPct + "%";
          pin.textContent = String(idx + 1);
          pin.title = c.author + ": " + c.text;
          pin.addEventListener("click", function (ev) {
            ev.stopPropagation();
            highlightedId = c.id;
            renderPins();
            renderComments();
            var card = listEl.querySelector('[data-comment-id="' + c.id + '"]');
            if (card && card.scrollIntoView) card.scrollIntoView({ behavior: "smooth", block: "nearest" });
          });
          stagePins.appendChild(pin);
        });
        if (draftPin) {
          var d = document.createElement("div");
          d.className = "pin is-draft";
          d.style.left = draftPin.xPct + "%";
          d.style.top = draftPin.yPct + "%";
          d.textContent = "+";
          d.title = "New comment pin";
          stagePins.appendChild(d);
        }
      }

      function renderComments() {
        listEl.textContent = "";
        var visible = comments.filter(function (c) {
          if (filterScope === "screen" && c.screenId !== activeScreenId) return false;
          if (!showResolved && c.resolved) return false;
          return true;
        });
        if (visible.length === 0) {
          var empty = document.createElement("div");
          empty.className = "empty-thread";
          empty.textContent = filterScope === "screen"
            ? "No comments on this screen yet. Click anywhere on the screenshot to drop pin #1!"
            : "No comments posted yet. Pick any screen and click to pin your first note.";
          listEl.appendChild(empty);
          return;
        }
        // Build per-screen pin numbers so cards match the numbers on the screenshot.
        var pinNumbers = {};
        SCREENS.forEach(function (scr) {
          var n = 0;
          comments.forEach(function (c) {
            if (c.screenId === scr.id && (showResolved || !c.resolved) && typeof c.xPct === "number" && typeof c.yPct === "number") {
              n += 1;
              pinNumbers[c.id] = n;
            }
          });
        });

        visible.slice().reverse().forEach(function (c) {
          var card = document.createElement("article");
          card.className = "comment-card" + (c.resolved ? " is-resolved" : "") + (highlightedId === c.id ? " is-highlighted" : "");
          card.setAttribute("data-comment-id", c.id);

          var meta = document.createElement("div");
          meta.className = "comment-meta";

          var pinTag = document.createElement("span");
          var num = pinNumbers[c.id];
          pinTag.className = "comment-pin-tag" + (c.resolved ? " is-resolved" : num ? "" : " is-general");
          pinTag.textContent = num ? "#" + num : "Note";
          meta.appendChild(pinTag);

          var authorSpan = document.createElement("span");
          authorSpan.className = "comment-author";
          authorSpan.textContent = c.author;
          meta.appendChild(authorSpan);

          var badge = document.createElement("span");
          badge.className = "comment-badge " + c.tag;
          badge.textContent = tagLabel(c.tag);
          meta.appendChild(badge);

          if (filterScope === "all") {
            var scrTag = document.createElement("span");
            scrTag.className = "comment-badge";
            scrTag.textContent = getScreen(c.screenId).label;
            meta.appendChild(scrTag);
          }

          var body = document.createElement("p");
          body.className = "comment-body";
          body.textContent = c.text;

          var foot = document.createElement("div");
          foot.className = "comment-foot";

          var timeSpan = document.createElement("span");
          timeSpan.textContent = formatTime(c.createdAt) + (c.resolved ? " · Resolved" : "");
          foot.appendChild(timeSpan);

          var resBtn = document.createElement("button");
          resBtn.type = "button";
          resBtn.className = "resolve-btn";
          resBtn.textContent = c.resolved ? "Reopen" : "Mark resolved";
          resBtn.addEventListener("click", function (ev) {
            ev.stopPropagation();
            toggleResolve(c.id, !c.resolved);
          });
          foot.appendChild(resBtn);

          card.appendChild(meta);
          card.appendChild(body);
          card.appendChild(foot);

          card.addEventListener("click", function () {
            if (c.screenId !== activeScreenId) {
              activeScreenId = c.screenId;
              setDraftPin(null);
            }
            highlightedId = c.id;
            renderAll();
          });

          listEl.appendChild(card);
        });
      }

      function renderAll() {
        renderTabs();
        renderStage();
        renderComments();
      }

      async function loadComments() {
        try {
          var res = await fetch("/api/comments", { cache: "no-store" });
          if (!res.ok) throw new Error("HTTP " + res.status);
          var data = await res.json();
          comments = Array.isArray(data.comments) ? data.comments : [];
          renderAll();
        } catch (err) {
          listEl.textContent = "";
          var div = document.createElement("div");
          div.className = "empty-thread";
          div.textContent = "Could not load comments right now. Refresh to retry.";
          listEl.appendChild(div);
        }
      }

      async function toggleResolve(id, resolved) {
        try {
          var res = await fetch("/api/comments/resolve", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: id, resolved: resolved }),
          });
          if (!res.ok) return;
          var data = await res.json();
          if (Array.isArray(data.comments)) {
            comments = data.comments;
            renderAll();
          }
        } catch (e) {}
      }

      stageFrame.addEventListener("click", function (ev) {
        var rect = stageFrame.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        var xPct = Math.max(1, Math.min(99, ((ev.clientX - rect.left) / rect.width) * 100));
        var yPct = Math.max(1, Math.min(99, ((ev.clientY - rect.top) / rect.height) * 100));
        setDraftPin({ xPct: Math.round(xPct * 10) / 10, yPct: Math.round(yPct * 10) / 10 });
        textEl.focus();
      });

      pinClearBtn.addEventListener("click", function () { setDraftPin(null); });

      filterThisBtn.addEventListener("click", function () {
        filterScope = "screen";
        filterThisBtn.classList.add("is-active");
        filterAllBtn.classList.remove("is-active");
        renderComments();
      });
      filterAllBtn.addEventListener("click", function () {
        filterScope = "all";
        filterAllBtn.classList.add("is-active");
        filterThisBtn.classList.remove("is-active");
        renderComments();
      });
      showResolvedChk.addEventListener("change", function () {
        showResolved = !!showResolvedChk.checked;
        renderPins();
        renderComments();
      });

      formEl.addEventListener("submit", async function (ev) {
        ev.preventDefault();
        var author = (authorEl.value || "").trim() || "Eric";
        var text = (textEl.value || "").trim();
        if (!text) return;
        try { localStorage.setItem("xray-ea-reviewer-name", author); } catch (e) {}
        postBtn.disabled = true;
        msgEl.textContent = "Saving comment...";
        msgEl.style.color = "#4b5563";
        try {
          var res = await fetch("/api/comments", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              screenId: activeScreenId,
              author: author,
              tag: tagEl.value,
              text: text,
              xPct: draftPin ? draftPin.xPct : null,
              yPct: draftPin ? draftPin.yPct : null,
            }),
          });
          var data = await res.json();
          if (!res.ok) throw new Error(data.error || "Could not save comment.");
          comments = Array.isArray(data.comments) ? data.comments : comments;
          highlightedId = data.comment ? data.comment.id : null;
          textEl.value = "";
          setDraftPin(null);
          renderAll();
          msgEl.textContent = "Comment posted and saved live.";
          msgEl.style.color = "#065f46";
          setTimeout(function () { msgEl.textContent = ""; }, 2600);
        } catch (err) {
          msgEl.textContent = err && err.message ? err.message : "Failed to save comment.";
          msgEl.style.color = "#b91c1c";
        } finally {
          postBtn.disabled = false;
        }
      });

      copyCommentsBtn.addEventListener("click", function () {
        if (comments.length === 0) {
          copyCommentsBtn.textContent = "No comments yet";
          setTimeout(function () { copyCommentsBtn.textContent = "Copy all comments"; }, 1800);
          return;
        }
        var lines = ["X-Ray Early Access Feedback (Build " + "${BUILD.commit}" + ")", ""];
        SCREENS.forEach(function (scr) {
          var items = comments.filter(function (c) { return c.screenId === scr.id; });
          if (items.length === 0) return;
          lines.push("## " + scr.num + ". " + scr.label);
          items.forEach(function (c, i) {
            var pos = typeof c.xPct === "number" ? " @(" + c.xPct + "%," + c.yPct + "%)" : "";
            var st = c.resolved ? " [RESOLVED]" : "";
            lines.push("- #" + (i + 1) + " [" + tagLabel(c.tag).toUpperCase() + "]" + st + " " + c.author + pos + ": " + c.text);
          });
          lines.push("");
        });
        var summary = lines.join("\\n");
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(summary).then(function () {
            copyCommentsBtn.textContent = "Copied " + comments.length + " comment(s)!";
            setTimeout(function () { copyCommentsBtn.textContent = "Copy all comments"; }, 2200);
          });
        } else {
          window.prompt("Copy feedback summary:", summary);
        }
      });

      zoomBtn.addEventListener("click", function () {
        var scr = getScreen(activeScreenId);
        lightboxTitle.textContent = scr.num + ". " + scr.label + " — " + scr.caption;
        lightboxImg.src = "/screens/" + scr.file;
        lightbox.classList.add("is-open");
      });
      lightboxClose.addEventListener("click", function () { lightbox.classList.remove("is-open"); });
      lightbox.addEventListener("click", function (ev) { if (ev.target === lightbox) lightbox.classList.remove("is-open"); });
      window.addEventListener("keydown", function (ev) { if (ev.key === "Escape") lightbox.classList.remove("is-open"); });

      renderAll();
      loadComments();
    })();
  </script>
</body>
</html>`;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    // 1. Live comments API backed by R2 (feedback/comments.json)
    if (path === "/api/comments") {
      if (request.method === "GET") {
        const comments = await readComments(env);
        return Response.json(
          { comments, buildCommit: BUILD.commit },
          { headers: { "Cache-Control": "no-store" } },
        );
      }
      if (request.method === "POST") {
        let body: Record<string, unknown>;
        try {
          body = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: "Invalid JSON body." }, { status: 400 });
        }
        const screenId = typeof body.screenId === "string" ? body.screenId.trim() : "";
        const author = typeof body.author === "string" ? body.author.trim().slice(0, 40) : "";
        const tag = typeof body.tag === "string" ? body.tag.trim().toLowerCase() : "feedback";
        const text = typeof body.text === "string" ? body.text.trim().slice(0, 1200) : "";
        if (!VALID_SCREEN_IDS.has(screenId)) {
          return Response.json({ error: "Unknown screen selected." }, { status: 400 });
        }
        if (!author) {
          return Response.json({ error: "Please enter your name." }, { status: 400 });
        }
        if (!text) {
          return Response.json({ error: "Please write a comment before posting." }, { status: 400 });
        }
        const safeTag = (VALID_TAGS.has(tag) ? tag : "feedback") as FeedbackComment["tag"];
        const xPct = typeof body.xPct === "number" && Number.isFinite(body.xPct) && body.xPct >= 0 && body.xPct <= 100
          ? Math.round(body.xPct * 10) / 10
          : null;
        const yPct = typeof body.yPct === "number" && Number.isFinite(body.yPct) && body.yPct >= 0 && body.yPct <= 100
          ? Math.round(body.yPct * 10) / 10
          : null;

        const comment: FeedbackComment = {
          id: crypto.randomUUID(),
          screenId,
          author,
          tag: safeTag,
          text,
          xPct,
          yPct,
          buildCommit: BUILD.commit,
          createdAt: new Date().toISOString(),
          resolved: false,
        };
        const comments = await readComments(env);
        comments.push(comment);
        await writeComments(env, comments);
        return Response.json(
          { comment, comments },
          { status: 201, headers: { "Cache-Control": "no-store" } },
        );
      }
      return new Response("Method Not Allowed", { status: 405, headers: { Allow: "GET, POST" } });
    }

    if (path === "/api/comments/resolve" && request.method === "POST") {
      let body: Record<string, unknown>;
      try {
        body = (await request.json()) as Record<string, unknown>;
      } catch {
        return Response.json({ error: "Invalid JSON body." }, { status: 400 });
      }
      const id = typeof body.id === "string" ? body.id : "";
      const resolved = Boolean(body.resolved);
      const comments = await readComments(env);
      const target = comments.find((c) => c.id === id);
      if (!target) return Response.json({ error: "Comment not found." }, { status: 404 });
      target.resolved = resolved;
      await writeComments(env, comments);
      return Response.json({ comment: target, comments }, { headers: { "Cache-Control": "no-store" } });
    }

    if (path.startsWith("/api/comments/") && request.method === "DELETE") {
      const id = path.slice("/api/comments/".length).trim();
      const comments = await readComments(env);
      const next = comments.filter((c) => c.id !== id);
      if (next.length === comments.length) return Response.json({ error: "Comment not found." }, { status: 404 });
      await writeComments(env, next);
      return Response.json({ deleted: id, comments: next }, { headers: { "Cache-Control": "no-store" } });
    }

    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method Not Allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
    }

    // 2. Main portal page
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

    if (path === "/favicon.ico") {
      return new Response(null, { status: 204, headers: { "Cache-Control": "public, max-age=86400" } });
    }

    if (path === "/health") {
      return Response.json({
        ok: true,
        version: BUILD.version,
        commit: BUILD.commit,
        channel: BUILD.channel,
        screens: SCREENS.length,
      });
    }

    // 3. Screenshot PNGs served from R2 screens/
    if (path.startsWith("/screens/")) {
      const fileName = path.slice("/screens/".length);
      if (!ALLOWED_SCREENS.has(fileName)) return new Response("Not Found", { status: 404 });
      const obj = await env.DOWNLOADS.get(`screens/${fileName}`);
      if (!obj) return new Response("Screenshot not found", { status: 404 });
      const headers = new Headers();
      headers.set("Content-Type", "image/png");
      headers.set("Content-Length", String(obj.size));
      headers.set("ETag", obj.httpEtag);
      headers.set("Cache-Control", "public, max-age=3600");
      return new Response(request.method === "HEAD" ? null : obj.body, { status: 200, headers });
    }

    // 4. Windows installers streamed from R2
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
