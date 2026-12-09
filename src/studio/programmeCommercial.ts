import { sha256 } from "@noble/hashes/sha2.js";

function canonicalValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => canonicalValue(item));
  }
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort()) {
      sorted[key] = canonicalValue(record[key]);
    }
    return sorted;
  }
  return value;
}

function sha256Hex(payload: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(canonicalValue(payload)));
  const digest = sha256(bytes);
  return Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
}

function assertUniqueIds(ids: readonly string[], label: string): void {
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) {
      throw new Error(`Duplicate ${label}: "${id}".`);
    }
    seen.add(id);
  }
}

// ---------------------------------------------------------------------------
// J-01: Client, site and contact records
// ---------------------------------------------------------------------------

export interface ContactRecord {
  readonly contactId: string;
  readonly name: string;
  readonly email: string;
  readonly phone: string;
  readonly company: string;
}

export interface SiteRecord {
  readonly siteId: string;
  readonly address: string;
  readonly lotPlan: string;
}

export interface ProjectContactLink {
  readonly projectId: string;
  readonly siteId: string;
  readonly contactId: string;
  readonly role: "client" | "superintendent" | "consultant";
}

export interface ResolvedProjectDirectoryEntry {
  readonly projectId: string;
  readonly role: ProjectContactLink["role"];
  readonly site: SiteRecord;
  readonly contact: ContactRecord;
}

export interface BrokenDirectoryLink {
  readonly projectId: string;
  readonly siteId: string;
  readonly contactId: string;
  readonly role: ProjectContactLink["role"];
  readonly reason: string;
}

export interface ProjectDirectoryResolution {
  readonly resolved: readonly ResolvedProjectDirectoryEntry[];
  readonly brokenLinks: readonly BrokenDirectoryLink[];
}

export function updateContactRecord(
  contacts: readonly ContactRecord[],
  contactId: string,
  patch: Partial<Pick<ContactRecord, "name" | "email" | "phone" | "company">>,
): readonly ContactRecord[] {
  assertUniqueIds(
    contacts.map((c) => c.contactId),
    "contactId",
  );
  const idx = contacts.findIndex((c) => c.contactId === contactId);
  if (idx === -1) {
    throw new Error(`Unknown contactId: "${contactId}".`);
  }
  const current = contacts[idx];
  const nextName = patch.name !== undefined ? patch.name.trim() : current.name;
  const nextEmail = patch.email !== undefined ? patch.email.trim() : current.email;
  if (!nextName || !nextEmail) {
    throw new Error("Contact name and email must be non-empty.");
  }
  const updated: ContactRecord = {
    contactId: current.contactId,
    name: nextName,
    email: nextEmail,
    phone: patch.phone !== undefined ? patch.phone.trim() : current.phone,
    company: patch.company !== undefined ? patch.company.trim() : current.company,
  };
  return contacts.map((c, i) => (i === idx ? updated : { ...c }));
}

export function resolveProjectDirectory(
  projects: readonly ProjectContactLink[],
  sites: readonly SiteRecord[],
  contacts: readonly ContactRecord[],
): ProjectDirectoryResolution {
  assertUniqueIds(
    contacts.map((c) => c.contactId),
    "contactId",
  );
  assertUniqueIds(
    sites.map((s) => s.siteId),
    "siteId",
  );

  const contactMap = new Map(contacts.map((c) => [c.contactId, c]));
  const siteMap = new Map(sites.map((s) => [s.siteId, s]));

  const resolved: ResolvedProjectDirectoryEntry[] = [];
  const brokenLinks: BrokenDirectoryLink[] = [];

  for (const link of projects) {
    const site = siteMap.get(link.siteId);
    const contact = contactMap.get(link.contactId);
    if (!site || !contact) {
      const reasons: string[] = [];
      if (!site) reasons.push(`Missing siteId "${link.siteId}"`);
      if (!contact) reasons.push(`Missing contactId "${link.contactId}"`);
      brokenLinks.push({
        projectId: link.projectId,
        siteId: link.siteId,
        contactId: link.contactId,
        role: link.role,
        reason: reasons.join("; "),
      });
      continue;
    }
    resolved.push({
      projectId: link.projectId,
      role: link.role,
      site: { ...site },
      contact: { ...contact },
    });
  }

  return { resolved, brokenLinks };
}

// ---------------------------------------------------------------------------
// J-02: Brief and requirements register
// ---------------------------------------------------------------------------

export interface BriefRequirement {
  readonly reqId: string;
  readonly statement: string;
  readonly ownerId: string;
  readonly deliverableId: string;
  readonly status: "open" | "in-review" | "verified";
}

export interface OrphanBriefRequirement {
  readonly requirement: BriefRequirement;
  readonly missingOwner: boolean;
  readonly missingDeliverable: boolean;
  readonly reason: string;
}

export interface BriefTraceabilityResult {
  readonly ok: boolean;
  readonly orphans: readonly OrphanBriefRequirement[];
  readonly matrix: readonly BriefRequirement[];
}

export function validateBriefTraceability(
  requirements: readonly BriefRequirement[],
  peopleIds: readonly string[],
  deliverableIds: readonly string[],
): BriefTraceabilityResult {
  assertUniqueIds(
    requirements.map((r) => r.reqId),
    "reqId",
  );
  const validPeople = new Set(peopleIds.map((p) => p.trim()).filter(Boolean));
  const validDeliverables = new Set(deliverableIds.map((d) => d.trim()).filter(Boolean));

  const orphans: OrphanBriefRequirement[] = [];
  const matrix: BriefRequirement[] = [];

  for (const req of requirements) {
    const owner = req.ownerId.trim();
    const deliverable = req.deliverableId.trim();
    const missingOwner = !owner || !validPeople.has(owner);
    const missingDeliverable = !deliverable || !validDeliverables.has(deliverable);
    if (missingOwner || missingDeliverable) {
      const reasons: string[] = [];
      if (missingOwner) reasons.push(`Unresolved ownerId "${req.ownerId}"`);
      if (missingDeliverable) reasons.push(`Unresolved deliverableId "${req.deliverableId}"`);
      orphans.push({
        requirement: { ...req },
        missingOwner,
        missingDeliverable,
        reason: reasons.join("; "),
      });
    } else {
      matrix.push({ ...req });
    }
  }

  return {
    ok: orphans.length === 0,
    orphans,
    matrix,
  };
}

// ---------------------------------------------------------------------------
// J-03: Scope, exclusions and assumptions
// ---------------------------------------------------------------------------

export interface ScopePackage {
  readonly scopeId: string;
  readonly revision: number;
  readonly frozen: boolean;
  readonly included: readonly string[];
  readonly exclusions: readonly string[];
  readonly assumptions: readonly string[];
  readonly digest: string;
}

