// Pure helpers for scripts/smoke-all-screens.mjs, the standing gate that visits every screen the app offers.

/** Navigation groups the crawler walks. The two top levels are named; every other labelled group found on a screen is a sub-tab set. */
export const MAIN_NAV = "Main workflow";
export const TOOLS_NAV = "Workspace tools";

/** Buttons the crawler never presses: it opens screens, it does not change or discard anything. */
const DESTRUCTIVE = /\b(delete|remove|reset|clear|erase|discard|sign out|log out|log in|sign in|restore|export|download|archive|undo|redo)\b/i;
export const isSafeToOpen = (label) => !!label && !DESTRUCTIVE.test(label);

export const slug = (parts) => parts.join(" > ").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 90);

/** Console noise that is not an application failure. Anything else is. */
const BENIGN_CONSOLE = [
  /Download the React DevTools/i,
  /\[vite\]/i,
  /Failed to load resource: the server responded with a status of (401|403|404)/i,
];
export const isBenignConsole = (text) => BENIGN_CONSOLE.some((pattern) => pattern.test(text));

/** A screen that rendered nothing useful: almost no text, or an error-boundary message. */
const ERROR_SCREEN = /something went wrong|unexpected application error|application error|failed to render|minified react error/i;
export function screenProblem({ bodyText, minimumText = 120 }) {
  const text = String(bodyText ?? "").replace(/\s+/g, " ").trim();
  if (text.length < minimumText) return `the screen shows almost no text (${text.length} characters)`;
  if (ERROR_SCREEN.test(text)) return "the screen shows an application error message";
  return null;
}

/**
 * Sub-tab groups that appeared after a click: every labelled group of buttons that was not on the screen before. The group is
 * identified by its label and its first button so a group that merely re-rendered is not visited again.
 */
export function newGroups(before, after) {
  const known = new Set(before.map((group) => group.key));
  return after.filter((group) => !known.has(group.key));
}
export const groupKey = (label, buttons) => `${label}|${buttons.join("|")}`;

export function summarise(screens) {
  const problems = screens.flatMap((screen) => screen.problems.map((problem) => `${screen.path}: ${problem}`));
  return { screens: screens.length, problems, ok: problems.length === 0 && screens.length > 0 };
}
