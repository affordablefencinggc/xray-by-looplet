import { safeErrorText } from "../lib/credentialShapes.ts";
import { detectHost } from "./engine.ts";
import { plainFailureText, SOURCE_LINES_UNAVAILABLE_TEXT } from "./plainFailureText.ts";
import { z } from "zod";
import type { PlanBinary } from "./documentContract.ts";

export const MAX_LIVE_TRACE_SOURCE_BYTES = 30 * 1024 * 1024;

/** A PDF size in the megabytes a file manager shows. */
const megabytes = (bytes: number) => `${Math.round(bytes / (1024 * 1024))} MB`;

/** What the person is told when a PDF is over the size automatic 3D tracing reads: its size, the limit, and what to do about it. */
export function pdfTooBigForTracingText(sizeBytes: number): string {
  return `This PDF is ${megabytes(sizeBytes)}, and automatic 3D tracing reads PDFs up to 30 MB. To see it in 3D, print or export just the plan sheets you need as a smaller PDF and open that one. The drawing itself still opens in Drawings and can be measured in Takeoff.`;
}

/** The same limit, said for the 2D source lines (which sit under the tracing words, so this one is short). */
export function pdfTooBigForOutlineText(sizeBytes: number): string {
  return `This PDF is ${megabytes(sizeBytes)}, and the 2D source lines read PDFs up to 30 MB too.`;
}

/** Live reconstruction is currently a local-development PDF workflow. */
export function supportsLiveTraceSource(
  source: Pick<PlanBinary, "kind" | "sizeBytes" | "bytes"> | null | undefined,
  engineAvailable: boolean,
): boolean {
  return !!source && engineAvailable && source.kind === "pdf" &&
    source.bytes.length > 0 && source.bytes.length <= MAX_LIVE_TRACE_SOURCE_BYTES &&
    source.bytes.length === source.sizeBytes;
}

const coordinate = z.number().finite().min(-1e8).max(1e8);
const count = z.number().int().nonnegative().max(600000);
const command = z.union([
  z.tuple([z.literal("M"), coordinate, coordinate]),
  z.tuple([z.literal("L"), coordinate, coordinate]),
  z.tuple([z.literal("C"), coordinate, coordinate, coordinate, coordinate, coordinate, coordinate]),
  z.tuple([z.literal("Z")]),
]);
const pageSchema = z.object({
  page: z.number().int().min(1).max(2000),
  widthPt: coordinate.refine(v => v > 0), heightPt: coordinate.refine(v => v > 0),
  coordinateSystem: z.literal("display-page-top-left-points"),
  status: z.enum(["partial", "unsupported"]), pathCount: count,
  counts: z.object({ objects: count, paths: count, segments: count }),
  omissions: z.record(z.string().max(100), count),
  /** Set only when the sheet held more shapes than one answer can carry: the shortest-reaching shapes were left out; `pathCount` and `counts` describe what is sent. */
  thinned: z.object({ pathsKept: count, pathsDropped: count, largestDroppedPt: coordinate.refine(v => v >= 0) }).strict().optional(),
  paths: z.array(z.object({ id: z.string().min(1).max(300), commands: z.array(command).min(1).max(600000) })).max(200000),
}).superRefine((page, ctx) => {
  if (page.pathCount !== page.paths.length || (page.status === "unsupported") !== (page.paths.length === 0))
    ctx.addIssue({ code: "custom", message: "Path count or extraction status mismatch." });
  const ids = new Set<string>(); let commands = 0;
  for (const path of page.paths) {
    commands += path.commands.length;
    if (ids.has(path.id) || path.commands[0][0] !== "M") ctx.addIssue({ code: "custom", message: "Invalid path identity or start." });
    ids.add(path.id);
  }
  if (commands > 600000) ctx.addIssue({ code: "custom", message: "Path command limit exceeded." });
});
const sceneSchema = z.object({
  schema: z.literal("xray.source-wireframe/v1"), kind: z.literal("pdf-path-outlines"),
  authority: z.literal("presentation-only-not-quantities-or-building-reconstruction"),
  source: z.object({ sha256: z.string().regex(/^[a-f0-9]{64}$/), bytes: z.number().int().positive().max(30 * 1024 * 1024), pageCount: z.number().int().min(1).max(2000) }),
  status: z.enum(["partial", "unsupported"]), pages: z.array(pageSchema).length(1),
});
export type LiveWireframe = z.infer<typeof sceneSchema>;
export type LivePath = LiveWireframe["pages"][number]["paths"][number];