function scopeCanonicalBody(
  scopeId: string,
  revision: number,
  included: readonly string[],
  exclusions: readonly string[],
  assumptions: readonly string[],
) {
  return { scopeId, revision, included, exclusions, assumptions };
}

function freezeScopePackage(
  scopeId: string,
  revision: number,
  included: readonly string[],
  exclusions: readonly string[],
  assumptions: readonly string[],
): ScopePackage {
  const incFrozen = Object.freeze([...included]);
  const excFrozen = Object.freeze([...exclusions]);
  const assumpFrozen = Object.freeze([...assumptions]);
  const digest = sha256Hex(
    scopeCanonicalBody(scopeId, revision, incFrozen, excFrozen, assumpFrozen),
  );
  return Object.freeze({
    scopeId,
    revision,
    frozen: true,
    included: incFrozen,
    exclusions: excFrozen,
    assumptions: assumpFrozen,
    digest,
  });
}

export function verifyScopeDigest(pkg: ScopePackage): boolean {
  const expected = sha256Hex(
    scopeCanonicalBody(
      pkg.scopeId,
      pkg.revision,
      pkg.included,
      pkg.exclusions,
      pkg.assumptions,
    ),
  );
  return pkg.digest === expected;
}

export function issueScopeBaseline(draft: {
  readonly scopeId: string;
  readonly included: readonly string[];
  readonly exclusions: readonly string[];
  readonly assumptions: readonly string[];
  readonly revision?: number;
}): ScopePackage {
  const scopeId = draft.scopeId.trim();
  const revision = draft.revision ?? 1;
  if (!scopeId) {
    throw new Error("scopeId must be non-empty.");
  }
  if (!Number.isInteger(revision) || revision < 1) {
    throw new Error("revision must be a positive integer.");
  }
  return freezeScopePackage(
    scopeId,
    revision,
    draft.included,
    draft.exclusions,
    draft.assumptions,
  );
}

export function mutateScopeInPlace(
  scope: ScopePackage,
  patch: Partial<Pick<ScopePackage, "included" | "exclusions" | "assumptions">>,
): { readonly ok: false; readonly error: string } | { readonly ok: true; readonly scope: ScopePackage } {
  if (scope.frozen) {
    return {
      ok: false,
      error: `Issued scope revision ${scope.revision} is immutable; create a new revision.`,
    };
  }
  return {
    ok: true,
    scope: freezeScopePackage(
      scope.scopeId,
      scope.revision,
      patch.included ?? scope.included,
      patch.exclusions ?? scope.exclusions,
      patch.assumptions ?? scope.assumptions,
    ),
  };
}

export function reviseIssuedScope(
  history: readonly ScopePackage[],
  nextIncluded: readonly string[],
  nextExclusions: readonly string[],
  nextAssumptions: readonly string[],
  reason: string,
): readonly ScopePackage[] {
  if (history.length === 0) {
    throw new Error("Cannot revise scope without an issued baseline in history.");
  }
  if (!reason.trim()) {
    throw new Error("Revision reason must be non-empty.");
  }
  for (const prev of history) {
    if (!prev.frozen || !verifyScopeDigest(prev)) {
      throw new Error(
        `Prior scope revision ${prev.revision} is not frozen or failed digest integrity.`,
      );
    }
  }
  const latest = history[history.length - 1];
  const next = freezeScopePackage(
    latest.scopeId,
    latest.revision + 1,
    nextIncluded,
    nextExclusions,
    nextAssumptions,
  );
  return [...history, next];
}

// ---------------------------------------------------------------------------
// J-04: Work breakdown and cost codes
// ---------------------------------------------------------------------------

export interface WbsNode {
  readonly code: string;
  readonly parentCode: string | null;
  readonly label: string;
}

export interface WbsTask {
  readonly taskId: string;
  readonly wbsCode: string;
  readonly costCode: string;
  readonly quantity: number;
  readonly unit: string;
  readonly unitRateCents: number;
}

export interface WbsNodeTotal {
  readonly code: string;
  readonly parentCode: string | null;
  readonly label: string;
  readonly isLeaf: boolean;
  readonly directCents: number;
  readonly rolledUpCents: number;
}

export interface WbsCostCodeTotal {
  readonly costCode: string;
  readonly totalCents: number;
  readonly taskCount: number;
}

export interface WbsTaskTotal {
  readonly taskId: string;
  readonly wbsCode: string;
  readonly costCode: string;
  readonly lineTotalCents: number;
}

export interface WbsRollupResult {
  readonly wbsTotals: readonly WbsNodeTotal[];
  readonly costCodeTotals: readonly WbsCostCodeTotal[];
  readonly taskTotals: readonly WbsTaskTotal[];
  readonly grandTotalCents: number;
  readonly duplicateTaskCount: 0;
}

