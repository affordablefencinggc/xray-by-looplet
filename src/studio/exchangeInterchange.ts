import { sha256 } from "@noble/hashes/sha2.js";

// --- V-13: External consultant exchanges ---
export interface ConsultantElement {
  readonly id: string;
  readonly label: string;
  readonly spec: string;
  readonly quantity: number;
}

export interface IssuedExchangePackage {
  readonly packageId: string;
  readonly issuedRevision: number;
  readonly discipline: string;
  readonly elements: readonly ConsultantElement[];
}

export interface ReturnedExchangePackage {
  readonly packageId: string;
  readonly baseRevision: number;
  readonly consultantName: string;
  readonly elements: readonly ConsultantElement[];
}

export interface ModifiedElementDiff {
  readonly id: string;
  readonly before: ConsultantElement;
  readonly after: ConsultantElement;
  readonly changedFields: readonly ("label" | "spec" | "quantity")[];
}

export type ConsultantReconciliationResult =
  | {
      readonly ok: true;
      readonly packageId: string;
      readonly issuedRevision: number;
      readonly baseRevision: number;
      readonly staleBaseConflict: boolean;
      readonly added: readonly ConsultantElement[];
      readonly removed: readonly ConsultantElement[];
      readonly modified: readonly ModifiedElementDiff[];
      readonly unchangedCount: number;
      readonly requiresReview: true;
    }
  | {
      readonly ok: false;
      readonly error: string;
    };

function findDuplicateElementId(elements: readonly ConsultantElement[]): string | null {
  const seen = new Set<string>();
  for (const el of elements) {
    if (seen.has(el.id)) return el.id;
    seen.add(el.id);
  }
  return null;
}

export function reconcileConsultantReturn(
  issued: IssuedExchangePackage,
  returned: ReturnedExchangePackage,
): ConsultantReconciliationResult {
  if (returned.packageId !== issued.packageId) {
    return {
      ok: false,
      error: `Package identity mismatch: expected "${issued.packageId}", received "${returned.packageId}".`,
    };
  }

  if (!Number.isInteger(issued.issuedRevision) || issued.issuedRevision < 1) {
    return {
      ok: false,
      error: `Invalid issued package revision ${issued.issuedRevision}.`,
    };
  }

  if (!Number.isInteger(returned.baseRevision) || returned.baseRevision < 1 || returned.baseRevision > issued.issuedRevision) {
    return {
      ok: false,
      error: `Invalid returned base revision ${returned.baseRevision}; expected 1..${issued.issuedRevision}.`,
    };
  }

  const dupIssued = findDuplicateElementId(issued.elements);
  if (dupIssued !== null) {
    return {
      ok: false,
      error: `Duplicate element ID "${dupIssued}" in issued package.`,
    };
  }

  const dupReturned = findDuplicateElementId(returned.elements);
  if (dupReturned !== null) {
    return {
      ok: false,
      error: `Duplicate element ID "${dupReturned}" in returned package.`,
    };
  }

  const issuedMap = new Map<string, ConsultantElement>(issued.elements.map((e) => [e.id, e]));
  const returnedMap = new Map<string, ConsultantElement>(returned.elements.map((e) => [e.id, e]));

  const added: ConsultantElement[] = [];
  const removed: ConsultantElement[] = [];
  const modified: ModifiedElementDiff[] = [];
  let unchangedCount = 0;

  for (const ret of returned.elements) {
    const prev = issuedMap.get(ret.id);
    if (!prev) {
      added.push(ret);
      continue;
    }
    const changedFields: ("label" | "spec" | "quantity")[] = [];
    if (prev.label !== ret.label) changedFields.push("label");
    if (prev.spec !== ret.spec) changedFields.push("spec");
    if (prev.quantity !== ret.quantity) changedFields.push("quantity");
    if (changedFields.length > 0) {
      modified.push({ id: ret.id, before: prev, after: ret, changedFields });
    } else {
      unchangedCount += 1;
    }
  }

  for (const prev of issued.elements) {
    if (!returnedMap.has(prev.id)) {
      removed.push(prev);
    }
  }

  return {
    ok: true,
    packageId: issued.packageId,
    issuedRevision: issued.issuedRevision,
    baseRevision: returned.baseRevision,
    staleBaseConflict: returned.baseRevision < issued.issuedRevision,
    added,
    removed,
    modified,
    unchangedCount,
    requiresReview: true,
  };
}

// --- I-06: STEP (ISO 10303-21:2016 AP214 ASCII) Geometry Exchange & Independent Reader ---
export interface SolidBoxSpec {
  readonly id: string;
  readonly name: string;
  readonly widthMm: number;
  readonly depthMm: number;
  readonly heightMm: number;
  readonly toleranceMm: number;
}

