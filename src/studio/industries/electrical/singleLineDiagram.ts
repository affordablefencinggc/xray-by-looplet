import { z } from "zod";
import { electricalBoardFeedsSchema } from "./loadSchedule.ts";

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
  feedType: z.enum(["not stated", "supply", "board"]).default("not stated"),
  feedFromBoardId: z.string().trim().max(200).default(""),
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
// Adobe Helvetica AFM StandardEncoding advances are in 1/1000 em; Arial is the metric-compatible SVG fallback.
// Unknown code points conservatively use 1000/1000 em so unlisted glyphs never understate line width.
const SVG_GLYPH_ADVANCE_1000: Readonly<Record<string, number>> = Object.freeze({
  " ": 278, "!": 278, "\"": 355, "#": 556, "$": 556, "%": 889, "&": 667, "'": 191, "(": 333, ")": 333, "*": 389,
  "+": 584, ",": 278, "-": 333, ".": 278, "/": 278,
  "0": 556, "1": 556, "2": 556, "3": 556, "4": 556, "5": 556, "6": 556, "7": 556, "8": 556, "9": 556,
  ":": 278, ";": 278, "<": 584, "=": 584, ">": 584, "?": 556, "@": 1015,
  A: 667, B: 667, C: 722, D: 722, E: 667, F: 611, G: 778, H: 722, I: 278, J: 500, K: 667, L: 556, M: 833,
  N: 722, O: 778, P: 667, Q: 778, R: 722, S: 667, T: 611, U: 722, V: 667, W: 944, X: 667, Y: 667, Z: 611,
  "[": 278, "\\": 278, "]": 278, "^": 469, _: 556, "`": 333,
  a: 556, b: 556, c: 500, d: 556, e: 556, f: 278, g: 556, h: 556, i: 222, j: 222, k: 500, l: 222, m: 833,
  n: 556, o: 556, p: 556, q: 556, r: 333, s: 500, t: 278, u: 556, v: 500, w: 722, x: 500, y: 500, z: 500,
  "{": 334, "|": 260, "}": 334, "~": 584,
});
// The node labels are drawn bold (.node-label is font-weight 700 in the SVG style), so they are sized with the Helvetica-Bold AFM advances (1/1000 em) for the printable ASCII characters from space (code 32)
// to tilde (code 126), in code order. Arial Bold is metric-compatible and a browser measures the same numbers (proof/growth/2026-11-08-n01-fix-labels/probe/bold-advances.mjs). The regular table above sizes the
// details, which are not bold. Bold text is 2 to 7 percent wider than regular, more than the safety margin below covers, which is how an unlisted circuit id came to be cut at the end of its source label.
const SVG_BOLD_ADVANCE_ASCII_1000: readonly number[] = Object.freeze([278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584]);

function svgGlyphAdvance(character: string, bold: boolean): number {
  if (!bold) return SVG_GLYPH_ADVANCE_1000[character] ?? 1000;
  const code = character.codePointAt(0) ?? 0;
  return code >= 32 && code <= 126 ? SVG_BOLD_ADVANCE_ASCII_1000[code - 32]! : 1000;
}
const SVG_TEXT_HORIZONTAL_INSET_PX = 10;
const SVG_TEXT_METRIC_SAFETY_PX = 4;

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
type SvgLabelPriority = {
  primary: string;
  identity: string;
  identitySeparator?: string;
  context?: string;
  trailing?: string;
};

/**
 * XML 1.0 cannot hold most control characters (a vertical tab, a form feed, a backspace) or a lone surrogate, and a circuit id can carry one from a paste out of a PDF or a spreadsheet. An SVG with one in it
 * opens on screen (the page's HTML parser forgives it) but not in a strict reader, and Export diagram SVG writes this same text. Each such character is drawn as the replacement character instead.
 */
function xmlSafe(value: string): string {
  let safe = "";
  for (const character of value) {
    const code = character.codePointAt(0)!;
    const legal = code === 0x09 || code === 0x0a || code === 0x0d || (code >= 0x20 && code <= 0xd7ff) || (code >= 0xe000 && code <= 0xfffd) || (code >= 0x10000 && code <= 0x10ffff);
    safe += legal ? character : String.fromCharCode(0xfffd);
  }
  return safe;
}