export function rollupWbsAndCostCodes(
  nodes: readonly WbsNode[],
  tasks: readonly WbsTask[],
): WbsRollupResult {
  const nodeMap = new Map<string, WbsNode>();
  for (const node of nodes) {
    if (!node.code.trim() || !node.label.trim()) {
      throw new Error("WBS node requires non-empty code and label.");
    }
    if (nodeMap.has(node.code)) {
      throw new Error(`Duplicate WBS node code: "${node.code}".`);
    }
    nodeMap.set(node.code, node);
  }

  const childrenMap = new Map<string, string[]>();
  for (const node of nodes) {
    childrenMap.set(node.code, []);
  }
  for (const node of nodes) {
    if (node.parentCode !== null) {
      if (!nodeMap.has(node.parentCode)) {
        throw new Error(
          `Orphan WBS node "${node.code}" references missing parentCode "${node.parentCode}".`,
        );
      }
      childrenMap.get(node.parentCode)!.push(node.code);
    }
  }

  // Detect cycles via DFS 3-color marking
  const color = new Map<string, 0 | 1 | 2>();
  for (const node of nodes) color.set(node.code, 0);
  const visit = (code: string) => {
    const c = color.get(code);
    if (c === 1) throw new Error(`Cycle detected in WBS hierarchy at "${code}".`);
    if (c === 2) return;
    color.set(code, 1);
    for (const child of childrenMap.get(code) ?? []) {
      visit(child);
    }
    color.set(code, 2);
  };
  for (const node of nodes) visit(node.code);

  const taskIds = new Set<string>();
  const directCentsMap = new Map<string, number>();
  for (const node of nodes) directCentsMap.set(node.code, 0);

  const costCodeMap = new Map<string, { totalCents: number; taskCount: number }>();
  const taskTotals: WbsTaskTotal[] = [];
  let grandTotalCents = 0;

  for (const task of tasks) {
    if (!task.taskId.trim()) {
      throw new Error("WBS task requires non-empty taskId.");
    }
    if (taskIds.has(task.taskId)) {
      throw new Error(`Duplicate taskId: "${task.taskId}".`);
    }
    taskIds.add(task.taskId);

    if (!nodeMap.has(task.wbsCode)) {
      throw new Error(`Task "${task.taskId}" references unknown wbsCode "${task.wbsCode}".`);
    }
    const isLeaf = (childrenMap.get(task.wbsCode)?.length ?? 0) === 0;
    if (!isLeaf) {
      throw new Error(
        `Task "${task.taskId}" cannot be assigned to non-leaf WBS node "${task.wbsCode}".`,
      );
    }
    if (!task.costCode.trim() || !task.unit.trim()) {
      throw new Error(`Task "${task.taskId}" requires non-empty costCode and unit.`);
    }
    if (!Number.isFinite(task.quantity) || task.quantity < 0) {
      throw new Error(`Task "${task.taskId}" quantity must be finite and >= 0.`);
    }
    if (!Number.isSafeInteger(task.unitRateCents) || task.unitRateCents < 0) {
      throw new Error(`Task "${task.taskId}" unitRateCents must be a non-negative safe integer.`);
    }

    const lineTotalCents = Math.round(task.quantity * task.unitRateCents);
    directCentsMap.set(
      task.wbsCode,
      (directCentsMap.get(task.wbsCode) ?? 0) + lineTotalCents,
    );
    grandTotalCents += lineTotalCents;

    const cc = costCodeMap.get(task.costCode) ?? { totalCents: 0, taskCount: 0 };
    cc.totalCents += lineTotalCents;
    cc.taskCount += 1;
    costCodeMap.set(task.costCode, cc);

    taskTotals.push({
      taskId: task.taskId,
      wbsCode: task.wbsCode,
      costCode: task.costCode,
      lineTotalCents,
    });
  }

  const rolledUpMap = new Map<string, number>();
  const computeRollup = (code: string): number => {
    const cached = rolledUpMap.get(code);
    if (cached !== undefined) return cached;
    let sum = directCentsMap.get(code) ?? 0;
    for (const child of childrenMap.get(code) ?? []) {
      sum += computeRollup(child);
    }
    rolledUpMap.set(code, sum);
    return sum;
  };
  for (const node of nodes) computeRollup(node.code);

  const wbsTotals: WbsNodeTotal[] = nodes.map((node) => ({
    code: node.code,
    parentCode: node.parentCode,
    label: node.label,
    isLeaf: (childrenMap.get(node.code)?.length ?? 0) === 0,
    directCents: directCentsMap.get(node.code) ?? 0,
    rolledUpCents: rolledUpMap.get(node.code) ?? 0,
  }));

  const costCodeTotals: WbsCostCodeTotal[] = Array.from(costCodeMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([costCode, agg]) => ({
      costCode,
      totalCents: agg.totalCents,
      taskCount: agg.taskCount,
    }));

  const rootSum = wbsTotals
    .filter((n) => n.parentCode === null)
    .reduce((s, n) => s + n.rolledUpCents, 0);
  const costCodeSum = costCodeTotals.reduce((s, c) => s + c.totalCents, 0);
  if (rootSum !== grandTotalCents || costCodeSum !== grandTotalCents) {
    throw new Error("WBS rollup conservation mismatch.");
  }

  return {
    wbsTotals,
    costCodeTotals,
    taskTotals,
    grandTotalCents,
    duplicateTaskCount: 0,
  };
}

// ---------------------------------------------------------------------------
// J-05: Programme and dependencies
// ---------------------------------------------------------------------------

export interface TaskDependency {
  readonly predecessorId: string;
  readonly type: "FS" | "SS";
  readonly lagDays?: number;
}

export interface ProgrammeTaskInput {
  readonly taskId: string;
  readonly label: string;
  readonly durationDays: number;
  readonly dependencies: readonly TaskDependency[];
  readonly fixedStartDay?: number;
  readonly deadlineDay?: number;
}

export interface ScheduledProgrammeTask {
  readonly taskId: string;
  readonly label: string;
  readonly durationDays: number;
  readonly earlyStartDay: number;
  readonly earlyFinishDay: number;
  readonly lateStartDay: number;
  readonly lateFinishDay: number;
  readonly totalFloatDays: number;
  readonly isCritical: boolean;
}

export type ProgrammeConflict =
  | { readonly kind: "cycle"; readonly taskIds: readonly string[] }
  | { readonly kind: "constraint-conflict"; readonly taskId: string; readonly message: string }
  | { readonly kind: "deadline-conflict"; readonly taskId: string; readonly overDays: number };

export type ProgrammeScheduleResult =
  | {
      readonly ok: false;
      readonly projectDurationDays: 0;
      readonly criticalPathIds: readonly string[];
      readonly scheduledTasks: readonly [];
      readonly tasks: readonly [];
      readonly conflicts: readonly ProgrammeConflict[];
    }
  | {
      readonly ok: true;
      readonly projectDurationDays: number;
      readonly criticalPathIds: readonly string[];
      readonly scheduledTasks: readonly ScheduledProgrammeTask[];
      readonly tasks: readonly ScheduledProgrammeTask[];
      readonly conflicts: readonly ProgrammeConflict[];
    };

