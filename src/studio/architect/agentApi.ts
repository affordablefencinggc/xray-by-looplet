import {
  distance,
  newWall,
  removeEntity,
  revise,
  uuid,
  validateProject,
  type ArchitectProject,
  type Point,
} from "./model.ts";
import { roundCoordMm, roundPointMm } from "./displayNumbers.ts";
import { applyWallPresetToSelection, DEFAULT_WALL_PRESET_ID, layersForWallPreset } from "./wallPresets.ts";
import { rooms, roofSupportWarnings, designQuantities } from "./geometry.ts";
import { detectClashes } from "./clashCheck.ts";
import { projectToClashBoxes } from "./clashBoxes.ts";
import { describeDesignError } from "./designProblems.ts";
import { transformSelection } from "./transforms.ts";
import { unusedBoundaryName, unusedOpeningTag } from "./entityNames.ts";
import {
  buildOpeningSchedule,
  DOOR_TYPE_PRESETS,
  WINDOW_TYPE_PRESETS,
  type DoorOpeningType,
  type WindowOpeningType,
  type SkylightKind,
} from "./openingLibrary.ts";

export interface AgentResult<T = unknown> {
  ok: boolean;
  id?: string;
  object?: T;
  revision?: number;
  error?: string;
  warnings?: string[];
}

export interface AgentActionLogEntry {
  timestamp: string;
  command: string;
  args: unknown;
  ok: boolean;
  id?: string;
  error?: string;
}

export interface ArchitectAgentApi {
  readonly version: string;
  addWall(args: {
    a: Point;
    b: Point;
    levelId?: string;
    height?: number;
    presetId?: string;
    attachTopToRoof?: boolean;
    name?: string;
  }): AgentResult;
  addOpening(args: {
    wallId: string;
    kind: "door" | "window" | "void";
    tag?: string;
    typeMark?: string;
    openingType?: DoorOpeningType | WindowOpeningType;
    offset: number;
    width: number;
    height: number;
    sill?: number;
    hinge?: "left" | "right";
    swing?: "in" | "out";
    panelCount?: number;
    glazed?: boolean;
  }): AgentResult;
  addSkylight(args: {
    levelId?: string;
    roofId?: string;
    tag?: string;
    kind?: SkylightKind;
    center: Point;
    width: number;
    length: number;
    angleDeg?: number;
    operable?: boolean;
  }): AgentResult;
  addRoof(args: {
    levelId?: string;
    name?: string;
    points: Point[];
    offset?: number;
    eaves?: number;
    edges?: Array<{ pitch: number; gable: boolean }>;
  }): AgentResult;
  addSlab(args: {
    levelId?: string;
    name?: string;
    points: Point[];
    thickness?: number;
    offset?: number;
    material?: string;
    slabType?: "concrete" | "timber-floor" | "timber-deck" | "paving" | "pool";
    edgeThickeningMm?: number;
    deckBoardWidthMm?: number;
    deckBoardThicknessMm?: number;
    deckBoardGapMm?: number;
  }): AgentResult;
  addStair(args: {
    levelId?: string;
    toLevelId?: string;
    name?: string;
    layout?: "straight" | "L" | "U";
    origin: Point;
    width?: number;
    length?: number;
    riseMm: number;
    angleDeg?: number;
    cutUpperSlab?: boolean;
  }): AgentResult;
  addColumn(args: {
    levelId?: string;
    name?: string;
    center: Point;
    shape?: "square" | "round" | "steel-shs" | "steel-uc";
    widthMm?: number;
    depthMm?: number;
    heightMm?: number;
    material?: string;
  }): AgentResult;
  setProperty(id: string, patch: Record<string, unknown>): AgentResult;
  moveObjects(ids: string[], dx: number, dy: number, options?: { stretchJoined?: boolean }): AgentResult;
  applyWallPreset(wallIds: string[], presetId: string): AgentResult;
  deleteObject(id: string): AgentResult;
  select(ids: string[]): AgentResult;
  listObjects(): Record<string, unknown>;
  exportModelJson(): string;
  loadModelJson(jsonOrProject: string | ArchitectProject): AgentResult;
  validateModel(): {
    valid: boolean;
    error: string | null;
    hardClashes: number;
    clearanceClashes: number;
    roofWarnings: string[];
    roomCount: number;
    totalNetRoomAreaM2: number;
    openingScheduleGrouped: ReturnType<typeof buildOpeningSchedule>["grouped"];
  };
  getActionLog(): AgentActionLogEntry[];
}

