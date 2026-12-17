import { z } from "zod";
import {
  SITE_SURVEY_CHANGED_EVENT,
  createEmptySiteSurvey,
  createLot412BenchmarkDraft,
  effectiveBoundaryPolygon,
  loadSiteSurvey,
  polygonAreaM2,
  saveSiteSurvey,
  type SiteSurvey,
} from "../architect/siteSurvey.ts";
import {
  addBcfComment,
  createBcfIssue,
  ifcComponentsForProject,
  loadBcfIssueStore,
  saveBcfIssueStore,
} from "../architect/bcfExchange.ts";
import { emptyProject, type ArchitectProject } from "../architect/model.ts";
import { loadArchitectSyncPreferred } from "../architect/architectIdb.ts";
import {
  priceBookKey,
  readBrowserPriceBooks,
  savePriceBooks,
  type PriceBookSession,
} from "../pricing/priceBooks.ts";
import { addTypedPricedLine, type TypedTaxBasis } from "../pricing/typedRate.ts";
import { notifyPriceBooksChanged } from "./priceImportTool.ts";
import {
  SCOPE_TRADES,
  loadScopeChecklistState,
  saveScopeChecklistState,
  type ScopeJobType,
} from "../scopeChecklist.ts";
import {
  readContextProfile,
  writeContextProfile,
  type ContextProfile,
} from "./contextLogStore.ts";
import { MAX_PROJECT_NOTES, sanitiseProjectNotes } from "./contextProfile.ts";

export const BCF_ISSUES_CHANGED_EVENT = "xray:bcf-issues-changed";
export const SCOPE_CHECKLIST_CHANGED_EVENT = "xray:scope-checklist-changed";
export const PROJECT_MEMORY_CHANGED_EVENT = "xray:project-memory-changed";

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function defaultStorage(): StorageLike {
  if (typeof localStorage === "undefined") {
    throw Error("Browser storage is unavailable in this environment.");
  }
  return localStorage;
}

function dispatchChanged(eventName: string, projectId: string): void {
  if (typeof window !== "undefined" && typeof CustomEvent === "function") {
    window.dispatchEvent(new CustomEvent(eventName, { detail: { projectId } }));
  }
}

// ---------------------------------------------------------------------------
// 1. update_site_survey
// ---------------------------------------------------------------------------
export const updateSiteSurveySchema = z
  .object({
    expectedJobId: z.string().min(1).max(100),
    loadPreset: z.enum(["lot412-draft"]).optional(),
    lotPlan: z.string().max(120).optional(),
    address: z.string().max(240).optional(),
    council: z.string().max(160).optional(),
    datum: z.string().max(120).optional(),
    surveyorRef: z.string().max(160).optional(),
    surveySigned: z.boolean().optional(),
    bushfireOverlay: z.string().max(120).optional(),
    landslideOverlay: z.string().max(160).optional(),
    siteClass: z.string().max(160).optional(),
    maxSiteCoverPct: z.number().finite().min(1).max(100).optional(),
    eaveIncludedInSiteCover: z.boolean().optional(),
    maxBuildingHeightM: z.number().finite().min(1).max(300).optional(),
    frontSetbackMm: z.number().finite().min(0).max(100000).optional(),
    rearSetbackMm: z.number().finite().min(0).max(100000).optional(),
    sideSetbackMm: z.number().finite().min(0).max(100000).optional(),
    notes: z.string().max(4000).optional(),
  })
  .strict();

export type UpdateSiteSurveyInput = z.infer<typeof updateSiteSurveySchema>;