function escapeXml(value: string): string {
  return xmlSafe(value).replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&apos;" })[character]!);
}

function short(value: string, limit = 28): string {
  return value.length <= limit ? value : value.slice(0, limit - 3) + "...";
}

function measuredSvgTextWidth(value: string, fontSize: number, bold = false): number {
  const advances = Array.from(value).reduce((sum, character) => sum + svgGlyphAdvance(character, bold), 0);
  return advances * fontSize / 1000;
}

function prefixWithinSvgWidth(value: string, maximumWidth: number, fontSize: number, bold = false): string {
  let prefix = "";
  for (const character of Array.from(value)) {
    if (measuredSvgTextWidth(prefix + character + "...", fontSize, bold) > maximumWidth) break;
    prefix += character;
  }
  return prefix.trimEnd();
}

function shortenSvgIdentity(identity: string, maximumWidth: number, fontSize: number, bold = false): string {
  if (measuredSvgTextWidth(identity, fontSize, bold) <= maximumWidth) return identity;
  const characters = Array.from(identity);
  const ellipsisWidth = measuredSvgTextWidth("...", fontSize, bold);
  if (maximumWidth <= ellipsisWidth) return "...";

  const halfWidth = (maximumWidth - ellipsisWidth) / 2;
  const head: string[] = [];
  const tail: string[] = [];
  let headIndex = 0;
  let tailIndex = characters.length - 1;
  let headWidth = 0;
  let tailWidth = 0;
  while (headIndex <= tailIndex) {
    let progressed = false;
    const nextHead = characters[headIndex];
    const nextHeadWidth = measuredSvgTextWidth(nextHead, fontSize, bold);
    if (headWidth + nextHeadWidth <= halfWidth) {
      head.push(nextHead);
      headWidth += nextHeadWidth;
      headIndex += 1;
      progressed = true;
    }
    const nextTail = characters[tailIndex];
    const nextTailWidth = measuredSvgTextWidth(nextTail, fontSize, bold);
    if (headIndex <= tailIndex && tailWidth + nextTailWidth <= halfWidth) {
      tail.unshift(nextTail);
      tailWidth += nextTailWidth;
      tailIndex -= 1;
      progressed = true;
    }
    if (!progressed) break;
  }

  return `${head.join("")}...${tail.join("")}`;
}

function shortPriorityNodeText(maximumWidth: number, fontSize: number, priority: SvgLabelPriority, bold = false): string {
  const separator = priority.identitySeparator ?? " - ";
  const full = `${priority.primary}${priority.context ? ` ${priority.context}` : ""}${separator}${priority.identity}${priority.trailing ?? ""}`;
  if (measuredSvgTextWidth(full, fontSize, bold) <= maximumWidth) return full;

  // Keep load quantity/units or way numbers first, then the circuit identity; the board hint is expendable.
  const withoutContext = `${priority.primary}${separator}${priority.identity}${priority.trailing ?? ""}`;
  if (measuredSvgTextWidth(withoutContext, fontSize, bold) <= maximumWidth) return withoutContext;

  const withTrailingPrefix = priority.primary + separator;
  const trailingWidth = measuredSvgTextWidth(priority.trailing ?? "", fontSize, bold);
  const identityWidth = maximumWidth - measuredSvgTextWidth(withTrailingPrefix, fontSize, bold) - trailingWidth;
  const shortenedIdentity = shortenSvgIdentity(priority.identity, identityWidth, fontSize, bold);
  const shortenedWithTrailing = `${withTrailingPrefix}${shortenedIdentity}${priority.trailing ?? ""}`;
  if (measuredSvgTextWidth(shortenedWithTrailing, fontSize, bold) <= maximumWidth) return shortenedWithTrailing;

  const withoutTrailingWidth = maximumWidth - measuredSvgTextWidth(withTrailingPrefix, fontSize, bold);
  const shortenedWithoutTrailing = `${withTrailingPrefix}${shortenSvgIdentity(priority.identity, withoutTrailingWidth, fontSize, bold)}`;
  if (measuredSvgTextWidth(shortenedWithoutTrailing, fontSize, bold) <= maximumWidth) return shortenedWithoutTrailing;

  // Extremely long high-priority prefixes remain intact; the final SVG textLength clamp is the last safety net.
  return priority.primary;
}