export type StepVerifyResult =
  | {
      readonly ok: true;
      readonly productId: string;
      readonly productName: string;
      readonly faceCount: 6;
      readonly vertexCount: 8;
      readonly recoveredWidthMm: number;
      readonly recoveredDepthMm: number;
      readonly recoveredHeightMm: number;
      readonly recoveredToleranceMm: number;
      readonly note: string;
    }
  | {
      readonly ok: false;
      readonly error: string;
    };

function stepStringLiteral(value: string): string {
  return value.replace(/[\r\n]/g, " ").replace(/'/g, "''");
}

function fmtStepNum(n: number): string {
  const s = Number(n.toFixed(6)).toString();
  return s.includes(".") ? s : `${s}.`;
}

export function exportStepAp214Solid(spec: SolidBoxSpec): string {
  if (!spec.id.trim() || !spec.name.trim()) {
    throw new Error("SolidBoxSpec requires non-empty id and name.");
  }
  if (
    !Number.isFinite(spec.widthMm) ||
    spec.widthMm <= 0 ||
    !Number.isFinite(spec.depthMm) ||
    spec.depthMm <= 0 ||
    !Number.isFinite(spec.heightMm) ||
    spec.heightMm <= 0
  ) {
    throw new Error("SolidBoxSpec dimensions (widthMm, depthMm, heightMm) must be finite positive numbers.");
  }
  if (!Number.isFinite(spec.toleranceMm) || spec.toleranceMm <= 0 || spec.toleranceMm > 10) {
    throw new Error("SolidBoxSpec toleranceMm must be finite and within (0, 10].");
  }

  let nextId = 1;
  const lines: string[] = [];
  const emit = (body: string): number => {
    const id = nextId;
    nextId += 1;
    lines.push(`#${id} = ${body};`);
    return id;
  };

  const W = spec.widthMm;
  const D = spec.depthMm;
  const H = spec.heightMm;

  const appCtx = emit("APPLICATION_CONTEXT('core data for automotive mechanical design processes')");
  const prodCtx = emit(`PRODUCT_CONTEXT('',#${appCtx},'mechanical')`);
  const product = emit(`PRODUCT('${stepStringLiteral(spec.id)}','${stepStringLiteral(spec.name)}','',(#${prodCtx}))`);
  const formation = emit(`PRODUCT_DEFINITION_FORMATION('1','',#${product})`);
  const defCtx = emit(`PRODUCT_DEFINITION_CONTEXT('part definition',#${appCtx},'design')`);
  const prodDef = emit(`PRODUCT_DEFINITION('design','',#${formation},#${defCtx})`);
  const prodDefShape = emit(`PRODUCT_DEFINITION_SHAPE('','',#${prodDef})`);

  const unit = emit("( LENGTH_UNIT() NAMED_UNIT(*) SI_UNIT(.MILLI.,.METRE.) )");
  const uncertainty = emit(
    `UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(${fmtStepNum(spec.toleranceMm)}),#${unit},'distance_accuracy_value','Maximum model space deviation')`,
  );
  const repCtx = emit(
    `( GEOMETRIC_REPRESENTATION_CONTEXT(3) GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((#${uncertainty})) GLOBAL_UNIT_ASSIGNED_CONTEXT((#${unit})) REPRESENTATION_CONTEXT('3D','Context') )`,
  );

  // 8 corner points (0..W, 0..D, 0..H)
  const coords: readonly [number, number, number][] = [
    [0, 0, 0],
    [W, 0, 0],
    [W, D, 0],
    [0, D, 0],
    [0, 0, H],
    [W, 0, H],
    [W, D, H],
    [0, D, H],
  ];

  const ptIds = coords.map(([x, y, z]) =>
    emit(`CARTESIAN_POINT('',(${fmtStepNum(x)},${fmtStepNum(y)},${fmtStepNum(z)}))`),
  );
  const vtxIds = ptIds.map((ptId) => emit(`VERTEX_POINT('',#${ptId})`));

  // 12 undirected edges: [startVertexIdx, endVertexIdx, dx, dy, dz]
  const edgeDefs: readonly [number, number, number, number, number][] = [
    [0, 1, 1, 0, 0], // e0
    [1, 2, 0, 1, 0], // e1
    [2, 3, -1, 0, 0], // e2
    [3, 0, 0, -1, 0], // e3
    [4, 5, 1, 0, 0], // e4
    [5, 6, 0, 1, 0], // e5
    [6, 7, -1, 0, 0], // e6
    [7, 4, 0, -1, 0], // e7
    [0, 4, 0, 0, 1], // e8
    [1, 5, 0, 0, 1], // e9
    [2, 6, 0, 0, 1], // e10
    [3, 7, 0, 0, 1], // e11
  ];

  const edgeCurveIds = edgeDefs.map(([sIdx, eIdx, dx, dy, dz]) => {
    const dirId = emit(`DIRECTION('',(${fmtStepNum(dx)},${fmtStepNum(dy)},${fmtStepNum(dz)}))`);
    const vecId = emit(`VECTOR('',#${dirId},1.)`);
    const lineId = emit(`LINE('',#${ptIds[sIdx]},#${vecId})`);
    return emit(`EDGE_CURVE('',#${vtxIds[sIdx]},#${vtxIds[eIdx]},#${lineId},.T.)`);
  });

  // 6 planar faces with outward normals and closed right-hand oriented edge loops
  const faceDefs: readonly {
    readonly name: string;
    readonly origin: readonly [number, number, number];
    readonly normal: readonly [number, number, number];
    readonly refDir: readonly [number, number, number];
    readonly edges: readonly [number, boolean][];
  }[] = [
    {
      name: "bottom",
      origin: [0, 0, 0],
      normal: [0, 0, -1],
      refDir: [1, 0, 0],
      edges: [
        [3, false],
        [2, false],
        [1, false],
        [0, false],
      ],
    },
    {
      name: "top",
      origin: [0, 0, H],
      normal: [0, 0, 1],
      refDir: [1, 0, 0],
      edges: [
        [4, true],
        [5, true],
        [6, true],
        [7, true],
      ],
    },
    {
      name: "front",
      origin: [0, 0, 0],
      normal: [0, -1, 0],
      refDir: [1, 0, 0],
      edges: [
        [0, true],
        [9, true],
        [4, false],
        [8, false],
      ],
    },
    {
      name: "back",
      origin: [0, D, 0],
      normal: [0, 1, 0],
      refDir: [-1, 0, 0],
      edges: [
        [2, true],
        [11, true],
        [6, false],
        [10, false],
      ],
    },
    {
      name: "left",
      origin: [0, 0, 0],
      normal: [-1, 0, 0],
      refDir: [0, -1, 0],
      edges: [
        [3, true],
        [8, true],
        [7, false],
        [11, false],
      ],
    },
    {
      name: "right",
      origin: [W, 0, 0],
      normal: [1, 0, 0],
      refDir: [0, 1, 0],
      edges: [
        [1, true],
        [10, true],
        [5, false],
        [9, false],
      ],
    },
  ];

  const faceIds = faceDefs.map((face) => {
    const pOrigin = emit(
      `CARTESIAN_POINT('',(${fmtStepNum(face.origin[0])},${fmtStepNum(face.origin[1])},${fmtStepNum(face.origin[2])}))`,
    );
    const dNorm = emit(
      `DIRECTION('',(${fmtStepNum(face.normal[0])},${fmtStepNum(face.normal[1])},${fmtStepNum(face.normal[2])}))`,
    );
    const dRef = emit(
      `DIRECTION('',(${fmtStepNum(face.refDir[0])},${fmtStepNum(face.refDir[1])},${fmtStepNum(face.refDir[2])}))`,
    );
    const axis2 = emit(`AXIS2_PLACEMENT_3D('',#${pOrigin},#${dNorm},#${dRef})`);
    const plane = emit(`PLANE('',#${axis2})`);
    const orientedEdges = face.edges.map(([edgeIdx, sense]) => {
      const s = edgeDefs[edgeIdx][0];
      const e = edgeDefs[edgeIdx][1];
      const vStart = sense ? vtxIds[s] : vtxIds[e];
      const vEnd = sense ? vtxIds[e] : vtxIds[s];
      return emit(`ORIENTED_EDGE('',#${vStart},#${vEnd},#${edgeCurveIds[edgeIdx]},${sense ? ".T." : ".F."})`);
    });
    const loop = emit(`EDGE_LOOP('',(${orientedEdges.map((id) => `#${id}`).join(",")}))`);
    const bound = emit(`FACE_OUTER_BOUND('',#${loop},.T.)`);
    return emit(`ADVANCED_FACE('${face.name}',(#${bound}),#${plane},.T.)`);
  });

  const shell = emit(`CLOSED_SHELL('BoxShell',(${faceIds.map((id) => `#${id}`).join(",")}))`);
  const solid = emit(`MANIFOLD_SOLID_BREP('${stepStringLiteral(spec.name)}',#${shell})`);
  const brepRep = emit(`ADVANCED_BREP_SHAPE_REPRESENTATION('',(#${solid}),#${repCtx})`);
  emit(`SHAPE_DEFINITION_REPRESENTATION(#${prodDefShape},#${brepRep})`);

  return [
    "ISO-10303-21;",
    "HEADER;",
    "FILE_DESCRIPTION(('X-Ray Studio draft solid geometry exchange (not externally certified)'),'2;1');",
    `FILE_NAME('${stepStringLiteral(spec.id)}.stp','2026-12-06T00:00:00',('X-Ray Studio'),('X-Ray Studio'),'formatted for ISO 10303-21:2016 AP214 ASCII text interchange','','');`,
    "FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));",
    "ENDSEC;",
    "DATA;",
    ...lines,
    "ENDSEC;",
    "END-ISO-10303-21;",
  ].join("\n");
}

interface ParsedStepEntity {
  readonly id: number;
  readonly type: string;
  readonly rawBody: string;
  readonly rawArgs: string;
}

function splitStepStatements(sectionBody: string): string[] {
  const statements: string[] = [];
  let current = "";
  let inString = false;
  for (let i = 0; i < sectionBody.length; i += 1) {
    const ch = sectionBody[i];
    if (ch === "'") {
      current += ch;
      if (inString && sectionBody[i + 1] === "'") {
        current += "'";
        i += 1;
      } else {
        inString = !inString;
      }
      continue;
    }
    if (ch === ";" && !inString) {
      const trimmed = current.trim();
      if (trimmed) statements.push(trimmed);
      current = "";
    } else {
      current += ch;
    }
  }
  return statements;
}

function splitTopLevelStepArgs(argsStr: string): string[] {
  const args: string[] = [];
  let current = "";
  let depth = 0;
  let inString = false;
  for (let i = 0; i < argsStr.length; i += 1) {
    const ch = argsStr[i];
    if (ch === "'") {
      current += ch;
      if (inString && argsStr[i + 1] === "'") {
        current += "'";
        i += 1;
      } else {
        inString = !inString;
      }
      continue;
    }
    if (!inString) {
      if (ch === "(") depth += 1;
      else if (ch === ")") depth -= 1;
      else if (ch === "," && depth === 0) {
        args.push(current.trim());
        current = "";
        continue;
      }
    }
    current += ch;
  }
  if (current.trim().length > 0 || argsStr.trim().length > 0) {
    args.push(current.trim());
  }
  return args;
}

function parseStepString(token: string): string | null {
  const t = token.trim();
  if (!t.startsWith("'") || !t.endsWith("'") || t.length < 2) return null;
  return t.slice(1, -1).replace(/''/g, "'");
}

function parseRef(token: string): number | null {
  const m = /^#(\d+)$/.exec(token.trim());
  return m ? Number(m[1]) : null;
}

function parseRefList(token: string): number[] | null {
  const t = token.trim();
  if (!t.startsWith("(") || !t.endsWith(")")) return null;
  const inner = t.slice(1, -1).trim();
  if (!inner) return [];
  const parts = splitTopLevelStepArgs(inner);
  const refs: number[] = [];
  for (const part of parts) {
    const r = parseRef(part);
    if (r === null) return null;
    refs.push(r);
  }
  return refs;
}

export function parseAndVerifyStepAp214(stepText: string, expectedSpec: SolidBoxSpec): StepVerifyResult {
  if (typeof stepText !== "string" || !stepText.trim()) {
    return { ok: false, error: "Empty STEP input." };
  }

  const trimmed = stepText.trim();
  if (!trimmed.startsWith("ISO-10303-21;") || !trimmed.endsWith("END-ISO-10303-21;")) {
    return { ok: false, error: "Missing ISO-10303-21; header or END-ISO-10303-21; terminator." };
  }

  const headerMatch = /HEADER;([\s\S]*?)ENDSEC;/.exec(trimmed);
  const dataMatch = /DATA;([\s\S]*?)ENDSEC;/.exec(trimmed);
  if (!headerMatch || !dataMatch) {
    return { ok: false, error: "Missing HEADER or DATA section." };
  }

  const dataStatements = splitStepStatements(dataMatch[1]);
  const entities = new Map<number, ParsedStepEntity>();

  for (const stmt of dataStatements) {
    const m = /^#(\d+)\s*=\s*([\s\S]+)$/.exec(stmt);
    if (!m) {
      return { ok: false, error: `Malformed STEP DATA statement: ${stmt.slice(0, 60)}` };
    }
    const id = Number(m[1]);
    if (entities.has(id)) {
      return { ok: false, error: `Duplicate entity ID #${id}.` };
    }
    const rhs = m[2].trim();
    if (rhs.startsWith("(") && rhs.endsWith(")")) {
      entities.set(id, { id, type: "COMPLEX", rawBody: rhs, rawArgs: rhs.slice(1, -1).trim() });
    } else {
      const openIdx = rhs.indexOf("(");
      const closeIdx = rhs.lastIndexOf(")");
      if (openIdx <= 0 || closeIdx !== rhs.length - 1) {
        return { ok: false, error: `Malformed entity #${id}: ${rhs.slice(0, 60)}` };
      }
      const type = rhs.slice(0, openIdx).trim().toUpperCase();
      const rawArgs = rhs.slice(openIdx + 1, closeIdx);
      entities.set(id, { id, type, rawBody: rhs, rawArgs });
    }
  }

  // Confirm SI_UNIT(.MILLI.,.METRE.)
  const hasMilliMetreUnit = [...entities.values()].some((e) =>
    /SI_UNIT\s*\(\s*\.MILLI\.\s*,\s*\.METRE\.\s*\)/i.test(e.rawBody),
  );
  if (!hasMilliMetreUnit) {
    return { ok: false, error: "Missing SI_UNIT(.MILLI.,.METRE.) declaration." };
  }

  // Parse UNCERTAINTY_MEASURE_WITH_UNIT
  const uncertaintyEntities = [...entities.values()].filter((e) => e.type === "UNCERTAINTY_MEASURE_WITH_UNIT");
  if (uncertaintyEntities.length === 0) {
    return { ok: false, error: "Missing UNCERTAINTY_MEASURE_WITH_UNIT entity." };
  }
  const uncArgs = splitTopLevelStepArgs(uncertaintyEntities[0].rawArgs);
  const lenMeasureMatch = /^LENGTH_MEASURE\s*\(\s*([+-]?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)\s*\)$/i.exec(uncArgs[0] ?? "");
  if (!lenMeasureMatch) {
    return { ok: false, error: "Invalid LENGTH_MEASURE in UNCERTAINTY_MEASURE_WITH_UNIT." };
  }
  const recoveredToleranceMm = Number(lenMeasureMatch[1]);
  if (!Number.isFinite(recoveredToleranceMm) || Math.abs(recoveredToleranceMm - expectedSpec.toleranceMm) > 1e-6) {
    return {
      ok: false,
      error: `Tolerance mismatch: parsed ${recoveredToleranceMm} mm vs expected ${expectedSpec.toleranceMm} mm.`,
    };
  }

  // Parse PRODUCT
  const products = [...entities.values()].filter((e) => e.type === "PRODUCT");
  if (products.length === 0) {
    return { ok: false, error: "Missing PRODUCT entity." };
  }
  const prodArgs = splitTopLevelStepArgs(products[0].rawArgs);
  const productId = parseStepString(prodArgs[0] ?? "");
  const productName = parseStepString(prodArgs[1] ?? "");
  if (productId === null || productName === null) {
    return { ok: false, error: "Invalid PRODUCT id or name string." };
  }

  // Traverse connected B-rep graph: MANIFOLD_SOLID_BREP -> CLOSED_SHELL -> 6 ADVANCED_FACE ->
  // FACE_OUTER_BOUND -> EDGE_LOOP -> ORIENTED_EDGE -> EDGE_CURVE -> VERTEX_POINT -> CARTESIAN_POINT
  const solids = [...entities.values()].filter((e) => e.type === "MANIFOLD_SOLID_BREP");
  if (solids.length !== 1) {
    return { ok: false, error: `Expected 1 MANIFOLD_SOLID_BREP entity, found ${solids.length}.` };
  }
  const solidArgs = splitTopLevelStepArgs(solids[0].rawArgs);
  const shellRef = parseRef(solidArgs[1] ?? "");
  const shell = shellRef !== null ? entities.get(shellRef) : undefined;
  if (!shell || shell.type !== "CLOSED_SHELL") {
    return { ok: false, error: "MANIFOLD_SOLID_BREP does not reference a valid CLOSED_SHELL." };
  }

  const shellArgs = splitTopLevelStepArgs(shell.rawArgs);
  const faceRefs = parseRefList(shellArgs[1] ?? "");
  if (!faceRefs || faceRefs.length !== 6 || new Set(faceRefs).size !== 6) {
    return {
      ok: false,
      error: `Expected 6 unique ADVANCED_FACEs in CLOSED_SHELL, found ${faceRefs?.length ?? 0} (${new Set(faceRefs ?? []).size} unique).`,
    };
  }

  const visitedPointIds = new Set<number>();
  const coords = new Map<number, readonly [number, number, number]>();
  const facePointSets: Set<number>[] = [];

  const readVertexCartesian = (vertexId: number): number | null => {
    const vtx = entities.get(vertexId);
    if (!vtx || vtx.type !== "VERTEX_POINT") return null;
    const vArgs = splitTopLevelStepArgs(vtx.rawArgs);
    const ptRef = parseRef(vArgs[1] ?? "");
    if (ptRef === null) return null;
    const pt = entities.get(ptRef);
    if (!pt || pt.type !== "CARTESIAN_POINT") return null;
    const ptArgs = splitTopLevelStepArgs(pt.rawArgs);
    const tupleStr = (ptArgs[1] ?? "").trim();
    if (!tupleStr.startsWith("(") || !tupleStr.endsWith(")")) return null;
    const nums = splitTopLevelStepArgs(tupleStr.slice(1, -1)).map((s) => Number(s));
    if (nums.length !== 3 || nums.some((n) => !Number.isFinite(n))) return null;
    visitedPointIds.add(ptRef);
    coords.set(ptRef, [nums[0], nums[1], nums[2]]);
    return ptRef;
  };

  for (const faceRef of faceRefs) {
    const face = entities.get(faceRef);
    if (!face || face.type !== "ADVANCED_FACE") {
      return { ok: false, error: `Shell member #${faceRef} is not an ADVANCED_FACE.` };
    }
    const faceArgs = splitTopLevelStepArgs(face.rawArgs);
    const boundRefs = parseRefList(faceArgs[1] ?? "");
    if (!boundRefs || boundRefs.length === 0) {
      return { ok: false, error: `ADVANCED_FACE #${faceRef} has no face bounds.` };
    }

    const outerBoundRef = boundRefs.find((bId) => entities.get(bId)?.type === "FACE_OUTER_BOUND");
    if (outerBoundRef === undefined) {
      return { ok: false, error: `ADVANCED_FACE #${faceRef} is missing FACE_OUTER_BOUND.` };
    }
    const outerBound = entities.get(outerBoundRef)!;
    const obArgs = splitTopLevelStepArgs(outerBound.rawArgs);
    const loopRef = parseRef(obArgs[1] ?? "");
    const loop = loopRef !== null ? entities.get(loopRef) : undefined;
    if (!loop || loop.type !== "EDGE_LOOP") {
      return { ok: false, error: `FACE_OUTER_BOUND #${outerBoundRef} does not reference an EDGE_LOOP.` };
    }

    const loopArgs = splitTopLevelStepArgs(loop.rawArgs);
    const orientedRefs = parseRefList(loopArgs[1] ?? "");
    if (!orientedRefs || orientedRefs.length < 3) {
      return { ok: false, error: `EDGE_LOOP #${loopRef} has invalid oriented edges.` };
    }

    const loopTransitions: { startPt: number; endPt: number }[] = [];
    const facePointIds = new Set<number>();
    for (const oeRef of orientedRefs) {
      const oe = entities.get(oeRef);
      if (!oe || oe.type !== "ORIENTED_EDGE") {
        return { ok: false, error: `Loop member #${oeRef} is not an ORIENTED_EDGE.` };
      }
      const oeArgs = splitTopLevelStepArgs(oe.rawArgs);
      const ecRef = parseRef(oeArgs[3] ?? "");
      const orientation = (oeArgs[4] ?? "").trim().toUpperCase();
      if (orientation !== ".T." && orientation !== ".F.") {
        return { ok: false, error: `ORIENTED_EDGE #${oeRef} has invalid orientation flag.` };
      }
      const ec = ecRef !== null ? entities.get(ecRef) : undefined;
      if (!ec || ec.type !== "EDGE_CURVE") {
        return { ok: false, error: `ORIENTED_EDGE #${oeRef} does not reference a valid EDGE_CURVE.` };
      }
      const ecArgs = splitTopLevelStepArgs(ec.rawArgs);
      const vStartRef = parseRef(ecArgs[1] ?? "");
      const vEndRef = parseRef(ecArgs[2] ?? "");
      if (vStartRef === null || vEndRef === null) {
        return { ok: false, error: `EDGE_CURVE #${ecRef} has invalid vertex references.` };
      }
      const ptA = readVertexCartesian(vStartRef);
      const ptB = readVertexCartesian(vEndRef);
      if (ptA === null || ptB === null) {
        return { ok: false, error: `EDGE_CURVE #${ecRef} does not resolve to valid CARTESIAN_POINTs.` };
      }
      facePointIds.add(ptA);
      facePointIds.add(ptB);
      loopTransitions.push(orientation === ".T." ? { startPt: ptA, endPt: ptB } : { startPt: ptB, endPt: ptA });
    }

    if (facePointIds.size !== 4) {
      return { ok: false, error: `ADVANCED_FACE #${faceRef} expected 4 unique vertices, found ${facePointIds.size}.` };
    }
    facePointSets.push(facePointIds);

    for (let i = 0; i < loopTransitions.length; i += 1) {
      const cur = loopTransitions[i];
      const next = loopTransitions[(i + 1) % loopTransitions.length];
      if (cur.endPt !== next.startPt) {
        return { ok: false, error: `EDGE_LOOP #${loopRef} is disconnected between edges ${i} and ${(i + 1) % loopTransitions.length}.` };
      }
    }
  }

  if (visitedPointIds.size !== 8) {
    return { ok: false, error: `Expected 8 unique vertices in B-rep graph, found ${visitedPointIds.size}.` };
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (const [x, y, z] of coords.values()) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }

  const tol = expectedSpec.toleranceMm;
  const cornerMaskSet = new Set<string>();
  for (const [ptId, [x, y, z]] of coords.entries()) {
    const atMinX = Math.abs(x - minX) <= tol;
    const atMaxX = Math.abs(x - maxX) <= tol;
    const atMinY = Math.abs(y - minY) <= tol;
    const atMaxY = Math.abs(y - maxY) <= tol;
    const atMinZ = Math.abs(z - minZ) <= tol;
    const atMaxZ = Math.abs(z - maxZ) <= tol;
    if ((!atMinX && !atMaxX) || (!atMinY && !atMaxY) || (!atMinZ && !atMaxZ)) {
      return {
        ok: false,
        error: `Vertex #${ptId} (${x}, ${y}, ${z}) does not lie on a corner of the bounding box within ${tol} mm.`,
      };
    }
    cornerMaskSet.add(`${atMaxX ? 1 : 0}${atMaxY ? 1 : 0}${atMaxZ ? 1 : 0}`);
  }
  if (cornerMaskSet.size !== 8) {
    return {
      ok: false,
      error: `Expected 8 distinct box corners among vertices, found ${cornerMaskSet.size}.`,
    };
  }

  const boxPlanes = new Set<string>();
  for (let fi = 0; fi < facePointSets.length; fi += 1) {
    const facePts = [...facePointSets[fi]].map((id) => coords.get(id)!);
    const matches: string[] = [];
    if (facePts.every(([x]) => Math.abs(x - minX) <= tol)) matches.push("minX");
    if (facePts.every(([x]) => Math.abs(x - maxX) <= tol)) matches.push("maxX");
    if (facePts.every(([, y]) => Math.abs(y - minY) <= tol)) matches.push("minY");
    if (facePts.every(([, y]) => Math.abs(y - maxY) <= tol)) matches.push("maxY");
    if (facePts.every(([, , z]) => Math.abs(z - minZ) <= tol)) matches.push("minZ");
    if (facePts.every(([, , z]) => Math.abs(z - maxZ) <= tol)) matches.push("maxZ");
    if (matches.length !== 1) {
      return {
        ok: false,
        error: `ADVANCED_FACE #${faceRefs[fi]} vertices are not coplanar on a single box boundary plane within ${tol} mm.`,
      };
    }
    boxPlanes.add(matches[0]);
  }
  if (boxPlanes.size !== 6) {
    return {
      ok: false,
      error: `Expected 6 distinct box boundary planes across faces, found ${boxPlanes.size}.`,
    };
  }

  const recoveredWidthMm = Number((maxX - minX).toFixed(6));
  const recoveredDepthMm = Number((maxY - minY).toFixed(6));
  const recoveredHeightMm = Number((maxZ - minZ).toFixed(6));

  if (
    Math.abs(recoveredWidthMm - expectedSpec.widthMm) > expectedSpec.toleranceMm ||
    Math.abs(recoveredDepthMm - expectedSpec.depthMm) > expectedSpec.toleranceMm ||
    Math.abs(recoveredHeightMm - expectedSpec.heightMm) > expectedSpec.toleranceMm
  ) {
    return {
      ok: false,
      error: `Recovered bounding box (${recoveredWidthMm} x ${recoveredDepthMm} x ${recoveredHeightMm} mm) deviates beyond tolerance ${expectedSpec.toleranceMm} mm from expected (${expectedSpec.widthMm} x ${expectedSpec.depthMm} x ${expectedSpec.heightMm} mm).`,
    };
  }

  return {
    ok: true,
    productId,
    productName,
    faceCount: 6,
    vertexCount: 8,
    recoveredWidthMm,
    recoveredDepthMm,
    recoveredHeightMm,
    recoveredToleranceMm,
    note: "Verified via independent ISO 10303-21:2016 AP214 ASCII B-rep parser (draft solid geometry exchange; not externally certified).",
  };
}

// --- I-12: Versioned API & Webhooks (Idempotency & Durable Ack) ---
export const API_VERSION = "2026-12-01" as const;
export const WEBHOOK_LOG_STORAGE_KEY = "xray.webhook-log.v1";

export interface WebhookEventInput {
  readonly eventType: string;
  readonly entityId: string;
  readonly revision: number;
}

export interface WebhookAckRecord {
  readonly idempotencyKey: string;
  readonly ackId: string;
  readonly apiVersion: string;
  readonly eventType: string;
  readonly entityId: string;
  readonly revision: number;
  readonly status: "acknowledged";
  readonly acknowledgedAt: string;
}

export interface WebhookDeliveryRecord {
  readonly idempotencyKey: string;
  readonly apiVersion: string;
  readonly eventType: string;
  readonly entityId: string;
  readonly revision: number;
  readonly attempt: number;
  readonly status: "retry-scheduled" | "acknowledged" | "deduplicated";
  readonly backoffMs: number;
  readonly ackId: string | null;
  readonly timestamp: string;
}

export interface WebhookLogState {
  readonly version: 1;
  readonly acks: Readonly<Record<string, WebhookAckRecord>>;
  readonly attempts: Readonly<Record<string, number>>;
  readonly deliveries: readonly WebhookDeliveryRecord[];
}

export function createEmptyWebhookLog(): WebhookLogState {
  return { version: 1, acks: {}, attempts: {}, deliveries: [] };
}

export function computeIdempotencyKey(
  apiVersion: string,
  eventType: string,
  entityId: string,
  revision: number,
): string {
  if (!apiVersion.trim() || !eventType.trim() || !entityId.trim()) {
    throw new Error("apiVersion, eventType, and entityId are required for idempotency key.");
  }
  if (!Number.isInteger(revision) || revision < 0) {
    throw new Error("revision must be a non-negative integer.");
  }
  const canonical = `${apiVersion.trim()}|${eventType.trim()}|${entityId.trim()}|${revision}`;
  const digest = sha256(new TextEncoder().encode(canonical));
  return Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function computeBackoffMs(attempt: number, baseMs = 500, capMs = 16000): number {
  return Math.min(capMs, baseMs * 2 ** Math.max(0, attempt - 1));
}

export function loadWebhookLog(storage?: Pick<Storage, "getItem"> | null): WebhookLogState {
  try {
    const store = storage ?? (typeof localStorage !== "undefined" ? localStorage : null);
    const raw = store?.getItem(WEBHOOK_LOG_STORAGE_KEY);
    if (!raw) return createEmptyWebhookLog();
    const parsed = JSON.parse(raw) as Partial<WebhookLogState>;
    if (
      parsed.version !== 1 ||
      !parsed.acks ||
      typeof parsed.acks !== "object" ||
      !parsed.attempts ||
      typeof parsed.attempts !== "object" ||
      !Array.isArray(parsed.deliveries)
    ) {
      return createEmptyWebhookLog();
    }
    return {
      version: 1,
      acks: parsed.acks,
      attempts: parsed.attempts,
      deliveries: parsed.deliveries,
    };
  } catch {
    return createEmptyWebhookLog();
  }
}

export function saveWebhookLog(
  state: WebhookLogState,
  storage?: Pick<Storage, "setItem"> | null,
): boolean {
  try {
    const store = storage ?? (typeof localStorage !== "undefined" ? localStorage : null);
    if (!store) return false;
    store.setItem(WEBHOOK_LOG_STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function dispatchWebhookEvent(
  state: WebhookLogState,
  input: WebhookEventInput,
  transportResult: "transient-503" | "200-ok",
  nowIso = new Date().toISOString(),
  storage?: Pick<Storage, "setItem"> | null,
): WebhookLogState {
  const idempotencyKey = computeIdempotencyKey(API_VERSION, input.eventType, input.entityId, input.revision);
  const existingAck = state.acks[idempotencyKey];

  if (existingAck && existingAck.status === "acknowledged") {
    const dedupDelivery: WebhookDeliveryRecord = {
      idempotencyKey,
      apiVersion: API_VERSION,
      eventType: input.eventType,
      entityId: input.entityId,
      revision: input.revision,
      attempt: 0,
      status: "deduplicated",
      backoffMs: 0,
      ackId: existingAck.ackId,
      timestamp: nowIso,
    };
    const nextState: WebhookLogState = {
      ...state,
      deliveries: [...state.deliveries, dedupDelivery],
    };
    saveWebhookLog(nextState, storage);
    return nextState;
  }

  const nextAttempt = (state.attempts[idempotencyKey] ?? 0) + 1;
  const nextAttempts = { ...state.attempts, [idempotencyKey]: nextAttempt };

  if (transportResult === "transient-503") {
    const backoffMs = computeBackoffMs(nextAttempt);
    const retryDelivery: WebhookDeliveryRecord = {
      idempotencyKey,
      apiVersion: API_VERSION,
      eventType: input.eventType,
      entityId: input.entityId,
      revision: input.revision,
      attempt: nextAttempt,
      status: "retry-scheduled",
      backoffMs,
      ackId: null,
      timestamp: nowIso,
    };
    const nextState: WebhookLogState = {
      ...state,
      attempts: nextAttempts,
      deliveries: [...state.deliveries, retryDelivery],
    };
    saveWebhookLog(nextState, storage);
    return nextState;
  }

  const ackId = `ack_${idempotencyKey.slice(0, 12)}`;
  const ackRecord: WebhookAckRecord = {
    idempotencyKey,
    ackId,
    apiVersion: API_VERSION,
    eventType: input.eventType,
    entityId: input.entityId,
    revision: input.revision,
    status: "acknowledged",
    acknowledgedAt: nowIso,
  };
  const ackDelivery: WebhookDeliveryRecord = {
    idempotencyKey,
    apiVersion: API_VERSION,
    eventType: input.eventType,
    entityId: input.entityId,
    revision: input.revision,
    attempt: nextAttempt,
    status: "acknowledged",
    backoffMs: 0,
    ackId,
    timestamp: nowIso,
  };
  const nextState: WebhookLogState = {
    ...state,
    acks: { ...state.acks, [idempotencyKey]: ackRecord },
    attempts: nextAttempts,
    deliveries: [...state.deliveries, ackDelivery],
  };
  saveWebhookLog(nextState, storage);
  return nextState;
}