export function calculateProgrammeSchedule(
  tasks: readonly ProgrammeTaskInput[],
): ProgrammeScheduleResult {
  const taskMap = new Map<string, ProgrammeTaskInput>();
  for (const t of tasks) {
    if (!t.taskId.trim()) throw new Error("Programme task requires non-empty taskId.");
    if (taskMap.has(t.taskId)) throw new Error(`Duplicate taskId: "${t.taskId}".`);
    if (!Number.isInteger(t.durationDays) || t.durationDays < 1) {
      throw new Error(`Task "${t.taskId}" durationDays must be an integer >= 1.`);
    }
    if (t.fixedStartDay !== undefined && !Number.isInteger(t.fixedStartDay)) {
      throw new Error(`Task "${t.taskId}" fixedStartDay must be an integer.`);
    }
    if (t.deadlineDay !== undefined && !Number.isInteger(t.deadlineDay)) {
      throw new Error(`Task "${t.taskId}" deadlineDay must be an integer.`);
    }
    taskMap.set(t.taskId, t);
  }

  const inDegree = new Map<string, number>();
  const successors = new Map<string, Array<{ succId: string; dep: TaskDependency }>>();
  for (const t of tasks) {
    inDegree.set(t.taskId, 0);
    successors.set(t.taskId, []);
  }

  for (const t of tasks) {
    for (const dep of t.dependencies) {
      if (!taskMap.has(dep.predecessorId)) {
        throw new Error(
          `Task "${t.taskId}" references unknown predecessorId "${dep.predecessorId}".`,
        );
      }
      if (dep.lagDays !== undefined && !Number.isInteger(dep.lagDays)) {
        throw new Error(`Task "${t.taskId}" lagDays must be an integer.`);
      }
      inDegree.set(t.taskId, (inDegree.get(t.taskId) ?? 0) + 1);
      successors.get(dep.predecessorId)!.push({ succId: t.taskId, dep });
    }
  }

  const queue: string[] = [];
  for (const t of tasks) {
    if ((inDegree.get(t.taskId) ?? 0) === 0) queue.push(t.taskId);
  }

  const topoOrder: string[] = [];
  while (queue.length > 0) {
    const id = queue.shift()!;
    topoOrder.push(id);
    for (const { succId } of successors.get(id) ?? []) {
      const nextDeg = (inDegree.get(succId) ?? 0) - 1;
      inDegree.set(succId, nextDeg);
      if (nextDeg === 0) queue.push(succId);
    }
  }

  if (topoOrder.length < tasks.length) {
    const visited = new Set(topoOrder);
    const cycleIds = tasks.filter((t) => !visited.has(t.taskId)).map((t) => t.taskId);
    return {
      ok: false,
      projectDurationDays: 0,
      criticalPathIds: [],
      scheduledTasks: [],
      tasks: [],
      conflicts: [{ kind: "cycle", taskIds: cycleIds }],
    };
  }

  const earlyStart = new Map<string, number>();
  const earlyFinish = new Map<string, number>();
  const conflicts: ProgrammeConflict[] = [];

  for (const id of topoOrder) {
    const t = taskMap.get(id)!;
    let depEarlyStart = 0;
    if (t.dependencies.length > 0) {
      depEarlyStart = Math.max(
        ...t.dependencies.map((dep) => {
          const lag = dep.lagDays ?? 0;
          return dep.type === "FS"
            ? (earlyFinish.get(dep.predecessorId) ?? 0) + lag
            : (earlyStart.get(dep.predecessorId) ?? 0) + lag;
        }),
      );
    }
    if (t.fixedStartDay !== undefined && t.fixedStartDay < depEarlyStart) {
      conflicts.push({
        kind: "constraint-conflict",
        taskId: t.taskId,
        message: `Fixed start day ${t.fixedStartDay} precedes predecessor-driven earliest start day ${depEarlyStart}.`,
      });
    }
    const es = Math.max(0, depEarlyStart, t.fixedStartDay ?? 0);
    const ef = es + t.durationDays;
    earlyStart.set(id, es);
    earlyFinish.set(id, ef);
  }

  const projectDurationDays =
    topoOrder.length > 0 ? Math.max(...topoOrder.map((id) => earlyFinish.get(id)!)) : 0;

  const lateStart = new Map<string, number>();
  const lateFinish = new Map<string, number>();

  for (let i = topoOrder.length - 1; i >= 0; i--) {
    const id = topoOrder[i];
    const t = taskMap.get(id)!;
    const succs = successors.get(id) ?? [];
    let lf = projectDurationDays;
    for (const { succId, dep } of succs) {
      const lag = dep.lagDays ?? 0;
      const succLs = lateStart.get(succId)!;
      const bound =
        dep.type === "FS" ? succLs - lag : succLs - lag + t.durationDays;
      if (bound < lf) lf = bound;
    }
    const ls = lf - t.durationDays;
    lateFinish.set(id, lf);
    lateStart.set(id, ls);

    if (t.deadlineDay !== undefined && earlyFinish.get(id)! > t.deadlineDay) {
      conflicts.push({
        kind: "deadline-conflict",
        taskId: id,
        overDays: earlyFinish.get(id)! - t.deadlineDay,
      });
    }
  }

  const byId = new Map<string, ScheduledProgrammeTask>();
  for (const id of topoOrder) {
    const t = taskMap.get(id)!;
    const es = earlyStart.get(id)!;
    const ef = earlyFinish.get(id)!;
    const ls = lateStart.get(id)!;
    const lf = lateFinish.get(id)!;
    const totalFloatDays = ls - es;
    byId.set(id, {
      taskId: t.taskId,
      label: t.label,
      durationDays: t.durationDays,
      earlyStartDay: es,
      earlyFinishDay: ef,
      lateStartDay: ls,
      lateFinishDay: lf,
      totalFloatDays,
      isCritical: totalFloatDays === 0,
    });
  }

  const scheduledTasks = tasks.map((t) => byId.get(t.taskId)!);
  const criticalPathIds = topoOrder.filter((id) => byId.get(id)!.isCritical);

  return {
    ok: true,
    projectDurationDays,
    criticalPathIds,
    scheduledTasks,
    tasks: scheduledTasks,
    conflicts,
  };
}

// ---------------------------------------------------------------------------
// J-06: Design deliverables and milestones
// ---------------------------------------------------------------------------

export interface DeliverableItem {
  readonly deliverableId: string;
  readonly title: string;
  readonly ownerId: string;
  readonly dueDay: number;
  readonly status: "not-started" | "in-progress" | "submitted" | "approved";
}

export interface AuditedDeliverable extends DeliverableItem {
  readonly overdue: boolean;
  readonly daysOverdue: number;
}

export interface DeliverablesAuditReport {
  readonly currentDay: number;
  readonly audited: readonly AuditedDeliverable[];
  readonly overdueList: readonly AuditedDeliverable[];
  readonly overdueCount: number;
}

export function updateDeliverable(
  deliverables: readonly DeliverableItem[],
  deliverableId: string,
  patch: Partial<Pick<DeliverableItem, "title" | "ownerId" | "dueDay" | "status">>,
): readonly DeliverableItem[] {
  assertUniqueIds(
    deliverables.map((d) => d.deliverableId),
    "deliverableId",
  );
  const idx = deliverables.findIndex((d) => d.deliverableId === deliverableId);
  if (idx === -1) {
    throw new Error(`Unknown deliverableId: "${deliverableId}".`);
  }
  const current = deliverables[idx];
  const nextOwner = patch.ownerId !== undefined ? patch.ownerId.trim() : current.ownerId.trim();
  const nextTitle = patch.title !== undefined ? patch.title.trim() : current.title.trim();
  const nextDueDay = patch.dueDay ?? current.dueDay;
  if (!nextOwner) {
    throw new Error(`Deliverable "${deliverableId}" cannot have an empty ownerId.`);
  }
  if (!nextTitle) {
    throw new Error(`Deliverable "${deliverableId}" cannot have an empty title.`);
  }
  if (!Number.isFinite(nextDueDay)) {
    throw new Error(`Deliverable "${deliverableId}" dueDay must be finite.`);
  }
  const updated: DeliverableItem = {
    deliverableId: current.deliverableId,
    title: nextTitle,
    ownerId: nextOwner,
    dueDay: nextDueDay,
    status: patch.status ?? current.status,
  };
  return deliverables.map((d, i) => (i === idx ? updated : { ...d }));
}

