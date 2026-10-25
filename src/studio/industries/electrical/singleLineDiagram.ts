import { z } from "zod";

const idText = z.string().trim().min(1).max(200);
const referenceText = z.string().trim().min(1).max(500);
const optionalReferenceText = z.string().trim().max(500);
const phaseSchema = z.enum(["not stated", "L1", "L2", "L3", "3-phase"]);

const circuitSchema = z.object({
  circuitId: idText,
  boardId: idText,
  description: z.string().trim().max(500),
  sourceReference: referenceText,
}).strict();
const boardSchema = z.object({
  boardId: idText,
  totalWays: z.number().int().positive().max(1000),
  sourceReference: referenceText,
}).strict();
const assignmentSchema = z.object({
  boardId: idText,
  circuitId: idText,
  wayNumber: z.number().int().positive().max(1000),
  phase: z.enum(["L1", "L2", "L3", "not stated"]).optional(),
  sourceReference: optionalReferenceText.optional(),
}).strict();
const loadSchema = z.object({
  circuitId: idText,
  boardId: idText,
  connectedKw: z.number().finite().nonnegative().max(Number.MAX_SAFE_INTEGER),
  phase: phaseSchema.optional(),
  sourceReference: referenceText,
}).strict();

export const electricalSingleLineInputSchema = z.object({
  circuits: z.array(circuitSchema).min(1).max(1000),
  boards: z.array(boardSchema).max(100),
  assignments: z.array(assignmentSchema).max(2000),
  loads: z.array(loadSchema).max(500),
}).strict();

const MAX_DIAGRAM_ROWS = 300;
const WIDTH = 1100;
const ROW_HEIGHT = 96;
const NODE_HEIGHT = 62;
const NODE_X = { source: 20, board: 245, way: 435, circuit: 652, load: 872 } as const;
const NODE_WIDTH = { source: 198, board: 155, way: 200, circuit: 185, load: 220 } as const;
// The checker labels average about 0.51 em in SVG Arial; 0.53 em leaves room for wider glyph mixes.
const SVG_AVERAGE_GLYPH_WIDTH_EM = 0.53;
const SVG_TEXT_MARGIN_PX = 4;

type NodeKind = keyof typeof NODE_X;
type Parsed = z.infer<typeof electricalSingleLineInputSchema>;
type Branch = {
  circuitId: string;
  boardId: string;
  registered: boolean;
  description: string;
  sourceReference: string;
  assignments: Parsed["assignments"];
  assignmentKeys: Set<string>;
  loads: Parsed["loads"];
  referencedBoardIds: Set<string>;
};

function escapeXml(value: string): string {
  return value.replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&apos;" })[character]!);
}

function short(value: string, limit = 28): string {
  return value.length <= limit ? value : value.slice(0, limit - 3) + "...";
}

function estimatedSvgTextWidth(value: string, fontSize: number): number {
  return Array.from(value).length * fontSize * SVG_AVERAGE_GLYPH_WIDTH_EM;
}

function prefixWithinSvgWidth(value: string, maximumWidth: number, fontSize: number): string {
  const averageGlyphWidth = fontSize * SVG_AVERAGE_GLYPH_WIDTH_EM;
  const maxGlyphs = Math.max(0, Math.floor(maximumWidth / averageGlyphWidth));
  return Array.from(value).slice(0, maxGlyphs).join("").trimEnd();
}

function shortNodeText(value: string, width: number, fontSize: number, id: string): string {
  const maximumTextWidth = width - 18 - SVG_TEXT_MARGIN_PX;
  if (estimatedSvgTextWidth(value, fontSize) <= maximumTextWidth) return value;

  const suffix = id && value.endsWith(" - " + id) ? " - " + id : id && value === id ? id : "";
  const ellipsisWidth = fontSize * SVG_AVERAGE_GLYPH_WIDTH_EM * 3;
  if (suffix && estimatedSvgTextWidth(suffix, fontSize) + ellipsisWidth <= maximumTextWidth) {
    const description = value.slice(0, value.length - suffix.length);
    const prefixWidth = maximumTextWidth - estimatedSvgTextWidth(suffix, fontSize) - ellipsisWidth;
    return prefixWithinSvgWidth(description, prefixWidth, fontSize) + "..." + suffix;
  }

  const prefixWidth = maximumTextWidth - ellipsisWidth;
  return prefixWithinSvgWidth(value, prefixWidth, fontSize) + "...";
}

function kw(value: number): string {
  return Number(value.toFixed(3)).toString();
}