export function pathData(path: LivePath): string {
  return path.commands.map(([kind, ...values]) => `${kind}${values.join(" ")}`).join(" ");
}

/** The current source is the default; prepared and authored models are explicit alternatives. */
export function currentModelKind(source: PlanBinary | null, activeDocumentId: string | null, catalogHashes: readonly string[], designed: boolean, preferred?: "live" | "catalog" | "designed") {
  if (source && source.documentId !== activeDocumentId) return "waiting" as const;
  if (!source) return designed ? ("designed" as const) : ("waiting" as const);
  if (preferred === "designed" && designed) return "designed" as const;
  if (preferred === "catalog" && catalogHashes.includes(source.sha256)) return "catalog" as const;
  return "live" as const;
}

export function parseLiveWireframe(raw: unknown, source: Pick<PlanBinary, "sha256" | "sizeBytes">, page: number): LiveWireframe {
  const parsed = sceneSchema.safeParse(raw);
  if (!parsed.success) {
    const custom = parsed.error.issues.find((issue) => issue.code === "custom" && issue.message);
    if (custom) throw Error(custom.message);
    const firstPath = parsed.error.issues[0]?.path?.join(".");
    if (firstPath === "pages.0.page" || firstPath === "source.pageCount") {
      throw Error("This source page is outside the supported range (1–2000). The drawing still opens in Drawings.");
    }
    throw Error("The local source engine returned an unreadable outline for this sheet. No example model was substituted.");
  }
  const scene = parsed.data;
  if (scene.source.sha256 !== source.sha256 || scene.source.bytes !== source.sizeBytes || scene.pages[0].page !== page || page > scene.source.pageCount || scene.status !== scene.pages[0].status)
    throw Error("Wireframe result does not match the active source and page.");
  return scene;
}

/** Runs the existing local Python engine on current bytes; never loads a cached model. */
export async function generateLiveWireframe(source: PlanBinary, page: number, signal?: AbortSignal, fetcher: typeof fetch = fetch): Promise<LiveWireframe> {
  signal?.throwIfAborted();
  if (source.kind !== "pdf") throw Error("The 2D source lines read PDF drawings only.");
  if (source.bytes.length > MAX_LIVE_TRACE_SOURCE_BYTES) throw Error(pdfTooBigForOutlineText(source.bytes.length));
  if (source.bytes.length === 0) throw Error("The drawing has no bytes to read.");
  if (!Number.isInteger(page) || page < 1 || page > 2000) throw Error("Choose a supported source page (1–2000).");
  const bytes = Uint8Array.from(source.bytes);
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), n => n.toString(16).padStart(2, "0")).join("");
  if (digest !== source.sha256 || bytes.length !== source.sizeBytes) throw Error("Source bytes do not match the current document identity.");
  signal?.throwIfAborted();
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 16384) binary += String.fromCharCode(...bytes.subarray(offset, offset + 16384));
  const payload = { pdfBase64: btoa(binary), sha256: source.sha256, page, output: "wireframe" };
  let raw: unknown;
  if (fetcher === fetch && detectHost() === "tauri") {
    const { invoke } = await import("@tauri-apps/api/core");
    try {
      raw = await invoke<unknown>("xray_source_geometry", { requestJson: JSON.stringify(payload) });
    } catch (error) {
      signal?.throwIfAborted();
      const msg = error instanceof Error ? error.message : typeof error === "string" ? error : "";
      throw Error(plainFailureText(safeErrorText(msg, ""), SOURCE_LINES_UNAVAILABLE_TEXT));
    }
    signal?.throwIfAborted();
  } else {
    const deadline = AbortSignal.timeout(50000);
    const response = await fetcher("/api/source-geometry", {
      method: "POST", headers: { "Content-Type": "application/json" },
      signal: signal ? AbortSignal.any([signal, deadline]) : deadline,
      body: JSON.stringify(payload),
    });
    const text = await response.text();
    signal?.throwIfAborted();
    if (text.length > 12 * 1024 * 1024) throw Error("Wireframe exceeds the bounded result size.");
    try { raw = JSON.parse(text); } catch { throw Error("The local source engine did not return a result. No example model was substituted."); }
    // #255: the engine's or a library's own words never reach the screen.
    const rawErr = raw && typeof raw === "object" && "error" in raw && typeof (raw as { error?: unknown }).error === "string" ? (raw as { error: string }).error : "";
    if (!response.ok) throw Error(plainFailureText(safeErrorText(rawErr, ""), SOURCE_LINES_UNAVAILABLE_TEXT));
  }
  return parseLiveWireframe(raw, source, page);
}
