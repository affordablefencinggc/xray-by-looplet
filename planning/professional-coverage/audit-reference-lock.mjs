import { createHash } from "node:crypto";
import { auditReferenceIndex } from "./audit-crosswalk.mjs";

export const auditReferenceLockSchema = "xray.audit-reference-lock/v2";

// These are stable Markdown anchors in the generalized audit. The checked-in
// lock stores only these anchors, item positions, and hashes, never source text
// or the path from which the audit was read.
export const auditReferenceSectionAnchors = {
  "Highest-priority product gaps": {
    heading: "Highest-priority product gaps",
    headingLevel: 2,
  },
  "Stage 1 — Drawings: gaps to close": {
    heading: "Stage 1 — Drawings: intake, classification, and calibration",
    headingLevel: 2,
    subheading: "Gaps to close",
    subheadingLevel: 3,
  },
  "Stage 1 — Drawings: recommended acceptance": {
    heading: "Stage 1 — Drawings: intake, classification, and calibration",
    headingLevel: 2,
    subheading: "Recommended acceptance",
    subheadingLevel: 3,
  },
  "Stage 1 — Drawings: what is working": {
    heading: "Stage 1 — Drawings: intake, classification, and calibration",
    headingLevel: 2,
    subheading: "What is working",
    subheadingLevel: 3,
  },
  "Stage 2 — Takeoff: gaps to close": {
    heading: "Stage 2 — Takeoff: measurement, quantities, and components",
    headingLevel: 2,
    subheading: "Gaps to close",
    subheadingLevel: 3,
  },
  "Stage 2 — Takeoff: recommended acceptance": {
    heading: "Stage 2 — Takeoff: measurement, quantities, and components",
    headingLevel: 2,
    subheading: "Recommended acceptance",
    subheadingLevel: 3,
  },
  "Stage 3 — Design: gaps to close": {
    heading: "Stage 3 — Design: sketch and architectural workspace",
    headingLevel: 2,
    subheading: "Gaps to close",
    subheadingLevel: 3,
  },
  "Stage 3 — Design: recommended acceptance": {
    heading: "Stage 3 — Design: sketch and architectural workspace",
    headingLevel: 2,
    subheading: "Recommended acceptance",
    subheadingLevel: 3,
  },
  "Stage 4 — Site: gaps to close": {
    heading: "Stage 4 — Site: civil, earthworks, and external works",
    headingLevel: 2,
    subheading: "Gaps to close",
    subheadingLevel: 3,
  },
  "Stage 4 — Site: recommended acceptance": {
    heading: "Stage 4 — Site: civil, earthworks, and external works",
    headingLevel: 2,
    subheading: "Recommended acceptance",
    subheadingLevel: 3,
  },
  "Stage 5 — Visualise: gaps to close": {
    heading: "Stage 5 — Visualise: model, rendering, and traceability",
    headingLevel: 2,
    subheading: "Gaps to close",
    subheadingLevel: 3,
  },
  "Stage 5 — Visualise: recommended acceptance": {
    heading: "Stage 5 — Visualise: model, rendering, and traceability",
    headingLevel: 2,
    subheading: "Recommended acceptance",
    subheadingLevel: 3,
  },
  "Stage 5 — Visualise: strengths": {
    heading: "Stage 5 — Visualise: model, rendering, and traceability",
    headingLevel: 2,
    subheading: "Strengths",
    subheadingLevel: 3,
  },
  "Stage 6 — Estimate: gaps to close": {
    heading: "Stage 6 — Estimate: pricing and quote",
    headingLevel: 2,
    subheading: "Gaps to close",
    subheadingLevel: 3,
  },
  "Stage 6 — Estimate: recommended acceptance": {
    heading: "Stage 6 — Estimate: pricing and quote",
    headingLevel: 2,
    subheading: "Recommended acceptance",
    subheadingLevel: 3,
  },
  "Checks, assistant, diagnostics, and MCP: gaps to close": {
    heading: "Checks, assistant, diagnostics, and MCP",
    headingLevel: 2,
    subheading: "Gaps to close",
    subheadingLevel: 3,
  },
  "Checks, assistant, diagnostics, and MCP: recommended acceptance": {
    heading: "Checks, assistant, diagnostics, and MCP",
    headingLevel: 2,
    subheading: "Recommended acceptance",
    subheadingLevel: 3,
  },
  "Construction lifecycle gap map": {
    heading: "Construction lifecycle gap map",
    headingLevel: 2,
  },
  "Lifecycle completeness paragraph": {
    heading: "Construction lifecycle gap map",
    headingLevel: 2,
    paragraph: 2,
    paragraphCount: 2,
  },
  "Prioritised roadmap — P0": {
    heading: "Prioritised roadmap",
    headingLevel: 2,
    subheading: "P0 — Protect source identity and trustworthy quantities",
    subheadingLevel: 3,
  },
  "Prioritised roadmap — P1": {
    heading: "Prioritised roadmap",
    headingLevel: 2,
    subheading: "P1 — Turn drawings into usable project information",
    subheadingLevel: 3,
  },
  "Prioritised roadmap — P2": {
    heading: "Prioritised roadmap",
    headingLevel: 2,
    subheading: "P2 — Connect source trace, design, and construction stages",
    subheadingLevel: 3,
  },
  "Prioritised roadmap — P3": {
    heading: "Prioritised roadmap",
    headingLevel: 2,
    subheading: "P3 — Complete estimating and compliance review",
    subheadingLevel: 3,
  },
  "Prioritised roadmap — P4": {
    heading: "Prioritised roadmap",
    headingLevel: 2,
    subheading: "P4 — Validate the full project journey",
    subheadingLevel: 3,
  },
};