function node(kind: NodeKind, id: string, y: number, label: string, detail: string, title: string): string {
  const x = NODE_X[kind];
  const width = NODE_WIDTH[kind];
  const idAttribute = kind === "board"
    ? `data-board-id="${escapeXml(id)}"`
    : `data-circuit-id="${escapeXml(id)}"`;
  const labelClip = `diagram-label-${kind}-${y}`;
  const detailClip = `diagram-detail-${kind}-${y}`;
  return `<g data-node-kind="${kind}" ${idAttribute} aria-label="${escapeXml(title)}"><title>${escapeXml(title)}</title><defs><clipPath id="${labelClip}"><rect x="${x + 8}" y="${y + 7}" width="${width - 16}" height="20"/></clipPath><clipPath id="${detailClip}"><rect x="${x + 8}" y="${y + 30}" width="${width - 16}" height="18"/></clipPath></defs><rect class="node-shape ${kind}-shape" x="${x}" y="${y}" width="${width}" height="${NODE_HEIGHT}" rx="8"/><text class="node-label" clip-path="url(#${labelClip})" x="${x + 10}" y="${y + 24}">${escapeXml(shortNodeText(label, width, 12, id))}</text><text class="node-detail" clip-path="url(#${detailClip})" x="${x + 10}" y="${y + 44}">${escapeXml(shortNodeText(detail, width, 10, id))}</text></g>`;
}

function arrowLine(x1: number, y1: number, x2: number, y2: number, circuitId: string): string {
  return `<line data-circuit-id="${escapeXml(circuitId)}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#8293a5" stroke-width="2" marker-end="url(#arrow)"/>`;
}

function path(d: string, circuitId: string, arrow = false): string {
  return `<path data-circuit-id="${escapeXml(circuitId)}" d="${d}" fill="none" stroke="#8293a5" stroke-width="2"${arrow ? ' marker-end="url(#arrow)"' : ""}/>`;
}

function displayNotice(line: string): string {
  return `<text class="diagram-summary" x="20" y="0" font-size="11" fill="#18324b"><title>${escapeXml(line)}</title>${escapeXml(short(line, 150))}</text>`;
}