export function auditDeliverablesAtDay(
  deliverables: readonly DeliverableItem[],
  currentDay: number,
): DeliverablesAuditReport {
  if (!Number.isFinite(currentDay)) {
    throw new Error("currentDay must be a finite number.");
  }
  assertUniqueIds(
    deliverables.map((d) => d.deliverableId),
    "deliverableId",
  );
  const audited: AuditedDeliverable[] = [];
  for (const d of deliverables) {
    if (!d.ownerId.trim()) {
      throw new Error(`Deliverable "${d.deliverableId}" is missing a responsible ownerId.`);
    }
    const overdue =
      d.status !== "approved" && d.status !== "submitted" && currentDay > d.dueDay;
    const daysOverdue = overdue ? currentDay - d.dueDay : 0;
    audited.push({
      ...d,
      overdue,
      daysOverdue,
    });
  }
  const overdueList = audited
    .filter((d) => d.overdue)
    .sort(
      (a, b) =>
        b.daysOverdue - a.daysOverdue ||
        a.dueDay - b.dueDay ||
        a.deliverableId.localeCompare(b.deliverableId),
    );
  return {
    currentDay,
    audited,
    overdueList,
    overdueCount: overdueList.length,
  };
}

// ---------------------------------------------------------------------------
// J-07: Resources and capacity
// ---------------------------------------------------------------------------

export interface ResourceCapacity {
  readonly resourceId: string;
  readonly name: string;
  readonly kind: "person" | "equipment";
  readonly maxUnitsPerDay: number;
}

export interface ResourceAssignment {
  readonly taskId: string;
  readonly resourceId: string;
  readonly startDay: number;
  readonly endDayExclusive: number;
  readonly unitsPerDay: number;
}

export interface ResourceOverallocation {
  readonly resourceId: string;
  readonly name: string;
  readonly kind: ResourceCapacity["kind"];
  readonly startDay: number;
  readonly endDayExclusive: number;
  readonly allocatedUnits: number;
  readonly maxUnitsPerDay: number;
  readonly excessUnits: number;
}

export interface ResourceCapacityAnalysis {
  readonly ok: boolean;
  readonly overallocations: readonly ResourceOverallocation[];
}

export function analyzeResourceCapacity(
  resources: readonly ResourceCapacity[],
  assignments: readonly ResourceAssignment[],
): ResourceCapacityAnalysis {
  const resourceMap = new Map<string, ResourceCapacity>();
  for (const res of resources) {
    if (resourceMap.has(res.resourceId)) {
      throw new Error(`Duplicate resourceId: "${res.resourceId}".`);
    }
    if (!Number.isFinite(res.maxUnitsPerDay) || res.maxUnitsPerDay <= 0) {
      throw new Error(`Resource "${res.resourceId}" maxUnitsPerDay must be > 0.`);
    }
    resourceMap.set(res.resourceId, res);
  }

  const eventsByResource = new Map<string, Array<{ day: number; delta: number }>>();
  for (const a of assignments) {
    if (!resourceMap.has(a.resourceId)) {
      throw new Error(`Assignment "${a.taskId}" references unknown resourceId "${a.resourceId}".`);
    }
    if (
      !Number.isFinite(a.startDay) ||
      !Number.isFinite(a.endDayExclusive) ||
      !Number.isFinite(a.unitsPerDay)
    ) {
      throw new Error(`Assignment "${a.taskId}" contains non-finite numbers.`);
    }
    if (a.endDayExclusive <= a.startDay) {
      throw new Error(`Assignment "${a.taskId}" requires endDayExclusive > startDay.`);
    }
    if (a.unitsPerDay <= 0) {
      throw new Error(`Assignment "${a.taskId}" requires unitsPerDay > 0.`);
    }
    const list = eventsByResource.get(a.resourceId) ?? [];
    list.push({ day: a.startDay, delta: a.unitsPerDay });
    list.push({ day: a.endDayExclusive, delta: -a.unitsPerDay });
    eventsByResource.set(a.resourceId, list);
  }

  const overallocations: ResourceOverallocation[] = [];

  for (const [resourceId, events] of eventsByResource.entries()) {
    const res = resourceMap.get(resourceId)!;
    // Sort by timestamp; process -delta before +delta at equal day
    events.sort((a, b) => (a.day !== b.day ? a.day - b.day : a.delta - b.delta));

    let allocated = 0;
    let i = 0;
    while (i < events.length) {
      const currentDay = events[i].day;
      while (i < events.length && events[i].day === currentDay) {
        allocated += events[i].delta;
        i++;
      }
      if (i < events.length) {
        const nextDay = events[i].day;
        if (nextDay > currentDay && allocated - res.maxUnitsPerDay > 1e-9) {
          overallocations.push({
            resourceId: res.resourceId,
            name: res.name,
            kind: res.kind,
            startDay: currentDay,
            endDayExclusive: nextDay,
            allocatedUnits: Math.round(allocated * 1e6) / 1e6,
            maxUnitsPerDay: res.maxUnitsPerDay,
            excessUnits: Math.round((allocated - res.maxUnitsPerDay) * 1e6) / 1e6,
          });
        }
      }
    }
  }

  return {
    ok: overallocations.length === 0,
    overallocations,
  };
}

// ---------------------------------------------------------------------------
// J-08: Contracts and commitments
// ---------------------------------------------------------------------------

export interface SupplierCommitment {
  readonly poId: string;
  readonly supplier: string;
  readonly status: "draft" | "committed" | "cancelled";
  readonly amountCents: number;
}

export interface ContractReconciliation {
  readonly contractId: string;
  readonly approvedBaseCents: number;
  readonly approvedVariationsCents: number;
  readonly authorizedScopeCents: number;
  readonly committedCents: number;
  readonly remainingCents: number;
  readonly overCommitted: boolean;
  readonly committedOrders: readonly SupplierCommitment[];
  readonly excludedOrders: readonly SupplierCommitment[];
}

export function reconcileContractCommitments(
  contractId: string,
  approvedBaseCents: number,
  approvedVariationsCents: number,
  orders: readonly SupplierCommitment[],
): ContractReconciliation {
  if (!contractId.trim()) throw new Error("contractId must be non-empty.");
  if (!Number.isSafeInteger(approvedBaseCents) || approvedBaseCents < 0) {
    throw new Error("approvedBaseCents must be a non-negative safe integer.");
  }
  if (!Number.isSafeInteger(approvedVariationsCents)) {
    throw new Error("approvedVariationsCents must be a safe integer.");
  }
  assertUniqueIds(
    orders.map((o) => o.poId),
    "poId",
  );

  const committedOrders: SupplierCommitment[] = [];
  const excludedOrders: SupplierCommitment[] = [];
  let committedCents = 0;

  for (const order of orders) {
    if (!Number.isSafeInteger(order.amountCents) || order.amountCents < 0) {
      throw new Error(`PO "${order.poId}" amountCents must be a non-negative safe integer.`);
    }
    if (order.status === "committed") {
      committedOrders.push({ ...order });
      committedCents += order.amountCents;
    } else {
      excludedOrders.push({ ...order });
    }
  }

  const authorizedScopeCents = approvedBaseCents + approvedVariationsCents;
  const remainingCents = authorizedScopeCents - committedCents;
  const overCommitted = committedCents > authorizedScopeCents;

  return {
    contractId,
    approvedBaseCents,
    approvedVariationsCents,
    authorizedScopeCents,
    committedCents,
    remainingCents,
    overCommitted,
    committedOrders,
    excludedOrders,
  };
}