function shortNodeText(value: string, maximumWidth: number, fontSize: number, priority?: SvgLabelPriority, bold = false): string {
  if (measuredSvgTextWidth(value, fontSize, bold) <= maximumWidth) return value;
  if (priority) return shortPriorityNodeText(maximumWidth, fontSize, priority, bold);
  return prefixWithinSvgWidth(value, maximumWidth, fontSize, bold) + "...";
}

function svgTextFitAttributes(value: string, maximumWidth: number, fontSize: number, bold = false): string {
  const measuredWidth = measuredSvgTextWidth(value, fontSize, bold);
  if (measuredWidth <= maximumWidth) return "";
  const textLength = Math.min(measuredWidth, maximumWidth);
  return ` textLength="${Number(textLength.toFixed(3))}" lengthAdjust="spacingAndGlyphs"`;
}

function kw(value: number): string {
  return Number(value.toFixed(3)).toString();
}

function node(kind: NodeKind, id: string, y: number, label: string, detail: string, title: string, labelPriority?: SvgLabelPriority): string {
  const x = NODE_X[kind];
  const width = NODE_WIDTH[kind];
  const labelMaximumWidth = width - SVG_TEXT_HORIZONTAL_INSET_PX * 2;
  const detailMaximumWidth = labelMaximumWidth;
  const labelSizingWidth = Math.max(0, labelMaximumWidth - SVG_TEXT_METRIC_SAFETY_PX);
  const detailSizingWidth = Math.max(0, detailMaximumWidth - SVG_TEXT_METRIC_SAFETY_PX);
  const visibleLabel = shortNodeText(label, labelSizingWidth, 12, labelPriority, true);
  const visibleDetail = shortNodeText(detail, detailSizingWidth, 10);
  const idAttribute = kind === "board"
    ? `data-board-id="${escapeXml(id)}"`
    : `data-circuit-id="${escapeXml(id)}"`;
  const labelClip = `diagram-label-${kind}-${y}`;
  const detailClip = `diagram-detail-${kind}-${y}`;
  const labelFit = svgTextFitAttributes(visibleLabel, labelMaximumWidth, 12, true);
  const detailFit = svgTextFitAttributes(visibleDetail, detailMaximumWidth, 10);
  return `<g data-node-kind="${kind}" ${idAttribute} aria-label="${escapeXml(title)}"><title>${escapeXml(title)}</title><defs><clipPath id="${labelClip}"><rect x="${x + 8}" y="${y + 7}" width="${width - 16}" height="20"/></clipPath><clipPath id="${detailClip}"><rect x="${x + 8}" y="${y + 30}" width="${width - 16}" height="18"/></clipPath></defs><rect class="node-shape ${kind}-shape" x="${x}" y="${y}" width="${width}" height="${NODE_HEIGHT}" rx="8"/><text class="node-label" clip-path="url(#${labelClip})" x="${x + SVG_TEXT_HORIZONTAL_INSET_PX}" y="${y + 24}"${labelFit}>${escapeXml(visibleLabel)}</text><text class="node-detail" clip-path="url(#${detailClip})" x="${x + SVG_TEXT_HORIZONTAL_INSET_PX}" y="${y + 44}"${detailFit}>${escapeXml(visibleDetail)}</text></g>`;
}

function arrowLine(x1: number, y1: number, x2: number, y2: number, circuitId: string): string {
  return `<line data-circuit-id="${escapeXml(circuitId)}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#5c5347" stroke-width="2" marker-end="url(#arrow)"/>`;
}

