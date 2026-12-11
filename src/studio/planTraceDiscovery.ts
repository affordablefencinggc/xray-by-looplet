/**
 * Which sheet the automatic 3D trace asks the Python tracer for (`generatePlanTrace` in planTrace.ts: null means "check the calibrated sheets and choose the plan").
 *
 * Choosing the plan is for a drawing this view has not traced yet while it stands on its first sheet: that is where a newly opened PDF lands, usually on a cover sheet,
 * and the plan has to be found. A sheet the person went to themselves (any other page, or any page once this drawing has been traced in this view) is traced as it is,
 * and the view stays on it: a person who opens page 20 and asks to see it in 3D is shown page 20, not the sheet with the most walls. Before this, the first trace of a
 * drawing always checked every calibrated sheet (twenty of them on a 24-page set took about 20 seconds) while the view said "Sheet 20", and then moved to another page.
 * Stacked floors name their own pages (`storeyPages`), so their request carries no single page.
 */
export function planTraceRequestPage(page: number, tracedBefore: boolean, stacking: boolean): number | null {
  if (stacking) return null;
  return !tracedBefore && page === 1 ? null : page;
}

/** What the view says while the tracer works: checking every calibrated sheet for the plan, or tracing the one sheet that was asked for. */
export function planTraceProgressText(requestPage: number | null, stacking: boolean): { status: string; detail: string } {
  if (stacking) return { status: "Tracing the floors you chose with the local tracing engine…", detail: "The tracing engine is tracing the wall geometry of each floor you chose." };
  if (requestPage === null)
    return { status: "Checking drawing scales and tracing plan sheets with the local tracing engine…", detail: "The tracing engine is finding a calibrated plan sheet and tracing its wall geometry." };
  return { status: `Tracing sheet ${requestPage} with the local tracing engine…`, detail: `The tracing engine is tracing the wall geometry of sheet ${requestPage}.` };
}
