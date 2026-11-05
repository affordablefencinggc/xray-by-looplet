/**
 * What a wait on screen says. A person cannot tell "working" from "stuck" by looking at a still page, so a wait shows a clock that keeps counting
 * (text changing is the one signal that does not depend on animation, which a system set to reduce motion switches off), a bar that moves, and,
 * once the wait has gone on a while, a plain note saying what to expect and when the tracer gives up.
 */
export function elapsedLabel(seconds: number): string {
  const whole = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  if (whole < 60) return `${whole} s`;
  return `${Math.floor(whole / 60)} min ${String(whole % 60).padStart(2, "0")} s`;
}

/** From this many seconds a wait says it is still going, so a person who has looked away knows the clock is the thing to watch. */
export const STILL_WORKING_AFTER_SECONDS = 8;
/** From this many seconds a wait says that a large drawing can take a minute or two. */
export const LONG_WAIT_AFTER_SECONDS = 45;
/** How long before the time allowed a wait starts to say that the time is nearly used. */
export const NEAR_LIMIT_SECONDS = 30;

/**
 * The note under the clock for a wait of `seconds`, or null while it is short. `limitSeconds` is the time the work is allowed (the plan tracer is
 * stopped after 120 seconds and says so); near it the note says what happens when it runs out, never earlier than the minute-or-two note.
 */
export function waitingNote(seconds: number, limitSeconds?: number): string | null {
  const whole = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  if (limitSeconds !== undefined && limitSeconds > 0 && whole >= Math.max(LONG_WAIT_AFTER_SECONDS, limitSeconds - NEAR_LIMIT_SECONDS)) {
    return `This is close to the time allowed (${elapsedLabel(limitSeconds)}). If it runs out nothing is changed, and you can pick one sheet in Source page to read just that sheet.`;
  }
  if (whole >= LONG_WAIT_AFTER_SECONDS) return "Still working. A large drawing set can take a minute or two.";
  if (whole >= STILL_WORKING_AFTER_SECONDS) return "Still working. The clock keeps counting while the engine works; if it stops, the page has stopped.";
  return null;
}
