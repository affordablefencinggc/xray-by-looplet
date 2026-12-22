import { z } from "zod";
import { strToU8, zipSync } from "fflate";
import type { PresentTimePresetId } from "../presentMode.ts";

export const MEETING_PACK_SCHEMA = "xray.meeting-pack/v1" as const;
export const LOOPLT_VIDEO_HANDOFF_SCHEMA = "looplet.video-call-handoff/v1" as const;
export const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024;
export const MAX_PACK_ITEMS = 32;

export const DEFAULT_LOOPLT_VIDEO_ORIGINS = [
  { id: "looplet-prod", label: "Looplet Cloud (app.looplet.com.au)", url: "https://app.looplet.com.au/video" },
  { id: "looplet-local-video", label: "Local Looplet Video UI (localhost:17834)", url: "http://localhost:17834/video" },
  { id: "looplet-local-main", label: "Local Looplet Dev (localhost:5173)", url: "http://localhost:5173/video" },
] as const;

export const meetingModeSchema = z.enum(["start-now", "schedule"]);
export type MeetingMode = z.infer<typeof meetingModeSchema>;

export const meetingDurationSchema = z.union([
  z.literal(15),
  z.literal(30),
  z.literal(45),
  z.literal(60),
]);
export type MeetingDurationMinutes = z.infer<typeof meetingDurationSchema>;

export const meetingItemKindSchema = z.enum([
  "document",
  "render",
  "walkthrough",
  "viewpoint",
  "link",
]);
export type MeetingItemKind = z.infer<typeof meetingItemKindSchema>;

export const meetingItemVisibilitySchema = z.enum(["everyone", "host"]);
export type MeetingItemVisibility = z.infer<typeof meetingItemVisibilitySchema>;

export const meetingItemSourceSchema = z.enum([
  "source-plan",
  "authored-design",
  "takeoff-summary",
  "quote-summary",
  "render-studio",
  "live-3d-capture",
  "lighting-batch",
  "walkthrough-recording",
  "uploaded-file",
  "external-link",
]);
export type MeetingItemSource = z.infer<typeof meetingItemSourceSchema>;

export const meetingCallRulesSchema = z.object({
  waitForHost: z.boolean(),
  mutedOnEntry: z.boolean(),
  camerasOffOnEntry: z.boolean(),
  chatMode: z.enum(["everyone", "host-only", "off"]),
  startingLayout: z.enum(["canvas", "split", "board"]),
  lockLayout: z.boolean(),
  museEnabled: z.boolean(),
  museMode: z.enum(["muted-notes", "voice-assistant"]),
  museObeys: z.enum(["host-only", "everyone"]),
  recordMeeting: z.boolean(),
});
export type MeetingCallRules = z.infer<typeof meetingCallRulesSchema>;

export const meetingPackItemSchema = z.object({
  id: z.string().min(1).max(80),
  kind: meetingItemKindSchema,
  source: meetingItemSourceSchema,
  title: z.string().trim().min(1).max(160),
  fileName: z.string().trim().min(1).max(160),
  mimeType: z.string().trim().min(1).max(120),
  sizeBytes: z.number().int().nonnegative().max(MAX_ATTACHMENT_BYTES),
  sha256: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  visibility: meetingItemVisibilitySchema,
  order: z.number().int().nonnegative(),
  talkingPoint: z.string().max(400),
  createdAt: z.string().min(1),
  durationSec: z.number().positive().max(300).optional(),
  preset: z.enum(["morning", "midday", "golden", "dusk"]).optional(),
  externalUrl: z.string().url().max(2000).optional(),
  hasBinaryPayload: z.boolean(),
  previewDataUrl: z.string().max(400_000).optional(),
});
export type MeetingPackItem = z.infer<typeof meetingPackItemSchema>;

export const meetingPackSchema = z.object({
  schema: z.literal(MEETING_PACK_SCHEMA),
  packId: z.string().min(1).max(80),
  projectId: z.string().min(1).max(120),
  projectName: z.string().trim().min(1).max(160),
  title: z.string().trim().min(1).max(160),
  mode: meetingModeSchema,
  scheduledAt: z.string().max(64),
  durationMinutes: meetingDurationSchema,
  topics: z.array(z.string().trim().min(1).max(160)).max(12),
  whatToBring: z.string().max(400),
  inviteesRaw: z.string().max(4000),
  invitees: z.array(z.string().email().max(200)).max(50),
  loopletEndpoint: z.string().url().max(400),
  rules: meetingCallRulesSchema,
  items: z.array(meetingPackItemSchema).max(MAX_PACK_ITEMS),
  updatedAt: z.string().min(1),
});
export type MeetingPack = z.infer<typeof meetingPackSchema>;

