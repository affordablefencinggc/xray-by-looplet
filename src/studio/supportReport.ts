/**
 * U-14, Z-08, Z-11: a support report a person can send, and the ticket on this device that ties it to the build and to recovery.
 *
 * The report holds what support needs to reproduce a failure: the build that ran (what this copy exposes today: the release build id
 * and whether it is a development server; and the source commit, changed-file count and changes SHA-256 once the build wrapper
 * records them, Z-01), the browser and window, the state of the workspace (pane, sheet, saved-work and source-integrity states, the
 * errors the workspace is showing, revision numbers and counts), the assistant's settings and its last failure, this session's
 * diagnostic log in order with times, the person's own account of what went wrong and what they were doing, and the recovery steps
 * the app recommends for that state. It never holds a credential (every string is passed through the credential-shape redaction),
 * the person's chat messages or the assistant's replies, nor the names of the project, its site, its drawings, photos, attachments
 * and takeoff items, or of any other project on this device (drawings appear by kind, page count and SHA-256 only): those texts are
 * removed wherever they appear, whole or sentence by sentence, in any letter case, spacing or URL encoding, the person's own words
 * included. Nothing is sent anywhere: the report is a file the person downloads and sends, and the ticket is a record on this device.
 */
import { redactCredentialShapes } from "../lib/credentialShapes.ts";
import type { DiagnosticEntry } from "./diagnosticsBuffer.ts";

export const SUPPORT_REPORT_SCHEMA = "xray.support-report/v1";
export const PRIVATE_TEXT_REMOVED = "[private text removed]";
/** In place of a line that could quote a chat, when the chat history could not be read to check it. */
export const WITHHELD_UNCHECKED = "[withheld: the chat history could not be read to check this line]";
/** The build that ran. `releaseId`: VITE_XRAY_BUILD_ID, set by the release build. The rest: Z-01's source identity, null until recorded. */
export type BuildIdentity = { releaseId: string | null; commit: string | null; changedFiles: number | null; changesSha256: string | null; development: boolean };
export type SupportSnapshot = {
  ticketId: string;
  createdAt: string;
  build: BuildIdentity;
  environment: { userAgent: string; platform: string; language: string; timeZone: string; viewport: { width: number; height: number }; devicePixelRatio: number; online: boolean };
  workspace: {
    projectId: string; projectRevision: number; pane: string; sheet: number; hydration: string; recoveryBlocked: boolean;
    documentReadiness: string; documents: Array<{ id: string; kind: string; pageCount: number | null; sha256: string | null; name: string }>; photoCount: number;
    errors: Record<string, string | null | undefined>;
  };
  assistant: { provider: string; connected: boolean; toolCount: number; connectionError: string | null; permissionMode: string; execution: unknown;
    chatError: string | null; task: { id: string; state: string; nextAction: string | null; sequence: number } | null };
  sessionLog: readonly DiagnosticEntry[];
  /** Texts that must not appear in the report: chat messages and replies, the names of the project, its site and files, other projects. */
  privateTexts: readonly string[];
  /** False when this project's chat history could not be read, so its texts are not among `privateTexts` (default true). */
  chatChecked?: boolean;
  person: { whatHappened: string; steps: string };
};

/** What the report never holds; written into the report itself, and shown before it is downloaded. */
export const SUPPORT_REPORT_EXCLUDES = [
  "Provider keys, tokens and passwords: any text shaped like a credential is replaced with [redacted], even in what you type.",
  "Your chat messages and the assistant's replies, wherever they would appear.",
  "The names of this project, its site, drawings, photos, attachments and takeoff items, and of the other projects on this device (drawings appear by kind, page count and SHA-256).",
  "The project's measurements, designs and prices: the report has no place for them.",
] as const;

const SENTENCE = /[^.!?\n]+[.!?]?/g;
const MIN_WHOLE = 3, MIN_SENTENCE = 16;
const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const ALNUM = /[\p{L}\p{N}]/u;
/**
 * One piece as a pattern: any letter case, any run of spaces, and whole words only at an edge that is a letter or digit. A letter
 * that follows a backslash is an escape (the n of an escaped line break in echoed JSON), not part of a word.
 */
function piecePattern(piece: string): string {
  const body = piece.split(/\s+/).map(escapeRegExp).join("\\s+");
  return (ALNUM.test(piece[0]) ? "(?<!(?<!\\\\)[\\p{L}\\p{N}])" : "") + body + (ALNUM.test(piece[piece.length - 1]) ? "(?![\\p{L}\\p{N}])" : "");
}
/**
 * The pieces of the private texts to remove: each whole text (also as it reads with its credentials redacted, and a file name without
 * its extension), each sentence of 16 characters or more (an error may quote only part of a message), and the URL-encoded and
 * JSON-escaped forms of each; longest first, so a whole message goes before
 * its own sentences. Compiled into a few patterns rather than one per piece, so a long chat history stays quick to clean.
 */