export function executeUpdateSiteSurvey(
  projectId: string,
  input: UpdateSiteSurveyInput,
  storage: StorageLike = defaultStorage(),
) {
  const base: SiteSurvey =
    input.loadPreset === "lot412-draft"
      ? createLot412BenchmarkDraft(projectId)
      : loadSiteSurvey(projectId, storage) ?? createEmptySiteSurvey(projectId);

  const next: SiteSurvey = {
    ...base,
    projectId,
    updatedAt: new Date().toISOString(),
    ...(input.lotPlan !== undefined ? { lotPlan: input.lotPlan.trim() } : {}),
    ...(input.address !== undefined ? { address: input.address.trim() } : {}),
    ...(input.council !== undefined ? { council: input.council.trim() } : {}),
    ...(input.datum !== undefined ? { datum: input.datum.trim() } : {}),
    ...(input.surveyorRef !== undefined ? { surveyorRef: input.surveyorRef.trim() } : {}),
    ...(input.surveySigned !== undefined ? { surveySigned: input.surveySigned } : {}),
    ...(input.bushfireOverlay !== undefined ? { bushfireOverlay: input.bushfireOverlay.trim() } : {}),
    ...(input.landslideOverlay !== undefined ? { landslideOverlay: input.landslideOverlay.trim() } : {}),
    ...(input.siteClass !== undefined ? { siteClass: input.siteClass.trim() } : {}),
    ...(input.maxSiteCoverPct !== undefined ? { maxSiteCoverPct: input.maxSiteCoverPct } : {}),
    ...(input.eaveIncludedInSiteCover !== undefined ? { eaveIncludedInSiteCover: input.eaveIncludedInSiteCover } : {}),
    ...(input.maxBuildingHeightM !== undefined ? { maxBuildingHeightM: input.maxBuildingHeightM } : {}),
    ...(input.frontSetbackMm !== undefined ? { frontSetbackMm: input.frontSetbackMm } : {}),
    ...(input.rearSetbackMm !== undefined ? { rearSetbackMm: input.rearSetbackMm } : {}),
    ...(input.sideSetbackMm !== undefined ? { sideSetbackMm: input.sideSetbackMm } : {}),
    ...(input.notes !== undefined ? { notes: input.notes } : {}),
  };

  const saved = saveSiteSurvey(projectId, next, storage);
  const poly = effectiveBoundaryPolygon(saved);
  const lotAreaM2 = Number(polygonAreaM2(poly.verticesMm).toFixed(2));
  dispatchChanged(SITE_SURVEY_CHANGED_EVENT, projectId);

  return {
    saved: true,
    projectId,
    lotPlan: saved.lotPlan,
    address: saved.address,
    council: saved.council,
    surveyorRef: saved.surveyorRef,
    surveySigned: saved.surveySigned,
    gateH1Status: saved.surveySigned ? "SIGNED" : "HOLD_UNSIGNED",
    lotAreaM2,
    maxSiteCoverPct: saved.maxSiteCoverPct,
    maxBuildingHeightM: saved.maxBuildingHeightM,
    tpzCount: saved.tpzZones.length,
    easementCount: saved.easements.length,
  };
}

// ---------------------------------------------------------------------------
// 2. create_bcf_issue
// ---------------------------------------------------------------------------
export const createBcfIssueToolSchema = z
  .object({
    expectedJobId: z.string().min(1).max(100),
    title: z.string().trim().min(1).max(255),
    description: z.string().max(4000).default(""),
    topicType: z.enum(["Issue", "Clash", "Request", "Remark"]).optional(),
    topicStatus: z.enum(["Open", "In Progress", "Resolved", "Closed"]).optional(),
    author: z.string().trim().min(1).max(120).optional(),
    comment: z.string().trim().min(1).max(4000).optional(),
  })
  .strict();

export type CreateBcfIssueToolInput = z.infer<typeof createBcfIssueToolSchema>;