/** Maps directly onto Looplet's video_call_sessions + video_call_items contract. */
export type LoopletVideoCallItem = {
  id: string;
  kind: "file" | "document" | "video" | "image" | "link";
  title: string;
  reference: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string | null;
  order: number;
  visibility: "host" | "everyone";
  talkingPoint: string;
  source: MeetingItemSource;
};

export type LoopletVideoCallPayload = {
  schema: typeof LOOPLT_VIDEO_HANDOFF_SCHEMA;
  sourceApp: "xray-by-looplet";
  packId: string;
  projectId: string;
  projectName: string;
  session: {
    title: string;
    mode: MeetingMode;
    scheduled_at: string | null;
    duration_minutes: MeetingDurationMinutes;
    topics: string[];
    what_to_bring: string;
    invitees: string[];
    settings: {
      wait_for_host: boolean;
      muted_on_entry: boolean;
      cameras_off_on_entry: boolean;
      chat_mode: "everyone" | "host-only" | "off";
      starting_layout: "canvas" | "split" | "board";
      lock_layout: boolean;
      muse_enabled: boolean;
      muse_mode: "muted-notes" | "voice-assistant";
      muse_obeys: "host-only" | "everyone";
      record_meeting: boolean;
    };
  };
  video_call_items: LoopletVideoCallItem[];
  generatedAt: string;
};

export const DEFAULT_MEETING_RULES: MeetingCallRules = {
  waitForHost: true,
  mutedOnEntry: false,
  camerasOffOnEntry: false,
  chatMode: "everyone",
  startingLayout: "board",
  lockLayout: false,
  museEnabled: true,
  museMode: "muted-notes",
  museObeys: "host-only",
  recordMeeting: false,
};

const EMAIL_RE = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

export type ParsedInviteeList = {
  valid: string[];
  invalid: string[];
  duplicatesDropped: number;
};

/**
 * Extracts, normalizes, deduplicates, and validates emails from pasted text
 * (comma, semicolon, whitespace, newline, or "Name <email>" formats).
 */
export function parseInviteeList(raw: string): ParsedInviteeList {
  const tokens = raw
    .split(/[\n,;]+/)
    .map((part) => part.trim())
    .filter(Boolean);

  const seen = new Set<string>();
  const valid: string[] = [];
  const invalid: string[] = [];
  let duplicatesDropped = 0;

  for (const token of tokens) {
    const angleMatch = token.match(/<([^>]+)>/);
    const candidate = (angleMatch ? angleMatch[1]! : token).trim().toLowerCase();
    if (!candidate) continue;
    if (EMAIL_RE.test(candidate)) {
      if (seen.has(candidate)) {
        duplicatesDropped += 1;
      } else {
        seen.add(candidate);
        valid.push(candidate);
      }
    } else {
      invalid.push(token);
    }
  }
  return { valid, invalid, duplicatesDropped };
}

export function sanitizePackFileName(name: string, fallbackExt = ".bin"): string {
  const leaf = name.trim().split(/[/\\]+/).filter(Boolean).pop() ?? "";
  const noTraversal = leaf.replace(/\.{2,}/g, ".");
  const trimmed = noTraversal.replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "");
  const safe = trimmed.length > 0 ? trimmed.slice(0, 110) : `attachment${fallbackExt}`;
  return safe.startsWith(".") ? `file${safe}` : safe;
}

export function isAllowedLoopletVideoEndpoint(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol === "https:") return true;
    if (parsed.protocol === "http:") {
      return ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname);
    }
    return false;
  } catch {
    return false;
  }
}

export function normalizeLoopletEndpoint(url: string): string {
  const trimmed = url.trim();
  if (!isAllowedLoopletVideoEndpoint(trimmed)) {
    return DEFAULT_LOOPLT_VIDEO_ORIGINS[0].url;
  }
  return trimmed;
}