export function privatePatterns(texts: readonly string[], within?: string): RegExp[] {
  const pieces = new Set<string>();
  const add = (value: string) => {
    const piece = value.trim().replace(/\s+/g, " ");
    if (piece.length < MIN_WHOLE) return;
    pieces.add(piece);
    for (const encoded of [encodeURIComponent(piece), encodeURIComponent(piece).replaceAll("%20", "+"), JSON.stringify(piece).slice(1, -1)]) if (encoded !== piece) pieces.add(encoded);
  };
  for (const raw of texts) {
    if (typeof raw !== "string") continue;
    add(raw);
    // A failure line may quote the text after its key was already redacted (the chat shows it so); the report redacts first too.
    const redacted = redactCredentialShapes(raw);
    if (redacted !== raw) add(redacted);
    const stem = raw.trim().replace(/\.[A-Za-z0-9]{1,5}$/, "");
    if (stem !== raw.trim()) add(stem);
    if (raw.length >= MIN_SENTENCE) for (const match of raw.matchAll(SENTENCE)) if (match[0].trim().length >= MIN_SENTENCE) add(match[0]);
  }
  // Only a piece that occurs in the text to be cleaned (compared the way its pattern compares) can match it; the rest are not compiled.
  const present = within === undefined ? null : openings(normalise(within));
  const candidates = present ? [...pieces].filter((piece) => {
    const whole = normalise(piece), start = whole.slice(0, OPENING);
    return (start.length < OPENING ? present.text.includes(start) : present.grams.has(start)) && present.text.includes(whole);
  }) : [...pieces];
  const ordered = candidates.sort((a, b) => b.length - a.length).map(piecePattern), patterns: RegExp[] = [];
  for (let i = 0; i < ordered.length; i += 200) patterns.push(new RegExp(ordered.slice(i, i + 200).join("|"), "giu"));
  return patterns;
}
const OPENING = 16;
/** Compatibility-folded lower case with every run of spaces as one space: as a piece's pattern compares text (any case, any spacing). */
const normalise = (text: string) => text.normalize("NFKC").toLowerCase().replace(/\s+/g, " ");
/** Every run of OPENING characters in the text, to look a piece's opening up at once; a shorter opening is searched for in the text. */
function openings(text: string) {
  const grams = new Set<string>();
  for (let i = 0; i + OPENING <= text.length; i++) grams.add(text.slice(i, i + OPENING));
  return { text, grams };
}
/** Credential shapes replaced, then every private piece removed. */
export function cleanText(text: string, patterns: readonly RegExp[]): string {
  let out = redactCredentialShapes(text);
  for (const pattern of patterns) out = out.replace(pattern, PRIVATE_TEXT_REMOVED);
  return out;
}

type Named = { name?: unknown; title?: unknown; note?: unknown; caption?: unknown };
type JobTexts = { name?: unknown; site?: { address?: unknown; estimator?: unknown; notes?: unknown } | null; documents?: readonly Named[]; photos?: readonly Named[];
  supportingDocumentRegister?: { entries?: readonly Named[] } | null; takeoffItems?: readonly Named[]; componentRegistry?: readonly Named[] };
type ChatTexts = { threads?: ReadonlyArray<{ error?: unknown; entries?: ReadonlyArray<{ text?: unknown; projectName?: unknown }>; contents?: ReadonlyArray<{ parts?: ReadonlyArray<{ text?: unknown }> }>;
  workPacket?: { objective?: unknown; snapshot?: { projectName?: unknown } } | null }> } | null | undefined;
/**
 * Every text the report must not hold, from the open project (its name, site, files, photos, attachments, takeoff and component
 * names), the names of every project on this device, and every chat thread of this project (messages, replies, tool results, task
 * objectives). A thread's error line is not private: it is reported, cleaned.
 */