export interface AgentApiHost {
  getProject: () => ArchitectProject;
  getLevelId: () => string;
  commitProject: (draft: ArchitectProject, replace?: boolean) => boolean;
  setSelection: (ids: string[]) => void;
  getLastError: () => string | null;
}

/**
 * Programmatic Agent Automation Interface (PDF pp. 13–14).
 * Every command returns a typed result with created/updated object & final values, or an explicit error string — never silent refusal.
 */
export function createArchitectAgentApi(host: AgentApiHost): ArchitectAgentApi {
  const actionLog: AgentActionLogEntry[] = [];
  const log = (command: string, args: unknown, res: AgentResult): AgentResult => {
    actionLog.push({
      timestamp: new Date().toISOString(),
      command,
      args,
      ok: res.ok,
      id: res.id,
      error: res.error,
    });
    if (actionLog.length > 500) actionLog.shift();
    return res;
  };

  const runMutation = (
    command: string,
    args: unknown,
    mutate: (draft: ArchitectProject) => { id?: string; object?: unknown; warnings?: string[] },
    replace = false,
  ): AgentResult => {
    const current = host.getProject();
    const draft = structuredClone(current);
    try {
      const outcome = mutate(draft);
      const validated = revise(current, draft, { ignoreLocks: replace });
      if (!host.commitProject(validated, replace)) {
        return log(command, args, { ok: false, error: host.getLastError() || "Design commit failed." });
      }
      return log(command, args, {
        ok: true,
        id: outcome.id,
        object: outcome.object,
        revision: validated.revision,
        warnings: outcome.warnings,
      });
    } catch (err) {
      return log(command, args, { ok: false, error: describeDesignError(err, draft) });
    }
  };

  return {
    version: "1.0.0",

    addWall(args) {
      return runMutation("addWall", args, (q) => {
        const levelId = args.levelId || host.getLevelId() || q.levels[0]!.id;
        const a = roundPointMm(args.a);
        const b = roundPointMm(args.b);
        const layers = layersForWallPreset(args.presetId ?? DEFAULT_WALL_PRESET_ID);
        const wall = newWall(q, levelId, a, b, layers);
        if (args.height !== undefined) wall.height = roundCoordMm(args.height);
        if (args.attachTopToRoof !== undefined) wall.attachTopToRoof = args.attachTopToRoof;
        if (args.name) wall.name = args.name;
        q.walls.push(wall);
        return { id: wall.id, object: wall };
      });
    },

    addOpening(args) {
      return runMutation("addOpening", args, (q) => {
        const w = q.walls.find((x) => x.id === args.wallId);
        if (!w) throw new Error(`Host wall "${args.wallId}" not found.`);
        const wallLen = distance(w.a, w.b);
        if (args.width > wallLen + 0.001) {
          throw new Error(
            `Cannot place ${args.width} mm ${args.kind} on "${w.name}" (${roundCoordMm(wallLen)} mm long) — wall is too short.`,
          );
        }
        const tag = args.tag || args.typeMark || unusedOpeningTag(q, args.kind === "window" ? "window" : "door");
        const preset =
          args.kind === "door"
            ? DOOR_TYPE_PRESETS.find((x) => x.type === (args.openingType ?? "hinged"))
            : WINDOW_TYPE_PRESETS.find((x) => x.type === (args.openingType ?? "sliding-window"));
        const opening = {
          id: uuid(),
          revision: 1,
          wallId: args.wallId,
          tag,
          typeMark: args.typeMark ?? tag,
          kind: args.kind,
          openingType: args.openingType ?? (args.kind === "door" ? "hinged" : "sliding-window"),
          panelCount: args.panelCount ?? preset?.defaultPanels ?? 1,
          glazed: args.glazed ?? preset?.glazed ?? args.kind === "window",
          offset: roundCoordMm(args.offset),
          width: roundCoordMm(args.width),
          height: roundCoordMm(args.height),
          sill: roundCoordMm(args.sill ?? (args.kind === "door" ? 0 : 900)),
          hinge: args.hinge ?? "left",
          swing: args.swing ?? "in",
        };
        q.openings.push(opening);
        return { id: opening.id, object: opening };
      });
    },

    addSkylight(args) {
      return runMutation("addSkylight", args, (q) => {
        const levelId = args.levelId || host.getLevelId() || q.levels[0]!.id;
        const count = (q.skylights ?? []).length + 1;
        const tag = args.tag || `SK${String(count).padStart(2, "0")}`;
        const sk = {
          id: uuid(),
          revision: 1,
          levelId,
          ...(args.roofId ? { roofId: args.roofId } : {}),
          tag,
          typeMark: tag,
          kind: args.kind ?? ("skylight-pitched" as const),
          center: roundPointMm(args.center),
          width: roundCoordMm(args.width),
          length: roundCoordMm(args.length),
          angleDeg: args.angleDeg ?? 0,
          operable: args.operable ?? (args.kind === "roof-window" || args.kind === "sunroof-louvre"),
        };
        q.skylights = [...(q.skylights ?? []), sk];
        return { id: sk.id, object: sk };
      });
    },

    addRoof(args) {
      return runMutation("addRoof", args, (q) => {
        const levelId = args.levelId || host.getLevelId() || q.levels[0]!.id;
        const level = q.levels.find((l) => l.id === levelId)!;
        const pts = args.points.map(roundPointMm);
        const roof = {
          id: uuid(),
          revision: 1,
          levelId,
          name: args.name || unusedBoundaryName(q, "roof"),
          points: pts,
          offset: roundCoordMm(args.offset ?? level.height),
          eaves: roundCoordMm(args.eaves ?? 450),
          fasciaHeight: 140,
          fasciaThickness: 20,
          gutterEnabled: true,
          gutterWidth: 125,
          gutterDepth: 90,
          gutterThickness: 1.2,
          edges: args.edges ?? pts.map(() => ({ pitch: 22.5, gable: false })),
        };
        q.roofs.push(roof);
        const warnings = roofSupportWarnings(q).filter((w) => w.roofId === roof.id).map((w) => w.message);
        return { id: roof.id, object: roof, warnings };
      });
    },

    addSlab(args) {
      return runMutation("addSlab", args, (q) => {
        const levelId = args.levelId || host.getLevelId() || q.levels[0]!.id;
        const pts = args.points.map(roundPointMm);
        const slab = {
          id: uuid(),
          revision: 1,
          levelId,
          name: args.name || unusedBoundaryName(q, "slab"),
          points: pts,
          thickness: roundCoordMm(args.thickness ?? 150),
          offset: roundCoordMm(args.offset ?? 0),
          material: args.material ?? (args.slabType === "timber-deck" ? "Timber deck, 140 × 19 boards" : "Concrete"),
          ...(args.slabType ? { slabType: args.slabType } : {}),
          ...(args.edgeThickeningMm !== undefined ? { edgeThickeningMm: args.edgeThickeningMm } : {}),
          ...(args.deckBoardWidthMm !== undefined ? { deckBoardWidthMm: args.deckBoardWidthMm } : {}),
          ...(args.deckBoardThicknessMm !== undefined ? { deckBoardThicknessMm: args.deckBoardThicknessMm } : {}),
          ...(args.deckBoardGapMm !== undefined ? { deckBoardGapMm: args.deckBoardGapMm } : {}),
        };
        q.slabs.push(slab);
        return { id: slab.id, object: slab };
      });
    },

    addStair(args) {
      return runMutation("addStair", args, (q) => {
        const levelId = args.levelId || host.getLevelId() || q.levels[0]!.id;
        const stair = {
          id: uuid(),
          revision: 1,
          levelId,
          ...(args.toLevelId ? { toLevelId: args.toLevelId } : {}),
          name: args.name || `Stair ${(q.stairs?.length ?? 0) + 1}`,
          layout: args.layout ?? ("straight" as const),
          origin: roundPointMm(args.origin),
          width: roundCoordMm(args.width ?? 1000),
          length: roundCoordMm(args.length ?? 3600),
          riseMm: roundCoordMm(args.riseMm),
          angleDeg: args.angleDeg ?? 0,
          cutUpperSlab: args.cutUpperSlab ?? true,
        };
        q.stairs = [...(q.stairs ?? []), stair];
        return { id: stair.id, object: stair };
      });
    },

    addColumn(args) {
      return runMutation("addColumn", args, (q) => {
        const levelId = args.levelId || host.getLevelId() || q.levels[0]!.id;
        const level = q.levels.find((l) => l.id === levelId)!;
        const col = {
          id: uuid(),
          revision: 1,
          levelId,
          name: args.name || `Column ${(q.columns?.length ?? 0) + 1}`,
          center: roundPointMm(args.center),
          shape: args.shape ?? ("steel-shs" as const),
          widthMm: roundCoordMm(args.widthMm ?? 90),
          depthMm: roundCoordMm(args.depthMm ?? 90),
          heightMm: roundCoordMm(args.heightMm ?? level.height),
          material: args.material ?? "90×90 SHS Steel",
        };
        q.columns = [...(q.columns ?? []), col];
        return { id: col.id, object: col };
      });
    },

    setProperty(id, patch) {
      return runMutation("setProperty", { id, patch }, (q) => {
        const collections = [
          q.walls,
          q.openings,
          q.slabs,
          q.roofs,
          q.skylights ?? [],
          q.stairs ?? [],
          q.columns ?? [],
          q.beams ?? [],
          q.balustrades ?? [],
          q.roomTags,
        ] as Array<Array<Record<string, unknown> & { id: string }>>;
        for (const list of collections) {
          const item = list.find((e) => e.id === id);
          if (item) {
            Object.assign(item, patch);
            return { id, object: item };
          }
        }
        throw new Error(`Object "${id}" not found in project.`);
      });
    },

    moveObjects(ids, dx, dy, options = {}) {
      return runMutation("moveObjects", { ids, dx, dy, options }, (q) => {
        const res = transformSelection(q, ids, { kind: "move", dx, dy }, options);
        if (res.refusal) throw new Error(res.refusal);
        Object.assign(q, res.draft);
        return { warnings: res.notes };
      });
    },

    applyWallPreset(wallIds, presetId) {
      return runMutation("applyWallPreset", { wallIds, presetId }, (q) => {
        const updated = applyWallPresetToSelection(q, wallIds, presetId);
        q.walls = updated.walls;
        return { object: { wallCount: wallIds.length, presetId } };
      });
    },

    deleteObject(id) {
      const current = host.getProject();
      try {
        const next = removeEntity(current, id);
        if (!host.commitProject(next, false)) {
          return log("deleteObject", { id }, { ok: false, error: host.getLastError() || "Delete commit failed." });
        }
        return log("deleteObject", { id }, { ok: true, id, revision: next.revision });
      } catch (err) {
        return log("deleteObject", { id }, { ok: false, error: describeDesignError(err, current) });
      }
    },

    select(ids) {
      host.setSelection(ids);
      return log("select", { ids }, { ok: true, object: { selected: ids } });
    },

    listObjects() {
      const p = host.getProject();
      const levelRooms = p.levels.flatMap((l) => rooms(p, l.id).map((r) => ({ level: l.name, ...r })));
      return {
        id: p.id,
        name: p.name,
        revision: p.revision,
        levels: p.levels,
        walls: p.walls,
        openings: p.openings,
        skylights: p.skylights ?? [],
        slabs: p.slabs,
        roofs: p.roofs,
        stairs: p.stairs ?? [],
        columns: p.columns ?? [],
        beams: p.beams ?? [],
        balustrades: p.balustrades ?? [],
        rooms: levelRooms,
        openingSchedule: buildOpeningSchedule(p),
        quantities: designQuantities(p),
      };
    },

    exportModelJson() {
      return JSON.stringify(host.getProject(), null, 2);
    },

    loadModelJson(jsonOrProject) {
      const current = host.getProject();
      try {
        const parsed = typeof jsonOrProject === "string" ? JSON.parse(jsonOrProject) : jsonOrProject;
        const validated = validateProject({ ...parsed, id: current.id });
        if (!host.commitProject(validated, true)) {
          return log("loadModelJson", {}, { ok: false, error: host.getLastError() || "Could not load model JSON." });
        }
        return log("loadModelJson", {}, { ok: true, revision: validated.revision });
      } catch (err) {
        return log("loadModelJson", {}, { ok: false, error: describeDesignError(err) });
      }
    },

    validateModel() {
      const p = host.getProject();
      let valid = true;
      let error: string | null = null;
      try {
        validateProject(p);
      } catch (err) {
        valid = false;
        error = describeDesignError(err, p);
      }
      const clashes = detectClashes(projectToClashBoxes(p), { hardToleranceMm: 1, clearanceMm: 100 });
      const rw = roofSupportWarnings(p).map((w) => w.message);
      const allRooms = p.levels.flatMap((l) => rooms(p, l.id));
      return {
        valid,
        error,
        hardClashes: clashes.hardCount,
        clearanceClashes: clashes.clearanceCount,
        roofWarnings: rw,
        roomCount: allRooms.length,
        totalNetRoomAreaM2: Math.round(allRooms.reduce((s, r) => s + r.areaM2, 0) * 100) / 100,
        openingScheduleGrouped: buildOpeningSchedule(p).grouped,
      };
    },

    getActionLog() {
      return [...actionLog];
    },
  };
}