/** Creates a draft-only SVG view of the supplied circuit, board/way and load records. */
export function buildElectricalSingleLineDiagram(input: unknown): ElectricalSingleLineDiagramResult {
  const parsed = electricalSingleLineInputSchema.parse(input);
  const branchesByCircuit = new Map<string, Branch>();
  const duplicateCircuitIds: string[] = [];
  const duplicateAssignmentRows: string[] = [];
  const duplicateBoardIds: string[] = [];

  const newBranch = (circuitId: string, boardId: string, registered: boolean, description = "", sourceReference = ""): Branch => ({
    circuitId,
    boardId,
    registered,
    description,
    sourceReference,
    assignments: [],
    assignmentKeys: new Set(),
    loads: [],
    referencedBoardIds: new Set([boardId]),
  });

  for (const circuit of parsed.circuits) {
    const existing = branchesByCircuit.get(circuit.circuitId);
    if (existing) {
      duplicateCircuitIds.push(circuit.circuitId);
      existing.referencedBoardIds.add(circuit.boardId);
      continue;
    }
    branchesByCircuit.set(circuit.circuitId, newBranch(circuit.circuitId, circuit.boardId, true, circuit.description, circuit.sourceReference));
  }

  for (const assignment of parsed.assignments) {
    let branch = branchesByCircuit.get(assignment.circuitId);
    if (!branch) {
      branch = newBranch(assignment.circuitId, assignment.boardId, false);
      branchesByCircuit.set(assignment.circuitId, branch);
    }
    branch.referencedBoardIds.add(assignment.boardId);
    const key = `${assignment.boardId}\u0000${assignment.wayNumber}`;
    if (branch.assignmentKeys.has(key)) {
      duplicateAssignmentRows.push(`${assignment.circuitId} ${assignment.boardId} way ${assignment.wayNumber}`);
      continue;
    }
    branch.assignmentKeys.add(key);
    branch.assignments.push(assignment);
  }

  for (const load of parsed.loads) {
    let branch = branchesByCircuit.get(load.circuitId);
    if (!branch) {
      branch = newBranch(load.circuitId, load.boardId, false);
      branchesByCircuit.set(load.circuitId, branch);
    }
    branch.referencedBoardIds.add(load.boardId);
    branch.loads.push(load);
  }

  const branches = [...branchesByCircuit.values()];
  const boardRecords = new Map<string, Parsed["boards"][number]>();
  for (const board of parsed.boards) {
    if (boardRecords.has(board.boardId)) {
      duplicateBoardIds.push(board.boardId);
      continue;
    }
    boardRecords.set(board.boardId, board);
  }

  const boardIds = new Set(boardRecords.keys());
  for (const branch of branches) for (const boardId of branch.referencedBoardIds) boardIds.add(boardId);
  const boards = [...boardIds];
  const branchesByBoard = new Map<string, Branch[]>();
  const relatedByBoard = new Map<string, Branch[]>();
  for (const boardId of boards) {
    branchesByBoard.set(boardId, []);
    relatedByBoard.set(boardId, []);
  }
  for (const branch of branches) {
    branchesByBoard.get(branch.boardId)!.push(branch);
    for (const boardId of branch.referencedBoardIds) {
      if (boardId !== branch.boardId) relatedByBoard.get(boardId)!.push(branch);
    }
  }

  const groups = boards.map(boardId => ({
    boardId,
    branches: branchesByBoard.get(boardId) ?? [],
    relatedBranches: relatedByBoard.get(boardId) ?? [],
    board: boardRecords.get(boardId),
  }));
  const rowCount = groups.reduce((count, group) => count + Math.max(1, group.branches.length), 0);
  if (rowCount > MAX_DIAGRAM_ROWS) {
    return { status: "limit-exceeded", rowCount, message: `The single-line view is limited to ${MAX_DIAGRAM_ROWS} circuit or board rows; ${rowCount} rows are listed.` };
  }

  const rowCenters = new Map<string, number>();
  let rowIndex = 0;
  for (const group of groups) {
    if (group.branches.length === 0) {
      rowCenters.set(`board:${group.boardId}`, 28 + rowIndex * ROW_HEIGHT + NODE_HEIGHT / 2);
      rowIndex += 1;
      continue;
    }
    for (const branch of group.branches) {
      rowCenters.set(branch.circuitId, 28 + rowIndex * ROW_HEIGHT + NODE_HEIGHT / 2);
      rowIndex += 1;
    }
  }

  const noticeLines: string[] = [];
  const unlisted = branches.filter(branch => !branch.registered).map(branch => branch.circuitId);
  if (unlisted.length > 0) {
    const ids = unlisted.slice(0, 8).join(", ") + (unlisted.length > 8 ? `, and ${unlisted.length - 8} more` : "");
    noticeLines.push(`${unlisted.length} schedule circuit${unlisted.length === 1 ? " is" : "s are"} not in the circuit list: ${ids}. Each available load is drawn once; registry descriptions and source references are unavailable.`);
  }

  for (const group of groups) {
    if (group.branches.length === 0 && group.relatedBranches.length > 0) {
      const ids = [...new Set(group.relatedBranches.map(branch => branch.circuitId))];
      noticeLines.push(`Board ${group.boardId} is referenced by records for ${ids.join(", ")}, but no registry circuit is assigned to it; the board is shown once without duplicating a circuit load.`);
    } else if (group.branches.length === 0) {
      noticeLines.push(`Board ${group.boardId} has no listed circuit; its board record is shown once without a circuit branch.`);
    }
    if (!group.board) noticeLines.push(`Board ${group.boardId} is referenced by a circuit or schedule but has no board record; its source and way count are unavailable.`);
    const unlistedHere = group.branches.filter(branch => !branch.registered).map(branch => branch.circuitId);
    if (unlistedHere.length > 0) {
      noticeLines.push(`Board ${group.boardId} has no registered circuit for ${unlistedHere.join(", ")}; those schedule branches are shown as unlisted.`);
    }
    const multipleWays = group.branches.filter(branch => branch.assignments.length > 1);
    for (const branch of multipleWays) {
      noticeLines.push(`Circuit ${branch.circuitId} has ${branch.assignments.length} way records; they are shown together with its load drawn once.`);
    }
  }

  for (const branch of branches) {
    const otherBoards = [...branch.referencedBoardIds].filter(boardId => boardId !== branch.boardId);
    if (branch.registered && otherBoards.length > 0) {
      noticeLines.push(`Circuit ${branch.circuitId} is listed under ${branch.boardId}; its way or load records also name ${otherBoards.join(", ")}.`);
    }
    if (branch.loads.length > 1) {
      noticeLines.push(`Circuit ${branch.circuitId} has ${branch.loads.length} load schedule records; their values are summed once in its single load node.`);
    }
  }

  if (duplicateCircuitIds.length > 0) noticeLines.push(`Duplicate circuit registry records were not drawn twice: ${[...new Set(duplicateCircuitIds)].join(", ")}.`);
  if (duplicateAssignmentRows.length > 0) noticeLines.push(`Duplicate way assignments were not drawn twice: ${[...new Set(duplicateAssignmentRows)].join(", ")}.`);
  if (duplicateBoardIds.length > 0) noticeLines.push(`Duplicate board records were drawn once: ${[...new Set(duplicateBoardIds)].join(", ")}.`);

  const scheduleLoadKw = parsed.loads.reduce((sum, load) => sum + load.connectedKw, 0);
  const diagramLoadKw = branches.reduce((sum, branch) => sum + branch.loads.reduce((branchTotal, load) => branchTotal + load.connectedKw, 0), 0);
  const totalLine = `Diagram load total ${kw(diagramLoadKw)} kW; load schedule total ${kw(scheduleLoadKw)} kW.${Math.abs(diagramLoadKw - scheduleLoadKw) < 1e-9 ? " Totals match." : " Totals differ; read the notes below."}`;
  noticeLines.unshift(totalLine);

  const height = Math.max(96, 34 + rowCount * ROW_HEIGHT + 26 + noticeLines.length * 20);
  const connectors: string[] = [];
  const nodes: string[] = [];
  for (const group of groups) {
    const branchCenters = group.branches.map(branch => rowCenters.get(branch.circuitId)!);
    const boardCenter = branchCenters.length > 0
      ? branchCenters[Math.floor((branchCenters.length - 1) / 2)]
      : rowCenters.get(`board:${group.boardId}`)!;
    const boardDetail = group.board
      ? `${group.board.totalWays} ways; ${group.board.sourceReference}`
      : "No board record is listed";
    nodes.push(node("board", group.boardId, boardCenter - NODE_HEIGHT / 2, `Board ${group.boardId}`, boardDetail, `Board ${group.boardId}. ${boardDetail}`));

    if (group.branches.length === 0) {
      const yCenter = boardCenter;
      connectors.push(arrowLine(NODE_X.board + NODE_WIDTH.board, yCenter, NODE_X.way, yCenter, ""));
      const label = group.relatedBranches.length > 0 ? "Referenced by schedule records" : "No listed circuit";
      const detail = group.relatedBranches.length > 0 ? [...new Set(group.relatedBranches.map(branch => branch.circuitId))].join(", ") : "Board record only";
      const title = group.relatedBranches.length > 0
        ? `Board ${group.boardId} is referenced by ${detail}; it is shown once without a duplicate circuit or load branch.`
        : `Board ${group.boardId} has no listed circuit; this board record is shown without a circuit branch.`;
      nodes.push(node("way", "", yCenter - NODE_HEIGHT / 2, label, detail, title));
      continue;
    }

    const busX = NODE_X.board + NODE_WIDTH.board + 20;
    connectors.push(path(`M${NODE_X.board + NODE_WIDTH.board},${boardCenter} H${busX}`, ""));
    if (branchCenters.length > 1) connectors.push(path(`M${busX},${Math.min(...branchCenters)} V${Math.max(...branchCenters)}`, ""));
    for (const branch of group.branches) {
      const yCenter = rowCenters.get(branch.circuitId)!;
      connectors.push(path(`M${NODE_X.source + NODE_WIDTH.source},${yCenter} H${NODE_X.board - 15} V${boardCenter} H${NODE_X.board}`, branch.circuitId, true));
      connectors.push(arrowLine(busX, yCenter, NODE_X.way, yCenter, branch.circuitId));
      connectors.push(arrowLine(NODE_X.way + NODE_WIDTH.way, yCenter, NODE_X.circuit, yCenter, branch.circuitId));
      connectors.push(arrowLine(NODE_X.circuit + NODE_WIDTH.circuit, yCenter, NODE_X.load, yCenter, branch.circuitId));

      const sourceLabel = branch.registered ? `Source - ${branch.circuitId}` : `Source not listed - ${branch.circuitId}`;
      const sourceDetail = branch.registered ? branch.sourceReference : "Circuit list record unavailable";
      const sourceTitle = branch.registered
        ? `Source reference for circuit ${branch.circuitId}: ${branch.sourceReference}`
        : `Unlisted circuit ${branch.circuitId} is not in the circuit list. This branch uses load and way schedule records only.`;
      nodes.push(node("source", branch.circuitId, yCenter - NODE_HEIGHT / 2, sourceLabel, sourceDetail, sourceTitle));

      const ways = branch.assignments;
      const wayLabel = ways.length === 0
        ? `Way not assigned - ${branch.circuitId}`
        : ways.length === 1
          ? `Way ${ways[0].wayNumber} on ${ways[0].boardId} - ${branch.circuitId}`
          : `Ways ${ways.map(way => `${way.boardId} ${way.wayNumber}`).join(", ")} - ${branch.circuitId}`;
      const phases = [...new Set(ways.map(way => way.phase ?? "not stated"))];
      const waySources = [...new Set(ways.map(way => way.sourceReference).filter((reference): reference is string => Boolean(reference)))];
      const wayDetail = ways.length === 0
        ? "No way record supplied"
        : `Phase${phases.length === 1 ? "" : "s"} ${phases.join(", ")}${waySources.length > 0 ? `; ${waySources.join(", ")}` : ""}`;
      const wayTitle = ways.length === 0
        ? `No way assignment is supplied for circuit ${branch.circuitId}.`
        : `${wayLabel}. ${wayDetail}. Registry board ${branch.boardId}.`;
      nodes.push(node("way", branch.circuitId, yCenter - NODE_HEIGHT / 2, wayLabel, wayDetail, wayTitle));

      const circuitLabel = branch.registered ? `Circuit ${branch.circuitId}` : `Circuit ${branch.circuitId} (unlisted)`;
      const circuitDetail = branch.description || (branch.registered ? "Description not supplied" : "Not in the circuit list");
      const circuitTitle = branch.registered
        ? `Circuit ${branch.circuitId}. ${circuitDetail}`
        : `Unlisted circuit ${branch.circuitId} is not in the circuit list. Its schedule load and ways are shown; no circuit description or source record is supplied.`;
      nodes.push(node("circuit", branch.circuitId, yCenter - NODE_HEIGHT / 2, circuitLabel, circuitDetail, circuitTitle));

      const loads = branch.loads;
      const loadTotal = loads.reduce((sum, load) => sum + load.connectedKw, 0);
      const loadBoards = [...new Set(loads.map(load => load.boardId))];
      const loadPhases = [...new Set(loads.map(load => load.phase ?? "not stated"))];
      const loadSources = [...new Set(loads.map(load => load.sourceReference))];
      const loadLabel = loads.length > 0 ? `${kw(loadTotal)} kW on ${loadBoards.join(", ")} - ${branch.circuitId}` : `Load not supplied - ${branch.circuitId}`;
      const loadDetail = loads.length > 0
        ? `Phase ${loadPhases.join(", ")}; ${loadSources.join(", ")}`
        : "Connected load is unknown";
      const loadTitle = loads.length > 0
        ? `Load for circuit ${branch.circuitId}: ${loads.map(load => `${kw(load.connectedKw)} kW on ${load.boardId}; phase ${load.phase ?? "not stated"}; source ${load.sourceReference}`).join(". ")}.`
        : `No connected load is supplied for circuit ${branch.circuitId}.`;
      nodes.push(node("load", branch.circuitId, yCenter - NODE_HEIGHT / 2, loadLabel, loadDetail, loadTitle));
    }
  }

  const summaryStartY = 34 + rowCount * ROW_HEIGHT + 18;
  const summaries = noticeLines.map((line, index) => displayNotice(line).replace('y="0"', `y="${summaryStartY + index * 20}"`));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${height}" viewBox="0 0 ${WIDTH} ${height}" role="img" aria-labelledby="electrical-diagram-title electrical-diagram-desc"><title id="electrical-diagram-title">Electrical single-line view from entered records</title><desc id="electrical-diagram-desc">Each circuit and connected load is drawn once. Boards are shown once and schedule records without a circuit-list entry are identified in the notes. This draft view does not read or verify a drawing.</desc><defs><marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#8293a5"/></marker><style>text{font-family:Arial,sans-serif}.node-shape{fill:#fff;stroke:#52677e;stroke-width:1.5}.source-shape{stroke:#227a72}.board-shape{stroke:#31577a}.way-shape{stroke:#8b6b25}.circuit-shape{stroke:#694b8a}.load-shape{stroke:#227a72}.node-label{font-size:12px;font-weight:700;fill:#18324b}.node-detail{font-size:10px;fill:#52677e}.diagram-summary{font-size:11px;font-weight:600}</style></defs><rect width="100%" height="100%" fill="#f6f8fb"/>${connectors.join("")}${nodes.join("")}${summaries.join("")}</svg>`;
  const boardOnlyCount = groups.filter(group => group.branches.length === 0).length;
  const nodeCount = boards.length + branches.length * 4 + boardOnlyCount;
  return { status: "ready", svg, rowCount, nodeCount, loadTotalKw: Number(diagramLoadKw.toFixed(3)) };
}

export type ElectricalSingleLineDiagramResult =
  | { status: "ready"; svg: string; rowCount: number; nodeCount: number; loadTotalKw: number }
  | { status: "limit-exceeded"; message: string; rowCount: number };