export function collectPrivateTexts(job: JobTexts, projectNames: readonly unknown[], archive: ChatTexts): string[] {
  const out: unknown[] = [job.name, job.site?.address, job.site?.estimator, job.site?.notes, ...projectNames];
  for (const list of [job.documents, job.photos, job.supportingDocumentRegister?.entries, job.takeoffItems, job.componentRegistry])
    for (const item of list ?? []) out.push(item.name, item.title, item.note, item.caption);
  for (const thread of archive?.threads ?? []) {
    for (const entry of thread.entries ?? []) out.push(entry.text, entry.projectName);
    for (const content of thread.contents ?? []) for (const part of content.parts ?? []) out.push(part.text);
    out.push(thread.workPacket?.objective, thread.workPacket?.snapshot?.projectName);
  }
  return [...new Set(out.filter((v): v is string => typeof v === "string" && v.trim().length > 0))];
}

/** The steps the app recommends for the state it is in, most urgent first. Plain words, and only steps the app actually offers. */
export function recoveryGuidance(snapshot: Pick<SupportSnapshot, "workspace" | "assistant">): string[] {
  const { workspace: w, assistant: a } = snapshot, steps: string[] = [];
  if (w.recoveryBlocked || w.hydration === "error")
    steps.push("Your saved project could not be opened safely. Do not clear this site's data. Open Project > Backups and restore the newest backup that holds your work.");
  if (w.errors["Persistence error"])
    steps.push("The last save did not complete. Keep this tab open, free some space on this device, then save again. If it keeps failing, save a project backup from Project > Backups and download it.");
  if (/missing|corrupt|mismatch|unavailable/i.test(w.documentReadiness))
    steps.push("An original drawing is missing, unreadable or does not match its recorded identity. Open Project > Backups and read Referenced files to see which, then restore it from a backup that holds it or import it again.");
  if (w.errors["Import error"])
    steps.push("A drawing could not be opened. Check the file opens in another viewer, then open it again with Open drawing; the drawings already in the project are unchanged.");
  if (w.errors["Calibration error"] || w.errors["Trace error"])
    steps.push("A measurement step failed. Open Takeoff > Measure, check the sheet's scale is set and locked, then try the measurement again.");
  if (w.errors["Photo error"]) steps.push("A photo could not be saved or read. Import it again where you first added it.");
  if (w.errors["Quantity persistence error"]) steps.push("The quantities could not be saved. Keep this tab open and save a project backup before making more changes.");
  if (a.chatError || a.connectionError)
    steps.push("The assistant failed. Check Assistant settings for the connection and limits, then send the message again; actions the assistant had already completed stay in the project.");
  steps.push("Before trying again, save a project backup (Project > Backups > Save project backup) so nothing is lost while support looks at this.");
  return steps;
}

type BuildEnv = { DEV?: unknown; VITE_XRAY_BUILD_ID?: unknown; VITE_XRAY_SOURCE_COMMIT?: unknown; VITE_XRAY_SOURCE_CHANGED_FILES?: unknown; VITE_XRAY_SOURCE_DIFF_SHA256?: unknown };
const matching = (value: unknown, pattern: RegExp) => typeof value === "string" && pattern.test(value) ? value : null;
/** This copy's build, from the variables the build put in; a value of the wrong shape is not believed. */
export function readBuildIdentity(env: BuildEnv): BuildIdentity {
  const commit = matching(env.VITE_XRAY_SOURCE_COMMIT, /^[0-9a-f]{40}$/), changed = matching(env.VITE_XRAY_SOURCE_CHANGED_FILES, /^\d{1,6}$/);
  return { releaseId: matching(env.VITE_XRAY_BUILD_ID, /^[a-f0-9]{12}$/), commit, changedFiles: commit && changed !== null ? Number(changed) : null,
    changesSha256: commit ? matching(env.VITE_XRAY_SOURCE_DIFF_SHA256, /^[0-9a-f]{64}$/) : null, development: env.DEV === true };
}

export function buildIdentityLabel(build: BuildIdentity): string {
  let source: string | null = null;
  if (build.commit && build.changedFiles === 0) source = `built from commit ${build.commit.slice(0, 12)} with no uncommitted changes`;
  else if (build.commit && build.changedFiles && build.changesSha256)
    source = `built from commit ${build.commit.slice(0, 12)} plus uncommitted changes in ${build.changedFiles} ${build.changedFiles === 1 ? "file" : "files"} (changes SHA-256 ${build.changesSha256.slice(0, 12)})`;
  else if (build.commit) source = `built from commit ${build.commit.slice(0, 12)}; its uncommitted changes were not recorded`;
  const release = build.releaseId ? `build ${build.releaseId}` : null;
  if (build.development && source) return `Development server, ${source}${release ? "; " + release : ""}`;
  if (source) return source[0].toUpperCase() + source.slice(1) + (release ? "; " + release : "");
  if (release) return (build.development ? "Development server, " : "") + (build.development ? release : "Build " + build.releaseId);
  return build.development ? "Development server; the source commit was not recorded" : "Build not identified";
}

