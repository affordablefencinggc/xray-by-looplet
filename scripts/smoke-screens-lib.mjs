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

/**
 * The states the gate walks the app in. empty and drawing are what it always did; design, priced and traced put real data on the screens that only
 * render with data: a saved architectural design with its material register synced and a drawing set issued, a priced worksheet with an issued quote,
 * and a plan traced into a 3D model. Each state is a fresh browser profile and the setup is part of the run: a state that cannot be set up fails the run.
 */
export const STATE_NAMES = ["empty", "drawing", "design", "priced", "traced"];
export const defaultStates = ({ drawing }) => (drawing ? ["drawing"] : ["empty"]);
export function parseStates(text, { drawing = null } = {}) {
  const names = [...new Set(String(text ?? "").split(",").map((s) => s.trim()).filter(Boolean))];
  if (!names.length) return defaultStates({ drawing });
  for (const name of names) if (!STATE_NAMES.includes(name)) throw Error(`Unknown state "${name}". The states are ${STATE_NAMES.join(", ")}.`);
  if (names.includes("drawing") && !drawing) throw Error('The state "drawing" needs --drawing <file>.');
  return names;
}

/** Dialogs and drawers opened from the header and the bottom bars, each walked (their own tabs too) and closed again. */
export const DIALOG_OPENERS = ["Project", "MCP", "Commands", "Settings", "Live assistant", "Diagnostics"];

const firstLine = (error) => String(error?.message ?? error).split("\n")[0].slice(0, 200);
export const setupFailure = (state, error) => ({ state, path: `state ${state}`, problems: [`state ${state} could not be set up: ${firstLine(error)}`] });

export function summariseByState(screens) {
  const out = {};
  for (const screen of screens) {
    const key = `${screen.viewport}/${screen.state}`;
    out[key] ??= { screens: 0, problems: 0 };
    out[key].screens += 1;
    out[key].problems += screen.problems.length;
  }
  return out;
}

/** A regular expression that matches a button label with the spaces optional, for tabs whose count badge sits in a child element ("Logs 35" is "Logs35" in the DOM). */
export const looseText = (label) => new RegExp("^\\s*" + String(label).trim().split(/\s+/).map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s*") + "\\s*$");

/** What the pipeline wrapper (scripts/smoke-screens-run.mjs) walks: every state, with the dialogs. */
export const WRAPPER_STATES = [...STATE_NAMES];
export function gateArgs({ url, out, states, viewports = null, drawing = null, sheets = false, dialogs = true }) {
  const args = ["--url", url, "--out", out, "--states", states.join(",")];
  if (viewports) args.push("--viewports", viewports);
  if (drawing) args.push("--drawing", drawing);
  if (dialogs) args.push("--dialogs");
  if (sheets) args.push("--sheets");
  return args;
}