export function createDefaultMeetingPack(projectId: string, projectName: string): MeetingPack {
  const cleanName = projectName.trim() || "Untitled X-Ray Project";
  const now = new Date();
  const nextSlot = new Date(now.getTime() + 60 * 60 * 1000);
  nextSlot.setMinutes(0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  const scheduledLocal = `${nextSlot.getFullYear()}-${pad(nextSlot.getMonth() + 1)}-${pad(nextSlot.getDate())}T${pad(nextSlot.getHours())}:${pad(nextSlot.getMinutes())}`;

  return {
    schema: MEETING_PACK_SCHEMA,
    packId: `xmp-${projectId.slice(0, 12).replace(/[^a-zA-Z0-9_-]/g, "")}-${Date.now().toString(36)}`,
    projectId,
    projectName: cleanName,
    title: `${cleanName} — Design & Scope Walkthrough`,
    mode: "start-now",
    scheduledAt: scheduledLocal,
    durationMinutes: 30,
    topics: [
      "Floor plan & scope confirmation",
      "3D walkthrough & architectural visuals",
      "Quantities, quote & next steps",
    ],
    whatToBring: "Any site photos, finish preferences, or scope revisions.",
    inviteesRaw: "",
    invitees: [],
    loopletEndpoint: DEFAULT_LOOPLT_VIDEO_ORIGINS[0].url,
    rules: { ...DEFAULT_MEETING_RULES },
    items: [],
    updatedAt: now.toISOString(),
  };
}

function mapKindToLooplet(item: MeetingPackItem): LoopletVideoCallItem["kind"] {
  if (item.kind === "link") return "link";
  if (item.kind === "walkthrough" || item.mimeType.startsWith("video/")) return "video";
  if (item.kind === "render" || item.kind === "viewpoint" || item.mimeType.startsWith("image/")) {
    return "image";
  }
  if (item.mimeType === "application/pdf" || item.source === "source-plan" || item.source === "quote-summary") {
    return "document";
  }
  return "file";
}

export function toLoopletVideoCallPayload(pack: MeetingPack): LoopletVideoCallPayload {
  const ordered = [...pack.items].sort((a, b) => a.order - b.order);
  return {
    schema: LOOPLT_VIDEO_HANDOFF_SCHEMA,
    sourceApp: "xray-by-looplet",
    packId: pack.packId,
    projectId: pack.projectId,
    projectName: pack.projectName,
    session: {
      title: pack.title,
      mode: pack.mode,
      scheduled_at: pack.mode === "schedule" && pack.scheduledAt ? pack.scheduledAt : null,
      duration_minutes: pack.durationMinutes,
      topics: pack.topics,
      what_to_bring: pack.whatToBring,
      invitees: pack.invitees,
      settings: {
        wait_for_host: pack.rules.waitForHost,
        muted_on_entry: pack.rules.mutedOnEntry,
        cameras_off_on_entry: pack.rules.camerasOffOnEntry,
        chat_mode: pack.rules.chatMode,
        starting_layout: pack.rules.startingLayout,
        lock_layout: pack.rules.lockLayout,
        muse_enabled: pack.rules.museEnabled,
        muse_mode: pack.rules.museMode,
        muse_obeys: pack.rules.museObeys,
        record_meeting: pack.rules.recordMeeting,
      },
    },
    video_call_items: ordered.map((item, idx) => ({
      id: item.id,
      kind: mapKindToLooplet(item),
      title: item.title,
      reference: item.externalUrl ?? `assets/${String(idx + 1).padStart(2, "0")}-${sanitizePackFileName(item.fileName)}`,
      fileName: sanitizePackFileName(item.fileName),
      mimeType: item.mimeType,
      sizeBytes: item.sizeBytes,
      sha256: item.sha256 ?? null,
      order: idx,
      visibility: item.visibility,
      talkingPoint: item.talkingPoint,
      source: item.source,
    })),
    generatedAt: new Date().toISOString(),
  };
}

export function buildLoopletVideoLaunchUrl(pack: MeetingPack): string {
  const endpoint = normalizeLoopletEndpoint(pack.loopletEndpoint);
  const url = new URL(endpoint);
  url.searchParams.set("source", "xray");
  url.searchParams.set("packId", pack.packId);
  url.searchParams.set("projectId", pack.projectId);
  url.searchParams.set("mode", pack.mode === "schedule" ? "schedule" : "start");
  url.searchParams.set("title", pack.title);
  url.searchParams.set("duration", String(pack.durationMinutes));
  url.searchParams.set("items", String(pack.items.length));
  if (pack.mode === "schedule" && pack.scheduledAt) {
    url.searchParams.set("scheduledAt", pack.scheduledAt);
  }
  return url.toString();
}

export function buildMeetingInviteMessage(pack: MeetingPack): string {
  const launchUrl = buildLoopletVideoLaunchUrl(pack);
  const clientItems = [...pack.items]
    .filter((i) => i.visibility === "everyone")
    .sort((a, b) => a.order - b.order);
  const lines: string[] = [
    `${pack.title}`,
    pack.mode === "schedule" && pack.scheduledAt
      ? `When: ${pack.scheduledAt.replace("T", " ")} (${pack.durationMinutes} min)`
      : `Starting now (${pack.durationMinutes} min)`,
    `Join link: ${launchUrl}`,
  ];
  if (pack.topics.length > 0) {
    lines.push("", "Topics:");
    pack.topics.forEach((topic, i) => lines.push(`${i + 1}. ${topic}`));
  }
  if (clientItems.length > 0) {
    lines.push("", `Pre-attached materials (${clientItems.length}):`);
    clientItems.forEach((item) => lines.push(`- ${item.title}`));
  }
  if (pack.whatToBring.trim()) {
    lines.push("", `What to bring: ${pack.whatToBring.trim()}`);
  }
  return lines.join("\n");
}

export type PackBinaryLookup = (itemId: string) => Uint8Array | null;

/**
 * Packages the Meeting Pack into a portable ZIP archive containing:
 * - manifest.json (xray.meeting-pack/v1)
 * - looplet-video-call.json (looplet.video-call-handoff/v1)
 * - agenda.txt (ready-to-paste client invite & cue sheet)
 * - assets/NN-<filename> for every pre-rendered demo & attached document
 */
export function buildMeetingPackZip(
  pack: MeetingPack,
  getBinary: PackBinaryLookup,
): { bytes: Uint8Array; fileName: string; includedFiles: string[] } {
  const payload = toLoopletVideoCallPayload(pack);
  const files: Record<string, Uint8Array> = {};
  const includedFiles: string[] = [];

  files["manifest.json"] = strToU8(JSON.stringify(pack, null, 2));
  includedFiles.push("manifest.json");

  files["looplet-video-call.json"] = strToU8(JSON.stringify(payload, null, 2));
  includedFiles.push("looplet-video-call.json");

  const cueSheetLines = [
    buildMeetingInviteMessage(pack),
    "",
    "--- PRESENTATION CUE SHEET ---",
    ...payload.video_call_items.map(
      (item, idx) =>
        `${idx + 1}. [${item.visibility.toUpperCase()}] ${item.title} (${item.kind}) -> ${item.reference}${
          item.talkingPoint ? `\n   Note: ${item.talkingPoint}` : ""
        }`,
    ),
  ];
  files["agenda.txt"] = strToU8(cueSheetLines.join("\n"));
  includedFiles.push("agenda.txt");

  const ordered = [...pack.items].sort((a, b) => a.order - b.order);
  ordered.forEach((item, idx) => {
    const bin = getBinary(item.id);
    if (!bin || bin.byteLength === 0) return;
    const assetPath = `assets/${String(idx + 1).padStart(2, "0")}-${sanitizePackFileName(item.fileName)}`;
    files[assetPath] = bin;
    includedFiles.push(assetPath);
  });

  const bytes = zipSync(files, { level: 0 });
  const slug = sanitizePackFileName(pack.projectName, "").replace(/\.[^.]+$/, "") || "xray-project";
  const fileName = `${slug}-video-meeting-pack.zip`;
  return { bytes, fileName, includedFiles };
}

export function formatBytesCompact(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const LIGHTING_BATCH_PRESETS: ReadonlyArray<{
  preset: PresentTimePresetId;
  label: string;
  talkingPoint: string;
}> = [
  { preset: "morning", label: "Morning Light — 3D Exterior", talkingPoint: "Early-morning sun angle and eastern frontage shadows." },
  { preset: "midday", label: "Midday Daylight — 3D Overview", talkingPoint: "True daylight geometry, roof profile, and site coverage." },
  { preset: "golden", label: "Golden Hour — Hero Presentation", talkingPoint: "Warm architectural client presentation angle." },
  { preset: "dusk", label: "Twilight / Dusk — Glazing & Accent", talkingPoint: "Evening glazing warmth and street presence." },
];