export function normalizeAuditReferenceText(value) {
  return String(value)
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .trim()
    .replace(/\s+/g, " ");
}

function parseHeadings(lines) {
  return lines.flatMap((line, index) => {
    const match = /^ {0,3}(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
    return match ? [{ index, level: match[1].length, text: normalizeAuditReferenceText(match[2]) }] : [];
  });
}

function sectionContent(lines, headings, anchor) {
  const parent = headings.filter((heading) => heading.level === anchor.headingLevel && heading.text === anchor.heading);
  if (parent.length !== 1) throw new Error(`Expected one audit heading: ${anchor.heading}`);
  const parentHeading = parent[0];
  const parentEnd = headings.find((heading) => heading.index > parentHeading.index && heading.level <= parentHeading.level)?.index ?? lines.length;

  if (!anchor.subheading) return lines.slice(parentHeading.index + 1, parentEnd);

  const children = headings.filter((heading) => heading.index > parentHeading.index && heading.index < parentEnd && heading.level === anchor.subheadingLevel && heading.text === anchor.subheading);
  if (children.length !== 1) throw new Error(`Expected one audit subheading: ${anchor.subheading}`);
  const child = children[0];
  const childEnd = headings.find((heading) => heading.index > child.index && heading.level <= child.level)?.index ?? parentEnd;
  return lines.slice(child.index + 1, Math.min(childEnd, parentEnd));
}

function listItems(lines) {
  const items = [];
  let current = null;
  const flush = () => {
    if (current !== null) items.push(normalizeAuditReferenceText(current));
    current = null;
  };

  for (const line of lines) {
    const match = /^(?:[-*+]|\d+[.)])\s+(.+?)\s*$/.exec(line);
    if (match) {
      flush();
      current = match[1];
    } else if (!line.trim()) {
      flush();
    } else if (current !== null && !/^ {0,3}#{1,6}\s/.test(line)) {
      current = `${current} ${line.trim()}`;
    }
  }
  flush();
  return items;
}

function proseParagraphs(lines) {
  const paragraphs = [];
  let current = [];
  const flush = () => {
    if (current.length === 0) return;
    const first = current[0].trim();
    const isHeading = /^ {0,3}#{1,6}\s/.test(first);
    const isList = /^(?:[-*+]|\d+[.)])\s+/.test(first);
    if (!isHeading && !isList) paragraphs.push(normalizeAuditReferenceText(current.join(" ")));
    current = [];
  };

  for (const line of lines) {
    if (!line.trim()) {
      flush();
    } else {
      current.push(line.trim());
    }
  }
  flush();
  return paragraphs;
}

function sha256(value) {
  return createHash("sha256").update(normalizeAuditReferenceText(value), "utf8").digest("hex");
}