// ---------------------------------------------------------------------------
// J-10: Procurement schedule
// ---------------------------------------------------------------------------

export interface ProcurementScheduleLine {
  readonly itemId: string;
  readonly description: string;
  readonly requiredOnSiteDay: number;
  readonly leadTimeDays: number;
  readonly orderStatus: "not-ordered" | "ordered" | "dispatched" | "received";
  readonly orderedDay: number | null;
}

export interface ReconciledProcurementLine extends ProcurementScheduleLine {
  readonly latestOrderByDay: number;
  readonly projectedArrivalDay: number;
  readonly scheduleSlackDays: number;
  readonly statusFlag: "on-track" | "late-to-order" | "delivery-slippage";
}

export interface ProcurementScheduleReport {
  readonly currentDay: number;
  readonly lines: readonly ReconciledProcurementLine[];
  readonly lateToOrderCount: number;
  readonly deliverySlippageCount: number;
  readonly onTrackCount: number;
}

export function reconcileProcurementSchedule(
  lines: readonly ProcurementScheduleLine[],
  currentDay: number,
): ProcurementScheduleReport {
  if (!Number.isFinite(currentDay)) throw new Error("currentDay must be finite.");
  assertUniqueIds(
    lines.map((l) => l.itemId),
    "itemId",
  );

  const reconciled: ReconciledProcurementLine[] = [];
  let lateToOrderCount = 0;
  let deliverySlippageCount = 0;
  let onTrackCount = 0;

  for (const line of lines) {
    if (!Number.isFinite(line.requiredOnSiteDay) || !Number.isFinite(line.leadTimeDays)) {
      throw new Error(`Procurement line "${line.itemId}" has non-finite day or lead time.`);
    }
    if (line.leadTimeDays < 0) {
      throw new Error(`Procurement line "${line.itemId}" leadTimeDays cannot be negative.`);
    }
    if (line.orderedDay !== null && !Number.isFinite(line.orderedDay)) {
      throw new Error(`Procurement line "${line.itemId}" orderedDay must be finite or null.`);
    }
    if (
      (line.orderStatus === "ordered" || line.orderStatus === "dispatched") &&
      line.orderedDay === null
    ) {
      throw new Error(
        `Procurement line "${line.itemId}" with status "${line.orderStatus}" requires orderedDay.`,
      );
    }
    if (line.orderStatus === "not-ordered" && line.orderedDay !== null) {
      throw new Error(
        `Procurement line "${line.itemId}" with status "not-ordered" cannot carry orderedDay.`,
      );
    }

    const latestOrderByDay = line.requiredOnSiteDay - line.leadTimeDays;
    const projectedArrivalDay =
      line.orderStatus === "received"
        ? line.requiredOnSiteDay
        : line.orderedDay !== null
          ? line.orderedDay + line.leadTimeDays
          : currentDay + line.leadTimeDays;

    let statusFlag: ReconciledProcurementLine["statusFlag"];
    if (line.orderStatus === "received") {
      statusFlag = "on-track";
    } else if (line.orderStatus === "not-ordered" && currentDay > latestOrderByDay) {
      statusFlag = "late-to-order";
    } else if (projectedArrivalDay > line.requiredOnSiteDay) {
      statusFlag = "delivery-slippage";
    } else {
      statusFlag = "on-track";
    }

    if (statusFlag === "late-to-order") lateToOrderCount += 1;
    else if (statusFlag === "delivery-slippage") deliverySlippageCount += 1;
    else onTrackCount += 1;

    reconciled.push({
      ...line,
      latestOrderByDay,
      projectedArrivalDay,
      scheduleSlackDays: line.requiredOnSiteDay - projectedArrivalDay,
      statusFlag,
    });
  }

  return {
    currentDay,
    lines: reconciled,
    lateToOrderCount,
    deliverySlippageCount,
    onTrackCount,
  };
}

// ---------------------------------------------------------------------------
// J-11: Meeting decisions and actions
// ---------------------------------------------------------------------------

export interface MeetingDecision {
  readonly decisionId: string;
  readonly meetingRef: string;
  readonly summary: string;
  readonly documentId: string;
  readonly documentRevision: string;
  readonly followUpOwnerId: string;
  readonly dueDay: number;
  readonly status: "open" | "done";
}

export function registerMeetingDecision(
  existing: readonly MeetingDecision[],
  decision: MeetingDecision,
  validDocumentIds: readonly string[],
): readonly MeetingDecision[] {
  if (!decision.decisionId.trim() || !decision.meetingRef.trim() || !decision.summary.trim()) {
    throw new Error("Decision requires non-empty decisionId, meetingRef, and summary.");
  }
  if (existing.some((d) => d.decisionId === decision.decisionId)) {
    throw new Error(`Duplicate decisionId: "${decision.decisionId}".`);
  }
  const docId = decision.documentId.trim();
  const validDocs = new Set(validDocumentIds.map((d) => d.trim()).filter(Boolean));
  if (!docId || !validDocs.has(docId)) {
    throw new Error(`Unknown or empty documentId: "${decision.documentId}".`);
  }
  if (!decision.documentRevision.trim()) {
    throw new Error("documentRevision must be non-empty.");
  }
  if (!decision.followUpOwnerId.trim()) {
    throw new Error("followUpOwnerId must be non-empty.");
  }
  if (!Number.isFinite(decision.dueDay)) {
    throw new Error("dueDay must be finite.");
  }
  return [...existing, { ...decision }];
}

// ---------------------------------------------------------------------------
// J-12: Progress payment evidence
// ---------------------------------------------------------------------------

export interface ApprovedMeasurement {
  readonly measurementId: string;
  readonly description: string;
  readonly unit: string;
  readonly approvedQty: number;
  readonly rateCents: number;
  readonly approvalState: "approved" | "unverified";
}

export interface ClaimEvidenceLine {
  readonly claimNumber: number;
  readonly periodEnd: string;
  readonly measurementId: string;
  readonly claimedQty: number;
}

export interface ReconciledClaimEvidenceLine extends ClaimEvidenceLine {
  readonly description: string;
  readonly unit: string;
  readonly rateCents: number;
  readonly lineAmountCents: number;
  readonly approvedQty: number;
}

