import { z } from "zod";
import { parseStoredModelViewRecord, type ModelViewSnapshot } from "./modelViewSnapshot.ts";

export const MODEL_ISSUES_FORMAT = "xray.model-issues/v1" as const;
export const MODEL_ISSUES_STORAGE_PREFIX = "xray:model-issues:v1:";
export const MODEL_ISSUES_MAX_CHARS = 4_000_000;
const MAX_ISSUES = 500;
const MAX_COMMENTS = 100;
const MAX_REFERENCES = 100;
const timestamp = z.string().datetime({ offset: true });
const safeId = z.string().trim().min(1).max(300);
const commentSchema = z.object({
  id: safeId,
  author: z.string().trim().min(1).max(100),
  text: z.string().trim().min(1).max(2000),
  createdAt: timestamp,
}).strict();
const issueSchema = z.object({
  schema: z.literal("xray.model-issue/1"),
  id: safeId,
  projectId: safeId,
  title: z.string().trim().min(1).max(200),
  author: z.string().trim().min(1).max(100),
  status: z.enum(["open", "in-progress", "resolved"]),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  references: z.array(safeId).max(MAX_REFERENCES),
  modelRevision: z.string().regex(/^[a-f0-9]{64}$/),
  modelView: z.string().min(1).max(20_000),
  comments: z.array(commentSchema).max(MAX_COMMENTS),
  createdAt: timestamp,
  updatedAt: timestamp,
}).strict().superRefine((issue, context) => {
  if (issue.dueDate && !validDate(issue.dueDate)) context.addIssue({ code: "custom", path: ["dueDate"], message: "Due date is not a real calendar date." });
  if (new Set(issue.references).size !== issue.references.length) context.addIssue({ code: "custom", path: ["references"], message: "Model references must be unique." });
  if (new Set(issue.comments.map(comment => comment.id)).size !== issue.comments.length) context.addIssue({ code: "custom", path: ["comments"], message: "Comment identities must be unique." });
});
const archiveSchema = z.object({ format: z.literal(MODEL_ISSUES_FORMAT), projectId: safeId, issues: z.array(issueSchema).max(MAX_ISSUES) }).strict();

export type ModelIssueStatus = "open" | "in-progress" | "resolved";
export type ModelIssueComment = z.infer<typeof commentSchema>;
export type ModelIssue = z.infer<typeof issueSchema>;
export type ModelIssueViewInput = ModelViewSnapshot;
export type ModelIssueStorage = Pick<Storage, "getItem" | "setItem">;

function validDate(value: string): boolean {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year!, month! - 1, day!));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month! - 1 && date.getUTCDate() === day;
}

function parseView(raw: string, projectId: string): ModelViewSnapshot {
  let value: unknown;
  try { value = JSON.parse(raw); } catch { throw Error("Issue saved view is not valid JSON."); }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw Error("Issue saved view is not a model view record.");
  const identity = value as Record<string, unknown>;
  if (identity.projectId !== projectId || typeof identity.documentId !== "string" || typeof identity.sourceSha256 !== "string")
    throw Error("Issue saved view belongs to a different project or has no source identity.");
  const view = parseStoredModelViewRecord(raw, projectId, identity.documentId, identity.sourceSha256);
  if (!view) throw Error("Issue saved view is unreadable or does not match its model source.");
  return view;
}

function validateIssues(values: readonly unknown[], projectId: string): ModelIssue[] {
  if (!projectId.trim()) throw Error("A project identity is required for model issues.");
  if (values.length > MAX_ISSUES) throw Error(`A project can store at most ${MAX_ISSUES} model issues.`);
  const issues = values.map(value => {
    const issue = issueSchema.parse(value);
    if (issue.projectId !== projectId) throw Error("A model issue belongs to a different project.");
    const view = parseView(issue.modelView, projectId);
    if (view.sceneSha256 !== issue.modelRevision) throw Error("An issue model revision does not match its saved view.");
    return issue;
  });
  if (new Set(issues.map(issue => issue.id)).size !== issues.length) throw Error("Model issue identities must be unique.");
  return issues;
}

export function modelIssueStorageKey(projectId: string): string {
  if (!projectId.trim() || projectId.length > 300) throw Error("A valid project identity is required for model issues.");
  return MODEL_ISSUES_STORAGE_PREFIX + projectId;
}

export function createModelIssue(input: {
  projectId: string; title: string; author: string; dueDate?: string | null; status?: ModelIssueStatus;
  references: readonly string[]; modelView: ModelIssueViewInput;
}, options: { id: string; now: string }): ModelIssue {
  if (input.modelView.projectId !== input.projectId) throw Error("The saved model view belongs to a different project.");
  const view = parseView(JSON.stringify(input.modelView), input.projectId);
  const refs = [...new Set(input.references.map(value => value.trim()).filter(Boolean))];
  const issue = issueSchema.parse({ schema: "xray.model-issue/1", id: options.id, projectId: input.projectId,
    title: input.title, author: input.author, status: input.status ?? "open", dueDate: input.dueDate ?? null,
    references: refs, modelRevision: view.sceneSha256, modelView: JSON.stringify(view), comments: [],
    createdAt: options.now, updatedAt: options.now });
  return validateIssues([issue], input.projectId)[0]!;
}