export function executeCreateBcfIssue(
  projectId: string,
  input: CreateBcfIssueToolInput,
  deps: {
    storage?: StorageLike;
    design?: ArchitectProject | null;
  } = {},
) {
  const storage = deps.storage ?? defaultStorage();
  const design =
    deps.design ??
    (() => {
      const s = loadArchitectSyncPreferred(projectId);
      return !s.blocked && s.raw !== null ? s.value : emptyProject(projectId);
    })();
  const store = loadBcfIssueStore(projectId, storage);
  const available = ifcComponentsForProject(design);
  const defaultRefs = available.length > 0 ? [available[0]!] : [];

  let issue = createBcfIssue(design, {
    title: input.title,
    description: input.description,
    topicType: input.topicType ?? "Issue",
    topicStatus: input.topicStatus ?? "Open",
    createdBy: input.author ?? "X-Ray Assistant",
    componentRefs: defaultRefs,
  });

  if (input.comment) {
    issue = addBcfComment(issue, {
      author: input.author ?? "X-Ray Assistant",
      text: input.comment,
    });
  }

  const nextStore = {
    ...store,
    issues: [issue, ...store.issues],
  };
  saveBcfIssueStore(projectId, nextStore, storage);
  dispatchChanged(BCF_ISSUES_CHANGED_EVENT, projectId);

  return {
    saved: true,
    projectId,
    guid: issue.guid,
    title: issue.title,
    topicType: issue.topicType,
    topicStatus: issue.topicStatus,
    referencedParts: issue.componentRefs.length,
    totalTopics: nextStore.issues.length,
  };
}

// ---------------------------------------------------------------------------
// 3. add_priced_line
// ---------------------------------------------------------------------------
export const addPricedLineToolSchema = z
  .object({
    expectedJobId: z.string().min(1).max(100),
    description: z.string().trim().min(1).max(400),
    quantity: z.union([z.string(), z.number()]),
    unit: z.string().trim().min(1).max(40),
    rate: z.union([z.string(), z.number()]),
    taxBasis: z.enum(["exclusive", "inclusive", "unspecified"]).default("exclusive"),
    taxPercent: z.union([z.string(), z.number(), z.null()]).optional(),
    currency: z.string().regex(/^[A-Z]{3}$/).default("AUD"),
  })
  .strict();

export type AddPricedLineToolInput = z.infer<typeof addPricedLineToolSchema>;

export async function executeAddPricedLine(
  projectId: string,
  input: AddPricedLineToolInput,
  deps: {
    readSession?: (jobId: string) => PriceBookSession;
    saveSession?: (session: PriceBookSession, next: PriceBookSession["value"]) => Promise<PriceBookSession>;
    notifyChanged?: (key: string) => void;
  } = {},
) {
  const readSession = deps.readSession ?? readBrowserPriceBooks;
  const saveSession = deps.saveSession ?? savePriceBooks;
  const notify = deps.notifyChanged ?? notifyPriceBooksChanged;

  const session = readSession(projectId);
  if (session.blocked) {
    throw Error(session.error ?? "Price books are blocked pending recovery.");
  }

  const taxBasis: TypedTaxBasis = input.taxBasis;
  const taxPercentStr =
    taxBasis === "unspecified"
      ? ""
      : input.taxPercent === null || input.taxPercent === undefined
        ? ""
        : String(input.taxPercent);

  const added = await addTypedPricedLine(session.value, {
    description: input.description,
    quantity: String(input.quantity),
    unit: input.unit,
    rate: String(input.rate),
    currency: input.currency,
    taxBasis,
    taxPercent: taxPercentStr,
  });

  const saved = await saveSession(session, added.library);
  notify(priceBookKey(projectId));

  return {
    saved: true,
    projectId,
    revision: saved.value.revision,
    description: input.description,
    quantity: String(input.quantity),
    unit: input.unit,
    rate: String(input.rate),
    currency: input.currency,
    taxBasis,
    taxPercent: taxPercentStr || null,
    worksheetLines: saved.value.worksheet.length,
    message: added.message,
  };
}

// ---------------------------------------------------------------------------
// 4. update_scope_checklist
// ---------------------------------------------------------------------------
const VALID_TRADE_KEYS = new Set(SCOPE_TRADES.map((t) => t.key));