export interface ProgressClaimEvidenceResult {
  readonly ok: true;
  readonly lines: readonly ReconciledClaimEvidenceLine[];
  readonly totalClaimCents: number;
  readonly cumulativeByMeasurement: Readonly<Record<string, number>>;
}

export function reconcileProgressClaimEvidence(
  measurements: readonly ApprovedMeasurement[],
  claimLines: readonly ClaimEvidenceLine[],
): ProgressClaimEvidenceResult {
  const measMap = new Map<string, ApprovedMeasurement>();
  for (const m of measurements) {
    if (measMap.has(m.measurementId)) {
      throw new Error(`Duplicate measurementId: "${m.measurementId}".`);
    }
    if (!Number.isFinite(m.approvedQty) || m.approvedQty < 0) {
      throw new Error(`Measurement "${m.measurementId}" approvedQty must be finite >= 0.`);
    }
    if (!Number.isSafeInteger(m.rateCents) || m.rateCents < 0) {
      throw new Error(`Measurement "${m.measurementId}" rateCents must be non-negative integer.`);
    }
    measMap.set(m.measurementId, m);
  }

  const seenPairs = new Set<string>();
  const cumulativeByMeasurement: Record<string, number> = {};
  const lines: ReconciledClaimEvidenceLine[] = [];
  let totalClaimCents = 0;

  for (const line of claimLines) {
    if (!Number.isInteger(line.claimNumber) || line.claimNumber <= 0) {
      throw new Error("claimNumber must be a positive integer.");
    }
    if (!line.periodEnd.trim()) {
      throw new Error(`Claim #${line.claimNumber} requires a non-empty periodEnd.`);
    }
    const pairKey = `${line.claimNumber}::${line.measurementId}`;
    if (seenPairs.has(pairKey)) {
      throw new Error(
        `Duplicate (claimNumber, measurementId) pair: (${line.claimNumber}, "${line.measurementId}").`,
      );
    }
    seenPairs.add(pairKey);

    const meas = measMap.get(line.measurementId);
    if (!meas) {
      throw new Error(`Claim references unknown measurementId "${line.measurementId}".`);
    }
    if (meas.approvalState !== "approved") {
      throw new Error(
        `Measurement "${line.measurementId}" is "${meas.approvalState}" and cannot be claimed.`,
      );
    }
    if (!Number.isFinite(line.claimedQty) || line.claimedQty <= 0) {
      throw new Error(`Claim line for "${line.measurementId}" requires claimedQty > 0.`);
    }

    const nextCum = (cumulativeByMeasurement[line.measurementId] ?? 0) + line.claimedQty;
    if (nextCum - meas.approvedQty > 1e-9) {
      throw new Error(
        `Cumulative claimed quantity (${nextCum}) exceeds approved quantity (${meas.approvedQty}) for "${line.measurementId}".`,
      );
    }
    cumulativeByMeasurement[line.measurementId] = nextCum;

    const lineAmountCents = Math.round(line.claimedQty * meas.rateCents);
    totalClaimCents += lineAmountCents;
    lines.push({
      ...line,
      description: meas.description,
      unit: meas.unit,
      rateCents: meas.rateCents,
      lineAmountCents,
      approvedQty: meas.approvedQty,
    });
  }

  return {
    ok: true,
    lines,
    totalClaimCents,
    cumulativeByMeasurement,
  };
}

// ---------------------------------------------------------------------------
// J-13: Portfolio search and reporting
// ---------------------------------------------------------------------------

export interface PortfolioProject {
  readonly jobId: string;
  readonly name: string;
  readonly client: string;
  readonly budgetCents: number;
  readonly permittedUsers: readonly string[];
}

export interface PortfolioSearchResult {
  readonly projects: readonly PortfolioProject[];
  readonly count: number;
  readonly totalBudgetCents: number;
}

export function searchPermittedPortfolio(
  projects: readonly PortfolioProject[],
  userId: string,
  query = "",
): PortfolioSearchResult {
  const actor = userId.trim();
  if (!actor) {
    return { projects: [], count: 0, totalBudgetCents: 0 };
  }
  const q = query.trim().toLowerCase();
  const permitted = projects.filter((p) =>
    p.permittedUsers.some((u) => u.trim() === actor),
  );
  const matched = q
    ? permitted.filter(
        (p) =>
          p.name.toLowerCase().includes(q) || p.client.toLowerCase().includes(q),
      )
    : permitted;

  const totalBudgetCents = matched.reduce((sum, p) => sum + p.budgetCents, 0);
  return {
    projects: matched,
    count: matched.length,
    totalBudgetCents,
  };
}

// ---------------------------------------------------------------------------
// J-14: Closeout and lessons learned
// ---------------------------------------------------------------------------

export const CLOSEOUT_ARCHIVE_STORAGE_KEY = "xray.closeout-archive.v1";

export interface CloseoutIssue {
  readonly issueId: string;
  readonly title: string;
  readonly resolution: string;
  readonly closedOn: string;
}

export interface CloseoutPackage {
  readonly projectId: string;
  readonly projectName: string;
  readonly state: "active" | "archived";
  readonly lessonsLearned: readonly string[];
  readonly issueHistory: readonly CloseoutIssue[];
  readonly archiveDigest: string | null;
}

function closeoutPayload(pkg: CloseoutPackage) {
  return {
    projectId: pkg.projectId,
    projectName: pkg.projectName,
    lessonsLearned: pkg.lessonsLearned,
    issueHistory: pkg.issueHistory.map((i) => ({
      issueId: i.issueId,
      title: i.title,
      resolution: i.resolution,
      closedOn: i.closedOn,
    })),
  };
}

export function archiveCloseoutRecord(pkg: CloseoutPackage): CloseoutPackage {
  if (pkg.state === "archived") {
    throw new Error(`Closeout package "${pkg.projectId}" is already archived.`);
  }
  if (!pkg.projectId.trim() || !pkg.projectName.trim()) {
    throw new Error("Closeout package requires non-empty projectId and projectName.");
  }
  if (
    pkg.lessonsLearned.length === 0 ||
    pkg.lessonsLearned.some((lesson) => !lesson.trim())
  ) {
    throw new Error("Closeout archive requires at least one non-empty lesson learned.");
  }
  for (const issue of pkg.issueHistory) {
    if (
      !issue.issueId.trim() ||
      !issue.title.trim() ||
      !issue.resolution.trim() ||
      !issue.closedOn.trim()
    ) {
      throw new Error(
        `Issue "${issue.issueId || "(blank)"}" is incomplete; archive blocked.`,
      );
    }
  }
  const clonedLessons = [...pkg.lessonsLearned];
  const clonedIssues = pkg.issueHistory.map((i) => ({ ...i }));
  const archiveDigest = sha256Hex(closeoutPayload(pkg));
  return {
    projectId: pkg.projectId,
    projectName: pkg.projectName,
    state: "archived",
    lessonsLearned: clonedLessons,
    issueHistory: clonedIssues,
    archiveDigest,
  };
}