/** A ticket number: XR-YYYYMMDD-XXXXXX, the date of the report and six hexadecimal digits from the browser's random source. */
export function supportTicketId(date: Date, random: Uint8Array): string {
  const day = date.toISOString().slice(0, 10).replaceAll("-", "");
  return `XR-${day}-${[...random.slice(0, 3)].map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

export function buildSupportReport(snapshot: SupportSnapshot) {
  const w0 = snapshot.workspace, a0 = snapshot.assistant;
  const cleaned = [snapshot.environment.userAgent, ...Object.values(w0.errors), a0.connectionError, a0.chatError, a0.task?.nextAction,
    ...snapshot.sessionLog.map((e) => e.message), snapshot.person.whatHappened, snapshot.person.steps];
  const patterns = privatePatterns(snapshot.privateTexts, cleaned.filter((v): v is string => typeof v === "string").map(redactCredentialShapes).join("\n"));
  const clean = (value: string | null | undefined) => value == null ? null : cleanText(String(value), patterns);
  // Console and window lines and the assistant's own failure text can quote a chat; the workspace's lines and errors are the app's.
  const chatChecked = snapshot.chatChecked !== false;
  const chatClean = (value: string | null | undefined) => value == null ? null : chatChecked ? clean(value) : WITHHELD_UNCHECKED;
  const w = snapshot.workspace, a = snapshot.assistant;
  return {
    schema: SUPPORT_REPORT_SCHEMA,
    ticket: { id: snapshot.ticketId, createdAt: snapshot.createdAt },
    chatChecked,
    build: { ...snapshot.build, label: buildIdentityLabel(snapshot.build) },
    environment: { ...snapshot.environment, userAgent: clean(snapshot.environment.userAgent) },
    workspace: {
      projectId: w.projectId, projectRevision: w.projectRevision, pane: w.pane, sheet: w.sheet + 1,
      savedWork: w.hydration, recoveryBlocked: w.recoveryBlocked, sourceIntegrity: w.documentReadiness,
      drawings: w.documents.map((d) => ({ id: d.id, kind: d.kind, pageCount: d.pageCount, sha256: d.sha256 })), photoCount: w.photoCount,
      errors: Object.fromEntries(Object.entries(w.errors).filter(([, v]) => v).map(([k, v]) => [k, clean(v)])),
    },
    assistant: {
      provider: a.provider, connected: a.connected, toolCount: a.toolCount, connectionError: clean(a.connectionError), permissionMode: a.permissionMode,
      executionLimits: a.execution, lastFailure: chatClean(a.chatError),
      task: a.task && { id: a.task.id, state: a.task.state, sequence: a.task.sequence, nextAction: chatClean(a.task.nextAction) },
    },
    sessionLog: snapshot.sessionLog.map((e) => ({ time: new Date(e.time).toISOString(), level: e.level, source: e.source, message: e.source === "workspace" ? clean(e.message) : chatClean(e.message) })),
    person: { whatHappened: clean(snapshot.person.whatHappened.trim()) ?? "", steps: clean(snapshot.person.steps.trim()) ?? "" },
    recovery: recoveryGuidance(snapshot),
    excluded: [...SUPPORT_REPORT_EXCLUDES],
  };
}
export type SupportReport = ReturnType<typeof buildSupportReport>;

/** The file the person downloads: its name, its exact text, its size in bytes and the SHA-256 of those bytes. */
export async function sealSupportReport(report: SupportReport) {
  const text = JSON.stringify(report, null, 2) + "\n", data = new TextEncoder().encode(text);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  return { fileName: `xray-support-${report.ticket.id}.json`, text, bytes: data.byteLength, sha256: [...digest].map((b) => b.toString(16).padStart(2, "0")).join("") };
}
export type SealedSupportReport = Awaited<ReturnType<typeof sealSupportReport>>;

/** The ticket that records a sealed report on this device: the file by name, size and SHA-256, the build, what failed and the recovery steps. */
export function supportTicketFor(report: SupportReport, sealed: SealedSupportReport) {
  const failures = Object.keys(report.workspace.errors);
  if (report.assistant.lastFailure || report.assistant.connectionError) failures.push("Assistant");
  return {
    id: report.ticket.id, createdAt: report.ticket.createdAt, build: report.build, reportFile: sealed.fileName, reportSha256: sealed.sha256, reportBytes: sealed.bytes,
    summary: report.person.whatHappened.slice(0, 300), failures: failures.slice(0, 12), recovery: report.recovery, status: "open" as const,
  };
}
