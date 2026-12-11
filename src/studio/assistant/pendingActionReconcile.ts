/**
 * #254: closing an edit attempt that provably changed nothing.
 *
 * An edit tool records its intent before it runs, and the task record stays blocked until its outcome is
 * written. The edit tools listed here write nothing but the saved design, so their whole effect is
 * described by the design revision: when the revision is still the one the intent was taken at, the
 * attempt cannot have changed anything and is closed as not executed. Anything else stays unconfirmed.
 */
export const DESIGN_ONLY_EDIT_TOOLS: ReadonlySet<string> = new Set([
  'draw_architect_elements',
  'edit_architect_elements',
  'undo_architect_change',
  'build_design_from_plan_trace',
]);

export type ReconciledDesignIntent = { tool: string; intentDesignRevision: number };
export type WorkEventLike = { kind: string; payload: unknown };

/**
 * What the last edit intent of a task record was, when that edit writes only the design and the live design
 * is still at the revision the intent was taken at; null when the action stays unconfirmed (no edit intent,
 * an edit that writes more than the design, a design that moved on, or a record that could not be read).
 *
 * `isEditTool` is the caller's edit-permission set: reads and other tools never set a pending action, so
 * their intents are skipped rather than mistaken for the pending one.
 */
export async function reconciledDesignIntent(
  packetId: string,
  liveDesignRevision: number | null,
  readEvents: (packetId: string) => Promise<WorkEventLike[]>,
  isEditTool: (tool: string) => boolean,
): Promise<ReconciledDesignIntent | null> {
  if (liveDesignRevision === null) return null;
  try {
    const events = await readEvents(packetId);
    const intents = events.filter(event => event.kind === 'tool-intent');
    for (let index = intents.length - 1; index >= 0; index -= 1) {
      const payload = intents[index].payload as { tool?: unknown; snapshot?: { designRevision?: unknown } } | null;
      const tool = typeof payload?.tool === 'string' ? payload.tool : '';
      if (!isEditTool(tool)) continue;
      if (!DESIGN_ONLY_EDIT_TOOLS.has(tool)) return null; // the pending action writes more than the design
      const intentDesignRevision = payload?.snapshot?.designRevision;
      return typeof intentDesignRevision === 'number' && intentDesignRevision === liveDesignRevision
        ? { tool, intentDesignRevision }
        : null;
    }
    return null;
  } catch {
    return null; // The record could not be read: the action stays unconfirmed.
  }
}