export function reopenCloseoutRecord(archived: CloseoutPackage): CloseoutPackage {
  if (archived.state !== "archived") {
    throw new Error(`Closeout package "${archived.projectId}" is not archived.`);
  }
  if (!archived.archiveDigest) {
    throw new Error("Archived closeout package is missing archiveDigest.");
  }
  const expectedDigest = sha256Hex(closeoutPayload(archived));
  if (archived.archiveDigest !== expectedDigest) {
    throw new Error("Archive digest mismatch; closeout record integrity verification failed.");
  }
  return {
    projectId: archived.projectId,
    projectName: archived.projectName,
    state: "active",
    lessonsLearned: [...archived.lessonsLearned],
    issueHistory: archived.issueHistory.map((i) => ({ ...i })),
    archiveDigest: archived.archiveDigest,
  };
}

export function loadCloseoutArchive(fallback: CloseoutPackage): CloseoutPackage {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(CLOSEOUT_ARCHIVE_STORAGE_KEY);
    if (!raw) return fallback;
    return JSON.parse(raw) as CloseoutPackage;
  } catch {
    return fallback;
  }
}

export function saveCloseoutArchive(pkg: CloseoutPackage): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CLOSEOUT_ARCHIVE_STORAGE_KEY, JSON.stringify(pkg));
  } catch {
    /* ignore storage quota / private mode */
  }
}

// ---------------------------------------------------------------------------
// J-15: Earned value management (EVM) & Cashflow S-Curve (PRG-GAP-01)
// ---------------------------------------------------------------------------

export interface EvmPeriodInput {
  readonly periodLabel: string;
  readonly plannedValueCents: number;
  readonly earnedValueCents: number;
  readonly actualCostCents: number;
}

export interface EvmCurvePoint {
  readonly periodIndex: number;
  readonly periodLabel: string;
  readonly periodPvCents: number;
  readonly periodEvCents: number;
  readonly periodAcCents: number;
  readonly cumPvCents: number;
  readonly cumEvCents: number;
  readonly cumAcCents: number;
}

export interface EvmAnalysisOptions {
  readonly asOfPeriodIndex?: number;
  readonly bacCents?: number;
}

export interface EvmAnalysisResult {
  readonly asOfPeriodIndex: number;
  readonly asOfPeriodLabel: string;
  readonly bacCents: number;
  readonly pvCents: number;
  readonly evCents: number;
  readonly acCents: number;
  readonly cvCents: number;
  readonly svCents: number;
  readonly spi: number | null;
  readonly cpi: number | null;
  readonly eacCents: number | null;
  readonly etcCents: number | null;
  readonly vacCents: number | null;
  readonly pvCurve: readonly number[];
  readonly evCurve: readonly number[];
  readonly acCurve: readonly number[];
  readonly points: readonly EvmCurvePoint[];
}

export function calculateEvmAndSCurve(
  periods: readonly EvmPeriodInput[],
  options: EvmAnalysisOptions = {},
): EvmAnalysisResult {
  if (periods.length === 0) {
    throw new Error("EVM analysis requires at least one reporting period.");
  }

  const asOfPeriodIndex = options.asOfPeriodIndex ?? periods.length - 1;
  if (
    !Number.isInteger(asOfPeriodIndex) ||
    asOfPeriodIndex < 0 ||
    asOfPeriodIndex >= periods.length
  ) {
    throw new Error(
      `asOfPeriodIndex (${asOfPeriodIndex}) must be an integer in [0, ${periods.length - 1}].`,
    );
  }

  let cumPv = 0;
  let cumEv = 0;
  let cumAc = 0;
  const pvCurve: number[] = [];
  const evCurve: number[] = [];
  const acCurve: number[] = [];
  const points: EvmCurvePoint[] = [];

  for (let i = 0; i < periods.length; i += 1) {
    const p = periods[i];
    const label = p.periodLabel.trim();
    if (!label) {
      throw new Error(`EVM period at index ${i} requires a non-empty periodLabel.`);
    }
    if (!Number.isSafeInteger(p.plannedValueCents) || p.plannedValueCents < 0) {
      throw new Error(
        `EVM period "${label}" plannedValueCents must be a non-negative safe integer.`,
      );
    }
    if (!Number.isSafeInteger(p.earnedValueCents) || p.earnedValueCents < 0) {
      throw new Error(
        `EVM period "${label}" earnedValueCents must be a non-negative safe integer.`,
      );
    }
    if (!Number.isSafeInteger(p.actualCostCents) || p.actualCostCents < 0) {
      throw new Error(
        `EVM period "${label}" actualCostCents must be a non-negative safe integer.`,
      );
    }

    cumPv += p.plannedValueCents;
    cumEv += p.earnedValueCents;
    cumAc += p.actualCostCents;

    pvCurve.push(cumPv);
    if (i <= asOfPeriodIndex) {
      evCurve.push(cumEv);
      acCurve.push(cumAc);
    }

    points.push({
      periodIndex: i,
      periodLabel: label,
      periodPvCents: p.plannedValueCents,
      periodEvCents: p.earnedValueCents,
      periodAcCents: p.actualCostCents,
      cumPvCents: cumPv,
      cumEvCents: cumEv,
      cumAcCents: cumAc,
    });
  }

  const bacCents = options.bacCents ?? cumPv;
  if (!Number.isSafeInteger(bacCents) || bacCents < 0) {
    throw new Error("bacCents must be a non-negative safe integer.");
  }

  const asOfPoint = points[asOfPeriodIndex];
  const pvCents = asOfPoint.cumPvCents;
  const evCents = asOfPoint.cumEvCents;
  const acCents = asOfPoint.cumAcCents;

  const cvCents = evCents - acCents;
  const svCents = evCents - pvCents;
  const spi = pvCents > 0 ? evCents / pvCents : null;
  const cpi = acCents > 0 ? evCents / acCents : null;
  const eacCents =
    cpi !== null && cpi > 0 && bacCents > 0 ? Math.round(bacCents / cpi) : null;
  const etcCents = eacCents !== null ? Math.max(0, eacCents - acCents) : null;
  const vacCents = eacCents !== null ? bacCents - eacCents : null;

  return {
    asOfPeriodIndex,
    asOfPeriodLabel: asOfPoint.periodLabel,
    bacCents,
    pvCents,
    evCents,
    acCents,
    cvCents,
    svCents,
    spi,
    cpi,
    eacCents,
    etcCents,
    vacCents,
    pvCurve,
    evCurve,
    acCurve,
    points,
  };
}