export function addModelIssueComment(issues: readonly ModelIssue[], issueId: string,
  comment: { author: string; text: string }, options: { id: string; now: string }): ModelIssue[] {
  const valid = validateIssues(issues, issues[0]?.projectId ?? "empty-project");
  let found = false;
  const next = valid.map(issue => {
    if (issue.id !== issueId) return issue;
    found = true;
    const updated = issueSchema.parse({ ...issue, comments: [...issue.comments, { id: options.id, author: comment.author, text: comment.text, createdAt: options.now }], updatedAt: options.now });
    return updated;
  });
  if (!found) throw Error("The model issue is no longer in this project's list.");
  return validateIssues(next, valid[0]!.projectId);
}

export function updateModelIssue(issues: readonly ModelIssue[], issueId: string, change: {
  title?: string; status?: ModelIssueStatus; dueDate?: string | null;
}, now: string): ModelIssue[] {
  const valid = validateIssues(issues, issues[0]?.projectId ?? "empty-project");
  let found = false;
  const next = valid.map(issue => {
    if (issue.id !== issueId) return issue;
    found = true;
    return issueSchema.parse({ ...issue, ...change, updatedAt: now });
  });
  if (!found) throw Error("The model issue is no longer in this project's list.");
  return validateIssues(next, valid[0]!.projectId);
}

export function filterModelIssues(issues: readonly ModelIssue[], options: {
  query?: string; status?: ModelIssueStatus | "all"; sort?: "recent-first" | "oldest-first" | "due-ascending";
} = {}): ModelIssue[] {
  const query = options.query?.trim().toLocaleLowerCase() ?? "";
  const filtered = issues.filter(issue => (options.status === undefined || options.status === "all" || issue.status === options.status) &&
    (!query || [issue.title, issue.author, ...issue.references, ...issue.comments.map(comment => `${comment.author} ${comment.text}`)].join(" ").toLocaleLowerCase().includes(query)));
  const sort = options.sort ?? "recent-first";
  return filtered.sort((a, b) => sort === "due-ascending"
    ? (a.dueDate ?? "9999-99-99").localeCompare(b.dueDate ?? "9999-99-99") || b.createdAt.localeCompare(a.createdAt)
    : sort === "oldest-first" ? a.createdAt.localeCompare(b.createdAt) : b.createdAt.localeCompare(a.createdAt));
}

export function modelIssueArchive(projectId: string, issues: readonly ModelIssue[]): string {
  const value = { format: MODEL_ISSUES_FORMAT, projectId, issues: validateIssues(issues, projectId) };
  const serialized = JSON.stringify(value);
  if (serialized.length > MODEL_ISSUES_MAX_CHARS) throw Error("Model issue archive exceeds its 4 MB storage limit.");
  return serialized;
}

export function parseModelIssueArchive(raw: string, projectId: string): ModelIssue[] {
  if (raw.length > MODEL_ISSUES_MAX_CHARS) throw Error("Model issue archive exceeds its 4 MB storage limit.");
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { throw Error("Model issue archive is not valid JSON."); }
  const archive = archiveSchema.parse(parsed);
  if (archive.projectId !== projectId) throw Error("Model issue archive belongs to a different project.");
  return validateIssues(archive.issues, projectId);
}

export function modelIssuesCsv(issues: readonly ModelIssue[]): string {
  const valid = validateIssues(issues, issues[0]?.projectId ?? "empty-project");
  const cells = ["id", "title", "author", "status", "dueDate", "modelRevision", "references", "comments", "createdAt", "updatedAt", "savedView"];
  const quote = (value: string) => `"${value.replace(/"/g, '""')}"`;
  const rows = valid.map(issue => [issue.id, issue.title, issue.author, issue.status, issue.dueDate ?? "", issue.modelRevision,
    issue.references.join(" | "), issue.comments.map(comment => `${comment.author}: ${comment.text}`).join(" | "), issue.createdAt, issue.updatedAt, issue.modelView]);
  return [cells, ...rows].map(row => row.map(cell => quote(String(cell))).join(",")).join("\r\n");
}

export function readModelIssues(storage: ModelIssueStorage | null, projectId: string): ModelIssue[] {
  if (!storage) return [];
  const raw = storage.getItem(modelIssueStorageKey(projectId));
  return raw === null ? [] : parseModelIssueArchive(raw, projectId);
}

export function writeModelIssues(storage: ModelIssueStorage | null, projectId: string, issues: readonly ModelIssue[]): boolean {
  try {
    if (!storage) return false;
    const key = modelIssueStorageKey(projectId);
    const existing = storage.getItem(key);
    // Preserve unreadable or foreign issue bytes until the person chooses a recovery path.
    if (existing !== null) parseModelIssueArchive(existing, projectId);
    storage.setItem(key, modelIssueArchive(projectId, issues));
    return true;
  } catch { return false; }
}

export function storedModelIssuesForBackup(projectId: string, storage: ModelIssueStorage | null): string | null {
  const issues = readModelIssues(storage, projectId);
  return issues.length ? modelIssueArchive(projectId, issues) : null;
}

export function validateBackedUpModelIssues(raw: string | null | undefined, projectId: string): ModelIssue[] {
  return raw == null ? [] : parseModelIssueArchive(raw, projectId);
}

export function savedViewForIssue(issue: ModelIssue): ModelViewSnapshot {
  return parseView(issue.modelView, issue.projectId);
}
