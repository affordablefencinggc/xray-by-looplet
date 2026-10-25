import { z } from "zod";

const idText = z.string().trim().min(1).max(200);
const referenceText = z.string().trim().min(1).max(500);
const optionalReferenceText = z.string().trim().max(500);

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
const NODE_X = { source: 20, board: 245, way: 435, circuit: 640, load: 860 } as const;
const NODE_WIDTH = { source: 190, board: 155, way: 170, circuit: 185, load: 220 } as const;

type NodeKind = keyof typeof NODE_X;

function escapeXml(value: string): string {
  return value.replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&apos;" })[character]!);
}

function short(value: string, limit = 28): string {
  return value.length <= limit ? value : value.slice(0, limit - 3) + "...";
}

function node(kind: NodeKind, circuitId: string, y: number, label: string, detail: string, title: string): string {
  const x = NODE_X[kind];
  const width = NODE_WIDTH[kind];
  return `<g data-node-kind="${kind}" data-circuit-id="${escapeXml(circuitId)}" aria-label="${escapeXml(title)}"><title>${escapeXml(title)}</title><rect class="node-shape ${kind}-shape" x="${x}" y="${y}" width="${width}" height="${NODE_HEIGHT}" rx="8"/><text class="node-label" x="${x + 10}" y="${y + 24}">${escapeXml(label)}</text><text class="node-detail" x="${x + 10}" y="${y + 44}">${escapeXml(short(detail))}</text></g>`;
}

function connector(from: NodeKind, to: NodeKind, y: number, circuitId: string): string {
  const x1 = NODE_X[from] + NODE_WIDTH[from];
  const x2 = NODE_X[to];
  const centerY = y + NODE_HEIGHT / 2;
  return `<line data-circuit-id="${escapeXml(circuitId)}" x1="${x1}" y1="${centerY}" x2="${x2}" y2="${centerY}" stroke="#8293a5" stroke-width="2" marker-end="url(#arrow)"/>`;
}

export type ElectricalSingleLineDiagramResult =
  | { status: "ready"; svg: string; rowCount: number; nodeCount: number }
  | { status: "limit-exceeded"; message: string; rowCount: number };

/** Creates a draft-only SVG view of the circuit, board/way and connected-load records supplied by the user. */
export function buildElectricalSingleLineDiagram(input: unknown): ElectricalSingleLineDiagramResult {
  const parsed = electricalSingleLineInputSchema.parse(input);
  const assignmentsByCircuit = new Map<string, typeof parsed.assignments>();
  const loadsByCircuit = new Map<string, typeof parsed.loads>();
  const boardsById = new Map(parsed.boards.map(board => [board.boardId, board]));
  for (const assignment of parsed.assignments) assignmentsByCircuit.set(assignment.circuitId, [...(assignmentsByCircuit.get(assignment.circuitId) ?? []), assignment]);
  for (const load of parsed.loads) loadsByCircuit.set(load.circuitId, [...(loadsByCircuit.get(load.circuitId) ?? []), load]);

  const rowCount = parsed.circuits.reduce((count, circuit) => count + Math.max(1, assignmentsByCircuit.get(circuit.circuitId)?.length ?? 0), 0);
  if (rowCount > MAX_DIAGRAM_ROWS) {
    return { status: "limit-exceeded", rowCount, message: `The single-line view is limited to ${MAX_DIAGRAM_ROWS} circuit-way rows; ${rowCount} rows are listed.` };
  }

  const height = Math.max(96, 34 + rowCount * ROW_HEIGHT);
  const rows: string[] = [];
  let rowIndex = 0;
  for (const circuit of parsed.circuits) {
    const assignments = assignmentsByCircuit.get(circuit.circuitId) ?? [];
    const rowAssignments = assignments.length > 0 ? assignments : [null];
    const load = loadsByCircuit.get(circuit.circuitId)?.[0];
    const registryBoard = boardsById.get(circuit.boardId);
    for (const assignment of rowAssignments) {
      const y = 28 + rowIndex * ROW_HEIGHT;
      const wayLabel = assignment ? `Way ${assignment.wayNumber} on ${assignment.boardId} - ${circuit.circuitId}` : `Way not assigned - ${circuit.circuitId}`;
      const wayDetail = assignment
        ? `${assignment.phase ?? "Phase not stated"}${assignment.boardId !== circuit.boardId ? `; registry board ${circuit.boardId}` : ""}${assignment.sourceReference ? `; ${assignment.sourceReference}` : ""}`
        : "No way record supplied";
      const loadLabel = load ? `${load.connectedKw} kW on ${load.boardId} - ${circuit.circuitId}` : `Load not supplied - ${circuit.circuitId}`;
      const loadDetail = load ? load.sourceReference : "Connected load is unknown";
      const boardDetail = registryBoard ? `${registryBoard.totalWays} ways; ${registryBoard.sourceReference}` : "Board is not listed in the way schedule";
      rows.push(connector("source", "board", y, circuit.circuitId));
      rows.push(connector("board", "way", y, circuit.circuitId));
      rows.push(connector("way", "circuit", y, circuit.circuitId));
      rows.push(connector("circuit", "load", y, circuit.circuitId));
      rows.push(node("source", circuit.circuitId, y, `Source - ${circuit.circuitId}`, circuit.sourceReference, `Source reference for circuit ${circuit.circuitId}: ${circuit.sourceReference}`));
      rows.push(node("board", circuit.circuitId, y, `Board ${circuit.boardId} - ${circuit.circuitId}`, boardDetail, `Registry board ${circuit.boardId} for circuit ${circuit.circuitId}. ${boardDetail}`));
      rows.push(node("way", circuit.circuitId, y, wayLabel, wayDetail, `${wayLabel}. ${wayDetail}`));
      rows.push(node("circuit", circuit.circuitId, y, `Circuit ${circuit.circuitId}`, circuit.description || "Description not supplied", `Circuit ${circuit.circuitId}. ${circuit.description}`));
      rows.push(node("load", circuit.circuitId, y, loadLabel, loadDetail, `${loadLabel}. ${loadDetail}`));
      rowIndex += 1;
    }
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${height}" viewBox="0 0 ${WIDTH} ${height}" role="img" aria-labelledby="electrical-diagram-title electrical-diagram-desc"><title id="electrical-diagram-title">Electrical single-line view from entered records</title><desc id="electrical-diagram-desc">Each branch shows the entered circuit source reference, registry board, recorded way, circuit and connected load. This is a draft view; it does not read or verify a drawing.</desc><defs><marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#8293a5"/></marker><style>text{font-family:Arial,sans-serif}.node-shape{fill:#fff;stroke:#52677e;stroke-width:1.5}.source-shape{stroke:#227a72}.board-shape{stroke:#31577a}.way-shape{stroke:#8b6b25}.circuit-shape{stroke:#694b8a}.load-shape{stroke:#227a72}.node-label{font-size:12px;font-weight:700;fill:#18324b}.node-detail{font-size:10px;fill:#52677e}</style></defs><rect width="100%" height="100%" fill="#f6f8fb"/>${rows.join("")}</svg>`;
  return { status: "ready", svg, rowCount, nodeCount: rowCount * 5 };
}