export const updateScopeChecklistToolSchema = z
  .object({
    expectedJobId: z.string().min(1).max(100),
    jobType: z.enum(["none", "house", "fitout", "fence"]).optional(),
    markNa: z
      .array(
        z
          .object({
            tradeKey: z.string().min(1).max(60),
            note: z.string().max(300).optional(),
          })
          .strict(),
      )
      .max(30)
      .optional(),
    clearNa: z.array(z.string().min(1).max(60)).max(30).optional(),
  })
  .strict();

export type UpdateScopeChecklistToolInput = z.infer<typeof updateScopeChecklistToolSchema>;

export function executeUpdateScopeChecklist(
  projectId: string,
  input: UpdateScopeChecklistToolInput,
  storage: StorageLike = defaultStorage(),
) {
  const current = loadScopeChecklistState(projectId, storage as Storage);
  const overrides = { ...current.overrides };
  const now = new Date().toISOString();

  for (const item of input.markNa ?? []) {
    if (!VALID_TRADE_KEYS.has(item.tradeKey)) {
      throw Error(`Unknown scope checklist trade key "${item.tradeKey}".`);
    }
    overrides[item.tradeKey] = {
      status: "na",
      ...(item.note?.trim() ? { note: item.note.trim() } : {}),
      updatedAt: now,
    };
  }
  for (const key of input.clearNa ?? []) {
    delete overrides[key];
  }

  const nextJobType: ScopeJobType = input.jobType ?? current.jobType;
  saveScopeChecklistState(projectId, { jobType: nextJobType, overrides }, storage as Storage);
  dispatchChanged(SCOPE_CHECKLIST_CHANGED_EVENT, projectId);

  return {
    saved: true,
    projectId,
    jobType: nextJobType,
    naCount: Object.keys(overrides).length,
    naTrades: Object.keys(overrides),
  };
}

// ---------------------------------------------------------------------------
// 5. add_project_memory_note
// ---------------------------------------------------------------------------
export const addProjectMemoryNoteToolSchema = z
  .object({
    expectedJobId: z.string().min(1).max(100),
    note: z.string().trim().min(1).max(400).optional(),
    notes: z.array(z.string().trim().min(1).max(400)).min(1).max(64).optional(),
  })
  .strict()
  .refine((v) => Boolean(v.note) || Boolean(v.notes?.length), "Provide note or notes to save.");

export type AddProjectMemoryNoteToolInput = z.infer<typeof addProjectMemoryNoteToolSchema>;

export async function executeAddProjectMemoryNote(
  projectId: string,
  input: AddProjectMemoryNoteToolInput,
  deps: {
    readProfile?: (jobId: string) => Promise<ContextProfile | null>;
    writeProfile?: (profile: ContextProfile) => Promise<ContextProfile>;
  } = {},
) {
  const readProf = deps.readProfile ?? readContextProfile;
  const writeProf = deps.writeProfile ?? writeContextProfile;

  const incoming = [
    ...(input.note ? [input.note] : []),
    ...(input.notes ?? []),
  ];
  const existing = await readProf(projectId);
  const prior = sanitiseProjectNotes(existing?.projectNotes);
  const merged = sanitiseProjectNotes([...prior, ...incoming]).slice(0, MAX_PROJECT_NOTES);
  const addedCount = merged.length - prior.length;

  const saved = await writeProf({
    jobId: projectId,
    updatedAt: new Date().toISOString(),
    notes: existing?.notes ?? [],
    ...(merged.length > 0 ? { projectNotes: merged } : {}),
  });
  dispatchChanged(PROJECT_MEMORY_CHANGED_EVENT, projectId);

  return {
    saved: true,
    projectId,
    addedCount,
    totalProjectNotes: saved.projectNotes?.length ?? 0,
    latestNote: merged[merged.length - 1] ?? null,
  };
}
