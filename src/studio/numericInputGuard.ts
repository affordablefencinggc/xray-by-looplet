export const DEFAULT_NUMERIC_MAX_EXCLUSIVE = 1_000_000_000;

export type NumericGuardMode = "positive" | "nonnegative" | "signed";

export type NumericGuardOptions = {
  /** Whether the value must be > 0 ("positive"), >= 0 ("nonnegative"), or any finite number ("signed"). Defaults to "positive". */
  mode?: NumericGuardMode;
  /** Require a whole number (rejects fractional counts like 0.5 gates/posts/floors). */
  integer?: boolean;
  /** Inclusive minimum bound. */
  min?: number;
  /** Inclusive maximum bound. */
  max?: number;
  /** Exclusive upper magnitude limit (defaults to 1e9). Values with |n| >= maxExclusive are rejected. */
  maxExclusive?: number;
  /** Human-readable field label used in alert messages. */
  label?: string;
  /** Optional unit suffix shown in range messages (e.g. "mm", "m", "%"). */
  unit?: string;
};

export type NumericGuardResult =
  | { ok: true; value: number; error: null }
  | { ok: false; value: null; error: string };

export type OptionalNumericGuardResult =
  | { ok: true; value: number | null; error: null }
  | { ok: false; value: null; error: string };

const PLAIN_NUMBER_PATTERN = /^-?(?:\d+\.?\d*|\.\d+)$/;
const SCIENTIFIC_NUMBER_PATTERN = /^-?(?:\d+\.?\d*|\.\d+)[eE][+-]?\d+$/;

function shownInput(raw: string): string {
  return raw.length > 24 ? `${raw.slice(0, 24)}...` : raw;
}

function formatBound(value: number, unit?: string): string {
  const formatted = Number.isInteger(value) ? value.toLocaleString("en-US") : String(value);
  return unit ? `${formatted} ${unit}` : formatted;
}

/**
 * Shared validation guard for numeric inputs across Design, Takeoff, and Estimate.
 * Rejects empty strings, letters/NaN/Infinity, commas, scientific notation, <= 0 for positive
 * dimensions/heights/thicknesses/quantities, fractional whole-counts (e.g. 0.5 gates/posts/floors),
 * and magnitudes >= 1e9, returning a structured `{ ok, value, error }` for inline `role="alert"`
 * / `aria-invalid` rendering and revert-to-last-valid behavior.
 */
export function guardNumericInput(raw: string, options: NumericGuardOptions = {}): NumericGuardResult {
  const mode = options.mode ?? "positive";
  const integer = options.integer ?? false;
  const maxExclusive = options.maxExclusive ?? DEFAULT_NUMERIC_MAX_EXCLUSIVE;
  const label = options.label?.trim() || "Value";
  const unit = options.unit?.trim();
  const typed = raw.trim();

  if (typed === "") {
    return { ok: false, value: null, error: `${label} is required. Enter a valid number.` };
  }

  if (/,/.test(typed)) {
    return {
      ok: false,
      value: null,
      error: `${label} "${shownInput(typed)}" contains a comma. Use a decimal point (.) with no commas.`,
    };
  }

  if (SCIENTIFIC_NUMBER_PATTERN.test(typed)) {
    const sciValue = Number(typed);
    if (!Number.isFinite(sciValue) || Math.abs(sciValue) >= maxExclusive) {
      return {
        ok: false,
        value: null,
        error: `${label} must be less than ${formatBound(maxExclusive, unit)}.`,
      };
    }
    return {
      ok: false,
      value: null,
      error: `${label} "${shownInput(typed)}" uses scientific notation. Enter a plain number.`,
    };
  }

  if (!PLAIN_NUMBER_PATTERN.test(typed)) {
    return {
      ok: false,
      value: null,
      error: `${label} "${shownInput(typed)}" is not a valid number. Enter digits only.`,
    };
  }

  const parsed = Number(typed);
  if (!Number.isFinite(parsed)) {
    return {
      ok: false,
      value: null,
      error: `${label} must be a finite number.`,
    };
  }

  const normalized = Object.is(parsed, -0) ? 0 : parsed;

  if (Math.abs(normalized) >= maxExclusive) {
    return {
      ok: false,
      value: null,
      error: `${label} must be less than ${formatBound(maxExclusive, unit)}.`,
    };
  }

  if (mode === "positive" && normalized <= 0) {
    return {
      ok: false,
      value: null,
      error: normalized < 0
        ? `${label} cannot be negative (${typed}). Enter a value greater than zero.`
        : `${label} must be greater than zero.`,
    };
  }

  if (mode === "nonnegative" && normalized < 0) {
    return {
      ok: false,
      value: null,
      error: `${label} cannot be negative (${typed}). Enter 0 or more.`,
    };
  }

  if (integer && !Number.isInteger(normalized)) {
    return {
      ok: false,
      value: null,
      error: `${label} must be a whole number (received ${typed}).`,
    };
  }

  if (options.min !== undefined && normalized < options.min) {
    return {
      ok: false,
      value: null,
      error: `${label} must be at least ${formatBound(options.min, unit)}.`,
    };
  }

  if (options.max !== undefined && normalized > options.max) {
    return {
      ok: false,
      value: null,
      error: `${label} must be at most ${formatBound(options.max, unit)}.`,
    };
  }

  return { ok: true, value: normalized, error: null };
}

/**
 * Validates an optional numeric input: blank / whitespace-only resolves to `{ ok: true, value: null }`;
 * any non-empty entry is validated with `guardNumericInput`.
 */
export function guardOptionalNumericInput(raw: string, options: NumericGuardOptions = {}): OptionalNumericGuardResult {
  if (raw.trim() === "") {
    return { ok: true, value: null, error: null };
  }
  return guardNumericInput(raw, options);
}