export function extractAuditReferenceItems(markdown, references = auditReferenceIndex, sectionAnchors = auditReferenceSectionAnchors) {
  const lines = String(markdown).replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split("\n");
  const headings = parseHeadings(lines);
  const sectionCache = new Map();
  const result = new Map();

  for (const reference of references) {
    const anchor = sectionAnchors[reference.section];
    if (!anchor) throw new Error(`Missing audit anchor mapping for ${reference.section}`);
    if (Number.isInteger(anchor.paragraph)) {
      const paragraphs = proseParagraphs(sectionContent(lines, headings, anchor));
      if (paragraphs.length !== anchor.paragraphCount) {
        throw new Error(`Unexpected paragraph count for ${reference.section}: expected ${anchor.paragraphCount}, found ${paragraphs.length}`);
      }
      if (reference.item !== 1 || anchor.paragraph < 1 || anchor.paragraph > paragraphs.length) {
        throw new Error(`Missing audit paragraph ${anchor.paragraph} in ${reference.section}`);
      }
      result.set(reference.id, paragraphs[anchor.paragraph - 1]);
      continue;
    }
    if (!sectionCache.has(reference.section)) {
      const items = listItems(sectionContent(lines, headings, anchor));
      const sectionReferences = references.filter((candidate) => candidate.section === reference.section);
      const expectedCount = sectionReferences.length;
      if (items.length !== expectedCount) throw new Error(`Unexpected list item count for ${reference.section}: expected ${expectedCount}, found ${items.length}`);
      const positions = sectionReferences.map((candidate) => candidate.item).sort((left, right) => left - right);
      if (positions.some((position, index) => position !== index + 1)) throw new Error(`Audit reference positions are incomplete or duplicated for ${reference.section}`);
      sectionCache.set(reference.section, items);
    }
    const items = sectionCache.get(reference.section);
    if (!Number.isInteger(reference.item) || reference.item < 1 || reference.item > items.length) {
      throw new Error(`Missing audit item ${reference.item} in ${reference.section}`);
    }
    result.set(reference.id, items[reference.item - 1]);
  }
  return result;
}

export function buildAuditReferenceLock(markdown, references = auditReferenceIndex, sectionAnchors = auditReferenceSectionAnchors) {
  const items = extractAuditReferenceItems(markdown, references, sectionAnchors);
  return {
    schema: auditReferenceLockSchema,
    sourceLabel: "Generalized X-Ray app audit",
    normalization: "NFC; normalize line endings; remove Markdown list markers; join soft-wrapped lines; collapse whitespace",
    referenceCount: references.length,
    references: references.map((reference) => {
      const anchor = sectionAnchors[reference.section];
      return {
        id: reference.id,
        anchor: Number.isInteger(anchor.paragraph)
          ? { heading: anchor.heading, type: "paragraph", paragraph: anchor.paragraph, paragraphCount: anchor.paragraphCount }
          : anchor.subheading ? { heading: anchor.heading, subheading: anchor.subheading } : { heading: anchor.heading },
        item: reference.item,
        sha256: sha256(items.get(reference.id)),
      };
    }),
  };
}

export function verifyAuditReferenceLock(markdown, lock, references = auditReferenceIndex, sectionAnchors = auditReferenceSectionAnchors) {
  if (!lock || lock.schema !== auditReferenceLockSchema || !Array.isArray(lock.references)) {
    return { ok: false, checked: 0, mismatched: [], error: "Invalid audit reference lock schema" };
  }
  if (lock.referenceCount !== lock.references.length || lock.references.length !== references.length) {
    return { ok: false, checked: 0, mismatched: [], error: "Audit reference count changed" };
  }
  const expectedIds = references.map(({ id }) => id);
  if (lock.references.some((reference, index) => reference.id !== expectedIds[index])) {
    return { ok: false, checked: 0, mismatched: [], error: "Audit reference order or identifiers changed" };
  }
  let current;
  try {
    current = buildAuditReferenceLock(markdown, references, sectionAnchors);
  } catch (error) {
    return { ok: false, checked: 0, mismatched: [], error: error instanceof Error ? error.message : "Could not parse audit references" };
  }
  const mismatched = current.references.flatMap((reference, index) => {
    const locked = lock.references[index];
    const sameAnchor = JSON.stringify(reference.anchor) === JSON.stringify(locked.anchor);
    return reference.item === locked.item && sameAnchor && reference.sha256 === locked.sha256 ? [] : [reference.id];
  });
  return { ok: mismatched.length === 0, checked: current.references.length, mismatched, error: null };
}