function path(d: string, circuitId: string, arrow = false): string {
  return `<path data-circuit-id="${escapeXml(circuitId)}" d="${d}" fill="none" stroke="#5c5347" stroke-width="2"${arrow ? ' marker-end="url(#arrow)"' : ""}/>`;
}

function displayNotice(line: string): string {
  return `<text class="diagram-summary" x="20" y="0" font-size="11" fill="#1c1812"><title>${escapeXml(line)}</title>${escapeXml(short(line, 150))}</text>`;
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
  const boardFeeds = electricalBoardFeedsSchema.parse([...boardRecords.values()].map((board) => ({
    boardId: board.boardId,
    feedType: board.feedType,
    feedFromBoardId: board.feedFromBoardId,
  })));
  const feedByBoard = new Map(boardFeeds.map((feed) => [feed.boardId, feed]));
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

  const feedChildren = new Map<string, string[]>();
  for (const feed of boardFeeds) {
    if (feed.feedType !== "board") continue;
    const children = feedChildren.get(feed.feedFromBoardId) ?? [];
    children.push(feed.boardId);
    feedChildren.set(feed.feedFromBoardId, children);
  }
  const feedDepth = new Map<string, number>();
  const feedBoardOrder: string[] = [];
  const addFeedDescendants = (boardId: string, depth: number) => {
    if (feedDepth.has(boardId)) return;
    feedDepth.set(boardId, depth);
    feedBoardOrder.push(boardId);
    for (const childId of feedChildren.get(boardId) ?? []) addFeedDescendants(childId, depth + 1);
  };
  for (const feed of boardFeeds) if (feed.feedType === "supply") addFeedDescendants(feed.boardId, 1);
  const feedLaneHeight = feedBoardOrder.length > 0 ? 46 + feedBoardOrder.length * 52 : 0;

  const rowCenters = new Map<string, number>();
  let rowIndex = 0;
  for (const group of groups) {
    if (group.branches.length === 0) {
      rowCenters.set(`board:${group.boardId}`, 28 + feedLaneHeight + rowIndex * ROW_HEIGHT + NODE_HEIGHT / 2);
      rowIndex += 1;
      continue;
    }
    for (const branch of group.branches) {
      rowCenters.set(branch.circuitId, 28 + feedLaneHeight + rowIndex * ROW_HEIGHT + NODE_HEIGHT / 2);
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
  const unstatedSupplyBoards = boardFeeds.filter((feed) => feed.feedType === "not stated").map((feed) => feed.boardId);
  const supplyPathBoardIds = new Set(feedBoardOrder);
  const boardsWithoutStatedSupply = [...new Set([
    ...unstatedSupplyBoards,
    ...boardFeeds.filter((feed) => feed.feedType === "board" && !supplyPathBoardIds.has(feed.boardId)).map((feed) => feed.boardId),
  ])];
  if (boardsWithoutStatedSupply.length > 0) {
    noticeLines.push(`No supply stated for boards: ${boardsWithoutStatedSupply.join(", ")}.`);
  }
  if (feedBoardOrder.length > 0) noticeLines.push("The stated supply-to-board feed path is drawn above the circuit branches.");

  const scheduleLoadKw = parsed.loads.reduce((sum, load) => sum + load.connectedKw, 0);
  const diagramLoadKw = branches.reduce((sum, branch) => sum + branch.loads.reduce((branchTotal, load) => branchTotal + load.connectedKw, 0), 0);
  const totalLine = `Diagram load total ${kw(diagramLoadKw)} kW; load schedule total ${kw(scheduleLoadKw)} kW.${Math.abs(diagramLoadKw - scheduleLoadKw) < 1e-9 ? " Totals match." : " Totals differ; read the notes below."}`;
  noticeLines.unshift(totalLine);

  const height = Math.max(96, 34 + feedLaneHeight + rowCount * ROW_HEIGHT + 26 + noticeLines.length * 20);
  const connectors: string[] = [];
  const nodes: string[] = [];

  const feedConnectors: string[] = [];
  const feedNodes: string[] = [];
  if (feedBoardOrder.length > 0) {
    const baseY = 24;
    const nodeHeight = 34;
    const maxDepth = Math.max(...feedDepth.values());
    const horizontalSpacing = Math.min(175, (WIDTH - 270) / Math.max(1, maxDepth - 1));
    const boardNodeWidth = Math.max(48, Math.min(135, horizontalSpacing - 14));
    const xForBoard = (boardId: string) => 135 + ((feedDepth.get(boardId) ?? 1) - 1) * horizontalSpacing;
    const yForBoard = (boardId: string) => baseY + feedBoardOrder.indexOf(boardId) * 52;
    const roots = boardFeeds.filter((feed) => feed.feedType === "supply");
    const rootCenters = roots.map((feed) => yForBoard(feed.boardId) + nodeHeight / 2);
    const supplyCenterY = rootCenters.reduce((sum, center) => sum + center, 0) / rootCenters.length;
    const supplyX = 20;
    const supplyWidth = 95;
    const supplyY = supplyCenterY - nodeHeight / 2;
    feedNodes.push(`<g data-feed-node="supply" aria-label="Supply"><title>Supply</title><rect x="${supplyX}" y="${supplyY}" width="${supplyWidth}" height="${nodeHeight}" rx="7" fill="#ffffff" stroke="#567674" stroke-width="1.5"/><text x="${supplyX + supplyWidth / 2}" y="${supplyY + 22}" text-anchor="middle" font-size="11" font-weight="700" fill="#1c1812">Supply</text></g>`);
    for (const feed of roots) {
      const boardX = xForBoard(feed.boardId);
      const boardY = yForBoard(feed.boardId);
      const rootCount = roots.length;
      const route = rootCount === 1
        ? `M${supplyX + supplyWidth},${supplyCenterY} H${boardX}`
        : `M${supplyX + supplyWidth},${supplyCenterY} H125 V${boardY + nodeHeight / 2} H${boardX}`;
      feedConnectors.push(`<path data-feed-edge="supply-to-board" data-board-id="${escapeXml(feed.boardId)}" d="${route}" fill="none" stroke="#567674" stroke-width="2" marker-end="url(#arrow)"/>`);
    }
    for (const boardId of feedBoardOrder) {
      const feed = feedByBoard.get(boardId)!;
      const x = xForBoard(boardId);
      const y = yForBoard(boardId);
      const label = `Board ${boardId}`;
      const visible = shortNodeText(label, boardNodeWidth - 12, 11, { primary: "Board", identity: boardId, identitySeparator: " " }, true);
      const fit = svgTextFitAttributes(visible, boardNodeWidth - 10, 11, true);
      feedNodes.push(`<g data-feed-node="board" data-board-id="${escapeXml(boardId)}" aria-label="${escapeXml(label)}"><title>${escapeXml(label)}</title><rect x="${x}" y="${y}" width="${boardNodeWidth}" height="${nodeHeight}" rx="7" fill="#ffffff" stroke="#075985" stroke-width="1.5"/><text x="${x + boardNodeWidth / 2}" y="${y + 22}" text-anchor="middle" font-size="11" font-weight="700" fill="#1c1812"${fit}>${escapeXml(visible)}</text></g>`);
      if (feed.feedType === "board" && supplyPathBoardIds.has(feed.feedFromBoardId)) {
        const parentX = xForBoard(feed.feedFromBoardId);
        const parentY = yForBoard(feed.feedFromBoardId) + nodeHeight / 2;
        const childX = x;
        const childY = y + nodeHeight / 2;
        const bendX = Math.min(childX - 6, parentX + boardNodeWidth + 18);
        const edge = `M${parentX + boardNodeWidth},${parentY} H${bendX} V${childY} H${childX}`;
        feedConnectors.push(`<path data-feed-edge="board-to-board" data-board-id="${escapeXml(boardId)}" data-parent-board-id="${escapeXml(feed.feedFromBoardId)}" d="${edge}" fill="none" stroke="#075985" stroke-width="2" marker-end="url(#arrow)"/>`);
      }
    }
  }

  for (const group of groups) {
    const branchCenters = group.branches.map(branch => rowCenters.get(branch.circuitId)!);
    const boardCenter = branchCenters.length > 0
      ? branchCenters[Math.floor((branchCenters.length - 1) / 2)]
      : rowCenters.get(`board:${group.boardId}`)!;
    const boardDetail = group.board
      ? `${group.board.totalWays} ways; ${group.board.sourceReference}`
      : "No board record is listed";
    nodes.push(node(
      "board",
      group.boardId,
      boardCenter - NODE_HEIGHT / 2,
      `Board ${group.boardId}`,
      boardDetail,
      `Board ${group.boardId}. ${boardDetail}`,
      { primary: "Board", identity: group.boardId, identitySeparator: " " },
    ));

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

      const sourceLabel = branch.registered ? `Source reference - ${branch.circuitId}` : `Source reference not listed - ${branch.circuitId}`;
      const sourceDetail = branch.registered ? branch.sourceReference : "Circuit list record unavailable";
      const sourceTitle = branch.registered
        ? `Source reference for circuit ${branch.circuitId}: ${branch.sourceReference}`
        : `Unlisted circuit ${branch.circuitId} is not in the circuit list. This branch uses load and way schedule records only.`;
      nodes.push(node(
        "source",
        branch.circuitId,
        yCenter - NODE_HEIGHT / 2,
        sourceLabel,
        sourceDetail,
        sourceTitle,
        { primary: branch.registered ? "Source" : "Source not listed", identity: branch.circuitId },
      ));

      const ways = branch.assignments;
      const wayLabel = ways.length === 0
        ? `Way not assigned - ${branch.circuitId}`
        : ways.length === 1
          ? `Way ${ways[0].wayNumber} on ${ways[0].boardId} - ${branch.circuitId}`
          : `Ways ${ways.map(way => `${way.boardId} ${way.wayNumber}`).join(", ")} - ${branch.circuitId}`;
      const wayPriority: SvgLabelPriority = ways.length === 0
        ? { primary: "Way not assigned", identity: branch.circuitId }
        : ways.length === 1
          ? { primary: `Way ${ways[0].wayNumber}`, context: `on ${ways[0].boardId}`, identity: branch.circuitId }
          : {
            primary: `Ways ${ways.map(way => way.wayNumber).join(", ")}`,
            context: `on ${[...new Set(ways.map(way => way.boardId))].join(", ")}`,
            identity: branch.circuitId,
          };
      const phases = [...new Set(ways.map(way => way.phase ?? "not stated"))];
      const waySources = [...new Set(ways.map(way => way.sourceReference).filter((reference): reference is string => Boolean(reference)))];
      const wayDetail = ways.length === 0
        ? "No way record supplied"
        : `Phase${phases.length === 1 ? "" : "s"} ${phases.join(", ")}${waySources.length > 0 ? `; ${waySources.join(", ")}` : ""}`;
      const wayTitle = ways.length === 0
        ? `No way assignment is supplied for circuit ${branch.circuitId}.`
        : `${wayLabel}. ${wayDetail}. Registry board ${branch.boardId}.`;
      nodes.push(node("way", branch.circuitId, yCenter - NODE_HEIGHT / 2, wayLabel, wayDetail, wayTitle, wayPriority));

      const circuitLabel = branch.registered ? `Circuit ${branch.circuitId}` : `Circuit ${branch.circuitId} (unlisted)`;
      const circuitDetail = branch.description || (branch.registered ? "Description not supplied" : "Not in the circuit list");
      const circuitTitle = branch.registered
        ? `Circuit ${branch.circuitId}. ${circuitDetail}`
        : `Unlisted circuit ${branch.circuitId} is not in the circuit list. Its schedule load and ways are shown; no circuit description or source record is supplied.`;
      nodes.push(node(
        "circuit",
        branch.circuitId,
        yCenter - NODE_HEIGHT / 2,
        circuitLabel,
        circuitDetail,
        circuitTitle,
        { primary: "Circuit", identity: branch.circuitId, identitySeparator: " ", trailing: branch.registered ? undefined : " (unlisted)" },
      ));

      const loads = branch.loads;
      const loadTotal = loads.reduce((sum, load) => sum + load.connectedKw, 0);
      const loadBoards = [...new Set(loads.map(load => load.boardId))];
      const loadPhases = [...new Set(loads.map(load => load.phase ?? "not stated"))];
      const loadSources = [...new Set(loads.map(load => load.sourceReference))];
      const loadQuantity = loads.length > 0 ? `${kw(loadTotal)} kW` : "Load not supplied";
      const loadLabel = loads.length > 0 ? `${loadQuantity} on ${loadBoards.join(", ")} - ${branch.circuitId}` : `${loadQuantity} - ${branch.circuitId}`;
      const loadDetail = loads.length > 0
        ? `Phase ${loadPhases.join(", ")}; ${loadSources.join(", ")}`
        : "Connected load is unknown";
      const loadTitle = loads.length > 0
        ? `Load for circuit ${branch.circuitId}: ${loads.map(load => `${kw(load.connectedKw)} kW on ${load.boardId}; phase ${load.phase ?? "not stated"}; source ${load.sourceReference}`).join(". ")}.`
        : `No connected load is supplied for circuit ${branch.circuitId}.`;
      nodes.push(node(
        "load",
        branch.circuitId,
        yCenter - NODE_HEIGHT / 2,
        loadLabel,
        loadDetail,
        loadTitle,
        { primary: loadQuantity, context: loads.length > 0 ? `on ${loadBoards.join(", ")}` : undefined, identity: branch.circuitId },
      ));
    }
  }

  const summaryStartY = 34 + feedLaneHeight + rowCount * ROW_HEIGHT + 18;
  const summaries = noticeLines.map((line, index) => displayNotice(line).replace('y="0"', `y="${summaryStartY + index * 20}"`));
  const feedLane = feedBoardOrder.length > 0
    ? `<rect x="12" y="8" width="1076" height="${feedLaneHeight - 12}" rx="8" fill="#f3ece0" stroke="#d4cbb8" stroke-width="1"/><text x="20" y="20" font-size="10" font-weight="700" fill="#5c5347">Stated supply-to-board path</text>${feedConnectors.join("")}${feedNodes.join("")}`
    : "";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${height}" viewBox="0 0 ${WIDTH} ${height}" role="img" aria-labelledby="electrical-diagram-title electrical-diagram-desc"><title id="electrical-diagram-title">Electrical single-line view from entered records</title><desc id="electrical-diagram-desc">Each circuit and connected load is drawn once. Stated supply-to-board feeds are shown above circuit branches. Boards are shown once and schedule records without a circuit-list entry are identified in the notes. This draft view does not read or verify a drawing.</desc><defs><marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#5c5347"/></marker><style>text{font-family:Arial,sans-serif}.node-shape{fill:#ffffff;stroke:#d4cbb8;stroke-width:1.5}.source-shape{stroke:#567674}.board-shape{stroke:#075985}.way-shape{stroke:#8a641f}.circuit-shape{stroke:#5c5347}.load-shape{stroke:#567674}.node-label{font-size:12px;font-weight:700;fill:#1c1812}.node-detail{font-size:10px;fill:#5c5347}.diagram-summary{font-size:11px;font-weight:600}</style></defs><rect width="100%" height="100%" fill="#faf8f3"/>${feedLane}${connectors.join("")}${nodes.join("")}${summaries.join("")}</svg>`;
  const boardOnlyCount = groups.filter(group => group.branches.length === 0).length;
  const nodeCount = boards.length + branches.length * 4 + boardOnlyCount + (feedBoardOrder.length > 0 ? feedBoardOrder.length + 1 : 0);
  return { status: "ready", svg, rowCount, nodeCount, loadTotalKw: Number(diagramLoadKw.toFixed(3)) };
}

export type ElectricalSingleLineDiagramResult =
  | { status: "ready"; svg: string; rowCount: number; nodeCount: number; loadTotalKw: number }
  | { status: "limit-exceeded"; message: string; rowCount: number };
