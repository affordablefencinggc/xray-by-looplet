import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Requirement-to-evidence traceability gate.
 *
 * The register is Markdown, so traceability used to be maintained by review
 * discipline alone. These helpers make it mechanical: every path a register
 * row names must resolve on disk, and a checked row must name both code and
 * evidence. The report generator and the standing test suite both call
 * `assertTraceable`, so a row that loses its evidence fails the build instead
 * of quietly shipping a broken pointer.
 */

/** The code and evidence paths a register row names. */
export function rowPaths(row) {
  return { code: row.code ?? [], evidence: row.evidence ?? [] };
}

/** Every named path that does not resolve on disk, with the row that named it. */
export function unresolvedPaths(root, rows) {
  const missing = [];
  for (const [id, row] of rows) {
    for (const [kind, paths] of Object.entries(rowPaths(row))) {
      for (const path of paths) {
        if (!existsSync(resolve(root, path))) missing.push({ id, kind, path });
      }
    }
  }
  return missing;
}

/** Checked rows that name no code or no evidence at all. */
export function rowsWithoutEvidence(rows) {
  const incomplete = [];
  for (const [id, row] of rows) {
    if (!row.checked) continue;
    const { code, evidence } = rowPaths(row);
    if (!code.length || !evidence.length) incomplete.push(id);
  }
  return incomplete;
}

/**
 * Fails closed with a stated reason. `isTracked` is optional; when it is
 * supplied, every path a checked row names must also be tracked by git so the
 * evidence travels with the repository.
 */
export function assertTraceable(root, rows, { isTracked } = {}) {
  const missing = unresolvedPaths(root, rows);
  if (missing.length) {
    const detail = missing.map((entry) => `${entry.id}: missing ${entry.path}`).join('; ');
    throw Error(`Register traceability failed - unresolved path(s): ${detail}`);
  }
  const incomplete = rowsWithoutEvidence(rows);
  if (incomplete.length) {
    throw Error(`Register traceability failed - checked rows without code or proof: ${incomplete.join(', ')}`);
  }
  if (isTracked) {
    const untracked = [];
    for (const [id, row] of rows) {
      if (!row.checked) continue;
      for (const [kind, paths] of Object.entries(rowPaths(row))) {
        for (const path of paths) {
          if (!isTracked(path)) untracked.push({ id, kind, path });
        }
      }
    }
    if (untracked.length) {
      const detail = untracked.map((entry) => `${entry.id}: ${entry.path}`).join('; ');
      throw Error(`Register traceability failed - checked rows name untracked path(s): ${detail}`);
    }
  }
  return { rows: rows.size };
}
