import { z } from "zod";
import {
  appendPriceBookRevision,
  isRateStale,
  parsePriceCsv,
  previewPriceRows,
  priceBookLibrarySchema,
  priceImportSchema,
  priceLineAmount,
  rateAgeDays,
  resolvePricedLine,
  resolveProjectTaxSetting,
  STALE_RATE_DAYS,
  suggestPriceMapping,
  type AssemblyLink,
  type PriceBook,
  type PriceBookLibrary,
  type PriceMetadata,
  type ProjectTaxMode,
  type TakeoffLink,
} from "./priceBooks.ts";
import { localDate } from "./typedRate.ts";

/* ==========================================================================
 * 1. Safe recursive-descent formula evaluator (no eval / no Function)
 *    Supports: numbers, identifiers, + - * /, unary -, (), and functions:
 *    ceil, floor, round, min, max, abs.
 * ========================================================================== */

type Token =
  | { kind: "num"; value: number }
  | { kind: "id"; value: string }
  | { kind: "op"; value: "+" | "-" | "*" | "/" }
  | { kind: "lparen" }
  | { kind: "rparen" }
  | { kind: "comma" };

const FUNCTIONS: Readonly<Record<string, (...args: number[]) => number>> = {
  ceil: (x) => Math.ceil(x),
  floor: (x) => Math.floor(x),
  round: (x) => Math.round(x),
  abs: (x) => Math.abs(x),
  min: (...xs) => Math.min(...xs),
  max: (...xs) => Math.max(...xs),
  when: (cond, thenVal, elseVal = 0) => (cond > 0 ? thenVal : elseVal),
};

function tokenizeFormula(expr: string): Token[] {
  if (expr.length > 500) throw Error("Formula is too long (max 500 characters).");
  const out: Token[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i]!;
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === "+" || ch === "-" || ch === "*" || ch === "/") {
      out.push({ kind: "op", value: ch });
      i++;
      continue;
    }
    if (ch === "(") {
      out.push({ kind: "lparen" });
      i++;
      continue;
    }
    if (ch === ")") {
      out.push({ kind: "rparen" });
      i++;
      continue;
    }
    if (ch === ",") {
      out.push({ kind: "comma" });
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let end = i;
      let dots = 0;
      while (end < expr.length && /[0-9.]/.test(expr[end]!)) {
        if (expr[end] === ".") dots++;
        if (dots > 1) throw Error(`Invalid number in formula near "${expr.slice(i, end + 1)}".`);
        end++;
      }
      const num = Number(expr.slice(i, end));
      if (!Number.isFinite(num)) throw Error(`Invalid number "${expr.slice(i, end)}" in formula.`);
      out.push({ kind: "num", value: num });
      i = end;
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let end = i;
      while (end < expr.length && /[a-zA-Z0-9_]/.test(expr[end]!)) end++;
      out.push({ kind: "id", value: expr.slice(i, end) });
      i = end;
      continue;
    }
    throw Error(`Unsupported character "${ch}" in formula.`);
  }
  if (!out.length) throw Error("Formula cannot be empty.");
  return out;
}

export function evaluateAssemblyFormula(formula: string, variables: Record<string, number>): number {
  const tokens = tokenizeFormula(formula);
  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  function parseExpression(): number {
    let left = parseTerm();
    while (peek()?.kind === "op" && (peek() as { kind: "op"; value: string }).value.match(/^[+-]$/)) {
      const op = (consume() as { kind: "op"; value: "+" | "-" }).value;
      const right = parseTerm();
      left = op === "+" ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number {
    let left = parseUnary();
    while (peek()?.kind === "op" && (peek() as { kind: "op"; value: string }).value.match(/^[*/]$/)) {
      const op = (consume() as { kind: "op"; value: "*" | "/" }).value;
      const right = parseUnary();
      if (op === "/") {
        if (Math.abs(right) < 1e-12) throw Error("Formula divided by zero.");
        left = left / right;
      } else {
        left = left * right;
      }
    }
    return left;
  }

  function parseUnary(): number {
    const t = peek();
    if (t?.kind === "op" && t.value === "-") {
      consume();
      return -parseUnary();
    }
    if (t?.kind === "op" && t.value === "+") {
      consume();
      return parseUnary();
    }
    return parsePrimary();
  }

  function parsePrimary(): number {
    const t = consume();
    if (!t) throw Error("Unexpected end of formula.");
    if (t.kind === "num") return t.value;
    if (t.kind === "lparen") {
      const val = parseExpression();
      if (consume()?.kind !== "rparen") throw Error("Missing closing parenthesis in formula.");
      return val;
    }
    if (t.kind === "id") {
      if (peek()?.kind === "lparen") {
        const fn = FUNCTIONS[t.value.toLowerCase()];
        if (!fn) throw Error(`Unknown function "${t.value}" in formula.`);
        consume(); // '('
        const args: number[] = [];
        if (peek()?.kind !== "rparen") {
          args.push(parseExpression());
          while (peek()?.kind === "comma") {
            consume();
            args.push(parseExpression());
          }
        }
        if (consume()?.kind !== "rparen") throw Error(`Missing ")" after ${t.value}(...).`);
        if (!args.length) throw Error(`Function "${t.value}" needs at least one argument.`);
        return fn(...args);
      }
      if (!Object.hasOwn(variables, t.value)) throw Error(`Unknown variable "${t.value}" in formula.`);
      const v = variables[t.value]!;
      if (!Number.isFinite(v)) throw Error(`Variable "${t.value}" must be a finite number.`);
      return v;
    }
    throw Error("Unexpected token in formula.");
  }

  const result = parseExpression();
  if (pos !== tokens.length) throw Error("Unexpected trailing tokens in formula.");
  if (!Number.isFinite(result)) throw Error("Formula result is not finite.");
  return result;
}

/* ==========================================================================
 * 2. Schemas: Formula Assemblies, Quote Templates, Shared Account Price Books
 * ========================================================================== */

export const parameterSourceSchema = z.enum(["supplier-spec", "company-default", "user-override"]);
export type ParameterSource = z.infer<typeof parameterSourceSchema>;

export const assemblyParameterSchema = z.object({
  key: z.string().regex(/^[a-zA-Z_][a-zA-Z0-9_]{0,40}$/),
  label: z.string().trim().min(1).max(120),
  unit: z.string().trim().max(30),
  value: z.number().finite().min(0).max(1e6),
  source: parameterSourceSchema,
  sourceNote: z.string().trim().min(1).max(200),
}).strict();
export type AssemblyParameter = z.infer<typeof assemblyParameterSchema>;

export const assemblyInputFieldSchema = z.object({
  key: z.string().regex(/^[a-zA-Z_][a-zA-Z0-9_]{0,40}$/),
  label: z.string().trim().min(1).max(120),
  unit: z.string().trim().max(30),
  defaultValue: z.number().finite().min(0).max(1e6),
  takeoffCompatibleUnit: z.enum(["m", "m2", "m3", "each"]).optional(),
  integerOnly: z.boolean().optional(),
}).strict();
export type AssemblyInputField = z.infer<typeof assemblyInputFieldSchema>;

export function isWholeCountInput(field: Pick<AssemblyInputField, "unit" | "takeoffCompatibleUnit" | "integerOnly">): boolean {
  return field.integerOnly === true || field.takeoffCompatibleUnit === "each" || field.unit.trim().toLowerCase() === "each";
}

export const assemblyLineSpecSchema = z.object({
  key: z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/),
  description: z.string().trim().min(1).max(300),
  unit: z.string().trim().min(1).max(40),
  formula: z.string().trim().min(1).max(500),
  rate: z.number().finite().positive().max(1e9),
  currency: z.string().regex(/^[A-Z]{3}$/).default("AUD"),
  taxBasis: z.enum(["exclusive", "inclusive"]).default("exclusive"),
  taxPercent: z.number().finite().min(0).max(100).default(10),
  supplier: z.string().trim().min(1).max(200),
  effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  sourceReference: z.string().trim().min(1).max(500),
  omitWhenZero: z.boolean().optional(),
}).strict();
export type AssemblyLineSpec = z.infer<typeof assemblyLineSpecSchema>;

export const formulaAssemblySchema = z.object({
  id: z.string().min(1).max(120),
  name: z.string().trim().min(1).max(200),
  trade: z.string().trim().min(1).max(80),
  version: z.number().int().positive(),
  description: z.string().trim().max(500),
  builtIn: z.boolean().optional(),
  inputs: z.array(assemblyInputFieldSchema).min(1).max(20),
  parameters: z.array(assemblyParameterSchema).max(30),
  lines: z.array(assemblyLineSpecSchema).min(1).max(60),
}).strict();
export type FormulaAssembly = z.infer<typeof formulaAssemblySchema>;

export const templateLineSchema = z.object({
  description: z.string().trim().min(1).max(300),
  stockCode: z.string().trim().max(100).default(""),
  unit: z.string().trim().min(1).max(40),
  quantity: z.string().regex(/^\d{1,10}(?:\.\d{1,6})?$/),
  rate: z.number().finite().positive().max(1e9),
  currency: z.string().regex(/^[A-Z]{3}$/),
  taxBasis: z.enum(["exclusive", "inclusive", "unspecified"]),
  taxPercent: z.number().finite().min(0).max(100).nullable(),
  supplier: z.string().trim().min(1).max(200),
  effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  sourceReference: z.string().trim().min(1).max(2000),
  formula: z.string().max(500).optional(),
  assemblyId: z.string().max(120).optional(),
  assemblyName: z.string().max(200).optional(),
  lineKey: z.string().max(120).optional(),
}).strict();
export type TemplateLine = z.infer<typeof templateLineSchema>;

export const quoteTemplateSchema = z.object({
  schema: z.literal("xray.quote-template/v1"),
  id: z.string().min(1).max(120),
  version: z.number().int().positive(),
  name: z.string().trim().min(1).max(200),
  trade: z.string().trim().min(1).max(80),
  currency: z.string().regex(/^[A-Z]{3}$/),
  notes: z.string().max(2000).default(""),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  lines: z.array(templateLineSchema).min(1).max(500),
  preliminaries: z.array(z.object({
    label: z.string().trim().min(1).max(200),
    kind: z.enum(["fixed", "time-related", "percent-of-measured"]),
    currency: z.string().regex(/^[A-Z]{3}$/),
    taxBasis: z.enum(["exclusive", "inclusive"]),
    taxPercent: z.number().finite().min(0).max(100).nullable(),
    amount: z.string().optional(),
    weeklyRate: z.string().optional(),
    weeks: z.string().optional(),
    percent: z.string().optional(),
    source: z.string().trim().min(1).max(1000),
  }).strict()).max(100).default([]),
}).strict();
export type QuoteTemplate = z.infer<typeof quoteTemplateSchema>;

/** Looplet-compatible quote template exchange format (same totals in X-Ray and Looplet quoting). */
export const loopletQuoteTemplateSchema = z.object({
  schema: z.literal("looplet.quote-template/v1"),
  templateId: z.string().min(1).max(120),
  version: z.number().int().positive(),
  name: z.string().trim().min(1).max(200),
  trade: z.string().trim().min(1).max(80),
  currency: z.string().regex(/^[A-Z]{3}$/),
  gstIncluded: z.boolean(),
  gstRatePercent: z.number().finite().min(0).max(100),
  updatedAt: z.string().datetime(),
  notes: z.string().max(2000).default(""),
  items: z.array(z.object({
    title: z.string().trim().min(1).max(300),
    sku: z.string().max(100).default(""),
    unit: z.string().trim().min(1).max(40),
    quantity: z.number().finite().nonnegative(),
    unitPriceExGst: z.number().finite().positive(),
    gstPercent: z.number().finite().min(0).max(100),
    supplier: z.string().trim().min(1).max(200),
    rateDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    sourceReference: z.string().trim().min(1).max(2000),
    formula: z.string().max(500).optional(),
  }).strict()).min(1).max(500),
  expectedSubtotalExGst: z.string().regex(/^\d+(?:\.\d{2})?$/),
  expectedGst: z.string().regex(/^\d+(?:\.\d{2})?$/),
  expectedTotalIncGst: z.string().regex(/^\d+(?:\.\d{2})?$/),
}).strict();
export type LoopletQuoteTemplate = z.infer<typeof loopletQuoteTemplateSchema>;

export const accountPriceBookSchema = z.object({
  schema: z.literal("xray.account-price-book/v1"),
  id: z.string().min(1).max(120),
  name: z.string().trim().min(1).max(120),
  supplier: z.string().trim().min(1).max(200),
  currency: z.string().regex(/^[A-Z]{3}$/),
  taxBasis: z.enum(["exclusive", "inclusive", "unspecified"]),
  taxPercent: z.number().finite().min(0).max(100).nullable(),
  effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  sourceReference: z.string().trim().min(1).max(2000),
  revision: z.number().int().positive(),
  sharedAt: z.string().datetime(),
  rows: z.array(z.object({
    stockCode: z.string().max(100),
    description: z.string().trim().min(1).max(300),
    unit: z.string().trim().min(1).max(40),
    rate: z.number().finite().nonnegative().nullable(),
  }).strict()).min(1).max(5000),
}).strict();
export type AccountPriceBook = z.infer<typeof accountPriceBookSchema>;

/* ==========================================================================
 * 3. Built-In Australian Formula Assemblies
 * ========================================================================== */

const DEFAULT_RATE_DATE = "2026-12-01";

export const BUILTIN_ASSEMBLIES: readonly FormulaAssembly[] = [
  formulaAssemblySchema.parse({
    id: "colorbond-fence-1800",
    name: "1.8 m Colorbond Fence",
    trade: "Fencing",
    version: 1,
    builtIn: true,
    description: "Standard Australian 1.8 m Colorbond steel boundary fence with steel posts, rails, infill sheets, concrete, labour, and optional gates.",
    inputs: [
      { key: "L", label: "Fence run length", unit: "m", defaultValue: 82.12, takeoffCompatibleUnit: "m" },
      { key: "H", label: "Fence height", unit: "m", defaultValue: 1.8 },
      { key: "double_gates", label: "Double driveway gates", unit: "each", defaultValue: 1, takeoffCompatibleUnit: "each", integerOnly: true },
      { key: "single_gates", label: "Single pedestrian gates", unit: "each", defaultValue: 0, takeoffCompatibleUnit: "each", integerOnly: true },
    ],
    parameters: [
      { key: "post_spacing", label: "Post spacing (bay width)", unit: "m", value: 2.365, source: "supplier-spec", sourceNote: "Lysaght Neetascreen standard 2,365 mm panel width" },
      { key: "rails_per_bay", label: "Rails per bay", unit: "each", value: 2, source: "supplier-spec", sourceNote: "Top and bottom Colorbond rails" },
      { key: "sheets_per_bay", label: "Infill sheets per bay", unit: "each", value: 3, source: "supplier-spec", sourceNote: "3 × 762 mm cover sheets per 2,365 mm bay" },
      { key: "bags_per_post", label: "Concrete bags per post", unit: "bag", value: 1.5, source: "company-default", sourceNote: "1.5 × 20 kg rapid-set bags per post footing" },
    ],
    lines: [
      {
        key: "posts",
        description: "Colorbond fence posts (2400 mm)",
        unit: "each",
        formula: "when(min(L, H), ceil(L / post_spacing) + 1, 0)",
        rate: 28.5,
        currency: "AUD",
        taxBasis: "exclusive",
        taxPercent: 10,
        supplier: "Standard AU Fencing Reference",
        effectiveDate: DEFAULT_RATE_DATE,
        sourceReference: "Assembly formula · verify against your supplier sheet",
      },
      {
        key: "rails",
        description: "Colorbond top & bottom rails (2365 mm)",
        unit: "each",
        formula: "when(min(L, H), ceil(L / post_spacing) * rails_per_bay, 0)",
        rate: 18.2,
        currency: "AUD",
        taxBasis: "exclusive",
        taxPercent: 10,
        supplier: "Standard AU Fencing Reference",
        effectiveDate: DEFAULT_RATE_DATE,
        sourceReference: "Assembly formula · verify against your supplier sheet",
      },
      {
        key: "sheets",
        description: "Colorbond infill sheets (1.8 m)",
        unit: "each",
        formula: "when(min(L, H), ceil(L / post_spacing) * sheets_per_bay, 0)",
        rate: 24.8,
        currency: "AUD",
        taxBasis: "exclusive",
        taxPercent: 10,
        supplier: "Standard AU Fencing Reference",
        effectiveDate: DEFAULT_RATE_DATE,
        sourceReference: "Assembly formula · verify against your supplier sheet",
      },
      {
        key: "concrete",
        description: "Rapid-set post concrete (20 kg bag)",
        unit: "bag",
        formula: "when(min(L, H), ceil((ceil(L / post_spacing) + 1) * bags_per_post), 0)",
        rate: 11.4,
        currency: "AUD",
        taxBasis: "exclusive",
        taxPercent: 10,
        supplier: "Standard AU Fencing Reference",
        effectiveDate: DEFAULT_RATE_DATE,
        sourceReference: "Assembly formula · verify against your supplier sheet",
      },
      {
        key: "labour",
        description: "Colorbond fence installation labour",
        unit: "m",
        formula: "when(min(L, H), round(L * 100) / 100, 0)",
        rate: 48.0,
        currency: "AUD",
        taxBasis: "exclusive",
        taxPercent: 10,
        supplier: "Company labour rate",
        effectiveDate: DEFAULT_RATE_DATE,
        sourceReference: "Assembly formula · company default labour rate",
      },
      {
        key: "double_gate",
        description: "Double driveway gate (Colorbond 1.8 m, supply & install)",
        unit: "each",
        formula: "when(H, double_gates, 0)",
        rate: 1450.0,
        currency: "AUD",
        taxBasis: "exclusive",
        taxPercent: 10,
        supplier: "Standard AU Fencing Reference",
        effectiveDate: DEFAULT_RATE_DATE,
        sourceReference: "Assembly formula · double gate allowance",
        omitWhenZero: true,
      },
      {
        key: "single_gate",
        description: "Pedestrian gate (Colorbond 1.8 m, supply & install)",
        unit: "each",
        formula: "when(H, single_gates, 0)",
        rate: 520.0,
        currency: "AUD",
        taxBasis: "exclusive",
        taxPercent: 10,
        supplier: "Standard AU Fencing Reference",
        effectiveDate: DEFAULT_RATE_DATE,
        sourceReference: "Assembly formula · single gate allowance",
        omitWhenZero: true,
      },
    ],
  }),
  formulaAssemblySchema.parse({
    id: "post-rail-mesh-fence",
    name: "Post & Rail + Mesh Rural Fence",
    trade: "Fencing",
    version: 1,
    builtIn: true,
    description: "Rural hardwood post-and-rail boundary fence with galvanized wire/snake mesh and entry gate.",
    inputs: [
      { key: "L", label: "Fence run length", unit: "m", defaultValue: 95.53, takeoffCompatibleUnit: "m" },
      { key: "H", label: "Fence height", unit: "m", defaultValue: 1.4 },
      { key: "gates", label: "Entry gates", unit: "each", defaultValue: 1, takeoffCompatibleUnit: "each", integerOnly: true },
    ],
    parameters: [
      { key: "post_spacing", label: "Post centres", unit: "m", value: 2.4, source: "supplier-spec", sourceNote: "2,400 mm standard rural post spacing" },
      { key: "rails_per_bay", label: "Horizontal rails", unit: "each", value: 3, source: "company-default", sourceNote: "3-rail rural specification" },
      { key: "bags_per_post", label: "Concrete bags per post", unit: "bag", value: 2, source: "company-default", sourceNote: "2 × 20 kg bags per timber post" },
    ],
    lines: [
      { key: "posts", description: "Hardwood fence posts (150×100)", unit: "each", formula: "when(min(L, H), ceil(L / post_spacing) + 1, 0)", rate: 64.0, currency: "AUD", taxBasis: "exclusive", taxPercent: 10, supplier: "Rural Fencing Reference", effectiveDate: DEFAULT_RATE_DATE, sourceReference: "Assembly formula" },
      { key: "rails", description: "Hardwood rails (linear metres)", unit: "m", formula: "when(min(L, H), round(L * rails_per_bay * 100) / 100, 0)", rate: 16.5, currency: "AUD", taxBasis: "exclusive", taxPercent: 10, supplier: "Rural Fencing Reference", effectiveDate: DEFAULT_RATE_DATE, sourceReference: "Assembly formula" },
      { key: "mesh", description: "Galvanised rural / snake mesh", unit: "m2", formula: "when(min(L, H), round(L * H * 100) / 100, 0)", rate: 12.8, currency: "AUD", taxBasis: "exclusive", taxPercent: 10, supplier: "Rural Fencing Reference", effectiveDate: DEFAULT_RATE_DATE, sourceReference: "Assembly formula" },
      { key: "concrete", description: "Post footing concrete (20 kg bag)", unit: "bag", formula: "when(min(L, H), ceil((ceil(L / post_spacing) + 1) * bags_per_post), 0)", rate: 11.4, currency: "AUD", taxBasis: "exclusive", taxPercent: 10, supplier: "Rural Fencing Reference", effectiveDate: DEFAULT_RATE_DATE, sourceReference: "Assembly formula" },
      { key: "labour", description: "Post & rail installation labour", unit: "m", formula: "when(min(L, H), round(L * 100) / 100, 0)", rate: 62.0, currency: "AUD", taxBasis: "exclusive", taxPercent: 10, supplier: "Company labour rate", effectiveDate: DEFAULT_RATE_DATE, sourceReference: "Assembly formula" },
      { key: "gate", description: "Rural entry gate (supply & hang)", unit: "each", formula: "when(H, gates, 0)", rate: 1680.0, currency: "AUD", taxBasis: "exclusive", taxPercent: 10, supplier: "Rural Fencing Reference", effectiveDate: DEFAULT_RATE_DATE, sourceReference: "Assembly formula", omitWhenZero: true },
    ],
  }),
  formulaAssemblySchema.parse({
    id: "metal-roof-batten",
    name: "Metal Roof Sheet & Batten Assembly",
    trade: "Roofing",
    version: 1,
    builtIn: true,
    description: "Colorbond corrugated roof sheeting with roof battens, sarking, fasteners, and installation labour.",
    inputs: [
      { key: "A", label: "Sloped roof area", unit: "m2", defaultValue: 145.35, takeoffCompatibleUnit: "m2" },
      { key: "P", label: "Gutter / ridge perimeter", unit: "m", defaultValue: 56.0, takeoffCompatibleUnit: "m" },
    ],
    parameters: [
      { key: "waste_pct", label: "Sheet waste allowance", unit: "%", value: 10, source: "company-default", sourceNote: "10% hip/valley cutting waste" },
      { key: "batten_spacing", label: "Batten spacing", unit: "m", value: 0.9, source: "supplier-spec", sourceNote: "900 mm max corrugated batten centres" },
    ],
    lines: [
      { key: "sheeting", description: "Colorbond Custom Orb 0.42 BMT roof sheeting", unit: "m2", formula: "round(A * (1 + waste_pct / 100) * 100) / 100", rate: 34.5, currency: "AUD", taxBasis: "exclusive", taxPercent: 10, supplier: "AU Roofing Reference", effectiveDate: DEFAULT_RATE_DATE, sourceReference: "Assembly formula" },
      { key: "battens", description: "40 mm steel roof battens", unit: "m", formula: "ceil(A / batten_spacing)", rate: 4.8, currency: "AUD", taxBasis: "exclusive", taxPercent: 10, supplier: "AU Roofing Reference", effectiveDate: DEFAULT_RATE_DATE, sourceReference: "Assembly formula" },
      { key: "sarking", description: "Reflective roof sarking blanket", unit: "m2", formula: "ceil(A * 1.08)", rate: 11.2, currency: "AUD", taxBasis: "exclusive", taxPercent: 10, supplier: "AU Roofing Reference", effectiveDate: DEFAULT_RATE_DATE, sourceReference: "Assembly formula" },
      { key: "flashing", description: "Ridge capping & barge flashing", unit: "m", formula: "round(P * 100) / 100", rate: 28.0, currency: "AUD", taxBasis: "exclusive", taxPercent: 10, supplier: "AU Roofing Reference", effectiveDate: DEFAULT_RATE_DATE, sourceReference: "Assembly formula", omitWhenZero: true },
      { key: "labour", description: "Roof sheeting & batten installation", unit: "m2", formula: "round(A * 100) / 100", rate: 42.0, currency: "AUD", taxBasis: "exclusive", taxPercent: 10, supplier: "Company labour rate", effectiveDate: DEFAULT_RATE_DATE, sourceReference: "Assembly formula" },
    ],
  }),
  formulaAssemblySchema.parse({
    id: "concrete-slab-reo",
    name: "Concrete Slab & Mesh Assembly",
    trade: "Concrete & Structure",
    version: 1,
    builtIn: true,
    description: "Concrete floor slab with SL82 reinforcing mesh, bar chairs, polythene vapour barrier, and pour/finish.",
    inputs: [
      { key: "A", label: "Slab plan area", unit: "m2", defaultValue: 122.0, takeoffCompatibleUnit: "m2" },
      { key: "P", label: "Slab edge perimeter", unit: "m", defaultValue: 46.0, takeoffCompatibleUnit: "m" },
    ],
    parameters: [
      { key: "thickness_m", label: "Slab thickness", unit: "m", value: 0.15, source: "company-default", sourceNote: "150 mm nominal slab thickness" },
      { key: "waste_pct", label: "Concrete over-order", unit: "%", value: 7, source: "company-default", sourceNote: "7% pump line + excavation allowance" },
      { key: "mesh_sheet_m2", label: "Net cover per SL82 sheet", unit: "m2", value: 11.52, source: "supplier-spec", sourceNote: "6.0 × 2.4 m sheet less 200 mm laps" },
    ],
    lines: [
      { key: "concrete", description: "Ready-mix N25 concrete supply", unit: "m3", formula: "when(min(A, thickness_m), round(A * thickness_m * (1 + waste_pct / 100) * 100) / 100, 0)", rate: 285.0, currency: "AUD", taxBasis: "exclusive", taxPercent: 10, supplier: "AU Concrete Reference", effectiveDate: DEFAULT_RATE_DATE, sourceReference: "Assembly formula" },
      { key: "mesh", description: "SL82 reinforcing mesh sheets (6×2.4 m)", unit: "each", formula: "when(min(A, thickness_m), ceil(A / mesh_sheet_m2), 0)", rate: 128.0, currency: "AUD", taxBasis: "exclusive", taxPercent: 10, supplier: "AU Concrete Reference", effectiveDate: DEFAULT_RATE_DATE, sourceReference: "Assembly formula" },
      { key: "membrane", description: "200 um builder's polythene vapour barrier", unit: "m2", formula: "when(min(A, thickness_m), ceil(A * 1.1), 0)", rate: 3.4, currency: "AUD", taxBasis: "exclusive", taxPercent: 10, supplier: "AU Concrete Reference", effectiveDate: DEFAULT_RATE_DATE, sourceReference: "Assembly formula" },
      { key: "formwork", description: "Perimeter edge formwork & stripping", unit: "m", formula: "when(min(A, min(P, thickness_m)), round(P * 100) / 100, 0)", rate: 36.0, currency: "AUD", taxBasis: "exclusive", taxPercent: 10, supplier: "Company labour rate", effectiveDate: DEFAULT_RATE_DATE, sourceReference: "Assembly formula", omitWhenZero: true },
      { key: "pour_finish", description: "Concrete pump, place & helicopter trowel finish", unit: "m2", formula: "when(min(A, thickness_m), round(A * 100) / 100, 0)", rate: 46.0, currency: "AUD", taxBasis: "exclusive", taxPercent: 10, supplier: "Company labour rate", effectiveDate: DEFAULT_RATE_DATE, sourceReference: "Assembly formula" },
    ],
  }),
];

/* ==========================================================================
 * 4. Assembly Evaluation (exact BigInt cent reconciliation)
 * ========================================================================== */

export type EvaluatedAssemblyLine = {
  spec: AssemblyLineSpec;
  quantity: string;
  amount: string;
  amountMinor: bigint;
  staleDays: number | null;
  isStale: boolean;
};

export type EvaluatedAssembly = {
  assembly: FormulaAssembly;
  inputs: Record<string, number>;
  parameters: AssemblyParameter[];
  inputSummary: string;
  lines: EvaluatedAssemblyLine[];
  currency: string;
  taxMode: ProjectTaxMode;
  taxPercent: number;
  subtotalExGst: string;
  gstAmount: string;
  totalIncGst: string;
};

export type AssemblyTaxOption = {
  taxMode: ProjectTaxMode;
  taxPercent: number;
};

function formatDecimalQuantity(n: number): string {
  if (!Number.isFinite(n) || n < 0) throw Error("Assembly formula produced a negative or invalid quantity.");
  if (n > 1e9) throw Error("Assembly formula produced a quantity above the 1,000,000,000 limit.");
  const fixed = Number(n.toFixed(6));
  return fixed.toString();
}

function formatCents(minor: bigint): string {
  const sign = minor < 0n ? "-" : "";
  const abs = minor < 0n ? -minor : minor;
  const digits = abs.toString().padStart(3, "0");
  return `${sign}${digits.slice(0, -2)}.${digits.slice(-2)}`;
}

export function evaluateAssembly(
  assembly: FormulaAssembly,
  rawInputs: Record<string, number>,
  parameterOverrides: Record<string, number> = {},
  now: Date = new Date(),
  projectTax?: AssemblyTaxOption,
): EvaluatedAssembly {
  const inputs: Record<string, number> = {};
  const vars: Record<string, number> = {};
  const summaryParts: string[] = [];

  for (const field of assembly.inputs) {
    const val = Object.hasOwn(rawInputs, field.key) ? rawInputs[field.key]! : field.defaultValue;
    if (!Number.isFinite(val) || val < 0) throw Error(`${field.label} must be zero or greater.`);
    if (isWholeCountInput(field) && !Number.isInteger(val)) {
      throw Error(`${field.label} must be a whole number (0, 1, 2, …).`);
    }
    inputs[field.key] = val;
    vars[field.key] = val;
    summaryParts.push(`${field.key}=${val}${field.unit ? ` ${field.unit}` : ""}`);
  }

  const parameters: AssemblyParameter[] = assembly.parameters.map((param) => {
    const overridden = Object.hasOwn(parameterOverrides, param.key) && parameterOverrides[param.key] !== param.value;
    const value = overridden ? parameterOverrides[param.key]! : param.value;
    if (!Number.isFinite(value) || value < 0) throw Error(`${param.label} must be zero or greater.`);
    vars[param.key] = value;
    return overridden
      ? { ...param, value, source: "user-override" as const, sourceNote: `Overridden from ${param.value} (${param.sourceNote})` }
      : param;
  });

  const effectiveTaxMode: ProjectTaxMode = projectTax?.taxMode ?? "au-gst-10";
  const effectiveTaxPercentFor = (spec: AssemblyLineSpec): number => {
    if (spec.taxBasis !== "exclusive") return spec.taxPercent;
    if (!projectTax) return spec.taxPercent;
    return projectTax.taxMode === "gst-free" ? 0 : projectTax.taxPercent;
  };

  const lines: EvaluatedAssemblyLine[] = [];
  let subtotalMinor = 0n;
  let gstMinor = 0n;

  for (const spec of assembly.lines) {
    const computed = evaluateAssemblyFormula(spec.formula, vars);
    if (computed < 0) throw Error(`Formula for "${spec.description}" returned a negative quantity (${computed}).`);
    if (computed === 0 && spec.omitWhenZero) continue;
    if (computed === 0) continue;
    const qtyStr = formatDecimalQuantity(computed);
    const amount = priceLineAmount(spec.rate, qtyStr, 2);
    const amountMinor = BigInt(amount.replace(".", ""));
    const taxPct = effectiveTaxPercentFor(spec);
    const pctScaled = BigInt(Math.round(taxPct * 100));
    const lineGst = spec.taxBasis === "exclusive" && taxPct > 0
      ? (amountMinor * pctScaled + 5000n) / 10000n
      : 0n;
    subtotalMinor += amountMinor;
    gstMinor += lineGst;
    const age = rateAgeDays(spec.effectiveDate, now);
    lines.push({
      spec,
      quantity: qtyStr,
      amount,
      amountMinor,
      staleDays: age,
      isStale: isRateStale(spec.effectiveDate, now, STALE_RATE_DAYS),
    });
  }

  return {
    assembly,
    inputs,
    parameters,
    inputSummary: summaryParts.join(", "),
    lines,
    currency: assembly.lines[0]?.currency ?? "AUD",
    taxMode: effectiveTaxMode,
    taxPercent: projectTax ? (projectTax.taxMode === "gst-free" ? 0 : projectTax.taxPercent) : (assembly.lines[0]?.taxPercent ?? 10),
    subtotalExGst: formatCents(subtotalMinor),
    gstAmount: formatCents(gstMinor),
    totalIncGst: formatCents(subtotalMinor + gstMinor),
  };
}

/* ==========================================================================
 * 5. Atomic PriceBookLibrary Applicators (always exact revision + 1)
 * ========================================================================== */

const csvCell = (value: string) => (/[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value);

async function sha256HexAsync(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function buildSingleBatchBookImport(
  bookTitle: string,
  meta: {
    supplier: string;
    currency: string;
    taxBasis: PriceMetadata["taxBasis"];
    taxPercent: number | null;
    effectiveDate: string;
    sourceReference: string;
  },
  rows: { stockCode: string; description: string; unit: string; rate: number }[],
) {
  const csvLines = ["Stock code,Description,Unit,Rate"];
  for (const r of rows) {
    csvLines.push([csvCell(r.stockCode), csvCell(r.description), csvCell(r.unit), r.rate.toFixed(6).replace(/\.?0+$/, "")].join(","));
  }
  const csvText = `${csvLines.join("\r\n")}\r\n`;
  const table = parsePriceCsv(csvText, ",");
  const mapping = suggestPriceMapping(table.headers);
  const preview = previewPriceRows(table, mapping);
  if (preview.errors.length || preview.rows.length !== rows.length) {
    throw Error(preview.errors[0] ?? "Could not build price book rows.");
  }
  return priceImportSchema.parse({
    metadata: {
      supplier: meta.supplier,
      currency: meta.currency,
      amountDecimals: 2,
      taxBasis: meta.taxBasis,
      taxPercent: meta.taxBasis === "unspecified" ? null : meta.taxPercent,
      effectiveDate: meta.effectiveDate,
      sourceReference: meta.sourceReference,
    },
    source: {
      fileName: `${bookTitle.replace(/[^a-zA-Z0-9 _.-]/g, "").slice(0, 180) || "rates"}.csv`,
      sha256: await sha256HexAsync(csvText),
      sizeBytes: new TextEncoder().encode(csvText).length,
      kind: "csv",
      delimiter: ",",
      headerRow: 1,
      headers: table.headers,
      mapping,
    },
    rows: preview.rows,
  });
}

function sameRevisionRates(a: PriceBook["revisions"][number], b: ReturnType<typeof priceImportSchema.parse>): boolean {
  if (
    a.metadata.supplier !== b.metadata.supplier ||
    a.metadata.currency !== b.metadata.currency ||
    a.metadata.taxBasis !== b.metadata.taxBasis ||
    a.metadata.taxPercent !== b.metadata.taxPercent ||
    a.metadata.effectiveDate !== b.metadata.effectiveDate ||
    a.rows.length !== b.rows.length
  ) {
    return false;
  }
  return a.rows.every((r, idx) => {
    const o = b.rows[idx]!;
    return r.description === o.description && r.unit === o.unit && r.rate === o.rate && r.stockCode === o.stockCode;
  });
}

/**
 * Applies an evaluated Formula Assembly to a project's PriceBookLibrary in ONE atomic
 * `revision + 1` transition. Replaces prior lines from the same `assemblyId` while keeping
 * every other worksheet line and every saved price book revision intact.
 */
export async function applyAssemblyToLibrary(
  library: PriceBookLibrary,
  evaluated: EvaluatedAssembly,
  options: {
    now?: string;
    makeId?: () => ReturnType<typeof crypto.randomUUID>;
    takeoff?: TakeoffLink;
  } = {},
): Promise<PriceBookLibrary> {
  const current = priceBookLibrarySchema.parse(library);
  if (!evaluated.lines.length) throw Error("Assembly produced no non-zero lines to apply.");
  const now = options.now ?? new Date().toISOString();
  const makeId = options.makeId ?? (() => crypto.randomUUID());

  const bookName = `Assembly: ${evaluated.assembly.name}`.slice(0, 120);
  const firstSpec = evaluated.lines[0]!.spec;
  const incoming = await buildSingleBatchBookImport(
    bookName,
    {
      supplier: firstSpec.supplier,
      currency: firstSpec.currency,
      taxBasis: firstSpec.taxBasis,
      // Exclusive assembly books inherit the project's live tax setting (AU GST 10%, GST-free 0%, or custom %)
      // so switching a project to GST-free immediately zeroes GST before or after applying an assembly.
      taxPercent: firstSpec.taxBasis === "exclusive" ? null : firstSpec.taxPercent,
      effectiveDate: firstSpec.effectiveDate,
      sourceReference: `Assembly "${evaluated.assembly.name}" v${evaluated.assembly.version} (${evaluated.inputSummary})`,
    },
    evaluated.lines.map((l, idx) => ({
      stockCode: `${evaluated.assembly.id}-${l.spec.key}-${idx + 1}`.slice(0, 80),
      description: l.spec.description,
      unit: l.spec.unit,
      rate: l.spec.rate,
    })),
  );

  let books = current.books;
  let bookId: string;
  let bookRevision: number;

  const existingBook = current.books.find((b) => !b.archived && b.name === bookName);
  if (existingBook) {
    const latest = existingBook.revisions.at(-1)!;
    if (sameRevisionRates(latest, incoming)) {
      bookId = existingBook.id;
      bookRevision = latest.revision;
    } else {
      const appended = appendPriceBookRevision(current, incoming, bookName, existingBook.id, makeId, now);
      books = appended.books;
      bookId = existingBook.id;
      bookRevision = latest.revision + 1;
    }
  } else {
    const appended = appendPriceBookRevision(current, incoming, bookName, null, makeId, now);
    books = appended.books;
    const created = books.at(-1)!;
    bookId = created.id;
    bookRevision = 1;
  }

  // Keep all unrelated worksheet lines; replace lines previously generated by this assembly.
  const keptLines = current.worksheet.filter((l) => l.assembly?.assemblyId !== evaluated.assembly.id);
  const addedLines: PriceBookLibrary["worksheet"] = evaluated.lines.map((evLine, idx) => {
    const assemblyMeta: AssemblyLink = {
      assemblyId: evaluated.assembly.id,
      assemblyName: evaluated.assembly.name,
      lineKey: evLine.spec.key,
      formula: evLine.spec.formula,
      basis: "assembly-derived",
      computedQuantity: evLine.quantity,
      inputSummary: evaluated.inputSummary,
    };
    return {
      id: makeId(),
      bookId,
      bookRevision,
      sourceLine: idx + 2,
      quantity: evLine.quantity,
      addedAt: now,
      ...(options.takeoff ? { takeoff: options.takeoff } : {}),
      assembly: assemblyMeta,
    };
  });

  return priceBookLibrarySchema.parse({
    ...current,
    revision: current.revision + 1,
    books,
    worksheet: [...keptLines, ...addedLines],
  });
}

/**
 * Records an explicit estimator override on an assembly-derived worksheet line while preserving
 * the original formula & computed quantity for audit traceability.
 */
export function overrideAssemblyLineQuantity(
  library: PriceBookLibrary,
  lineId: string,
  newQuantity: string,
  reason: string,
): PriceBookLibrary {
  const current = priceBookLibrarySchema.parse(library);
  const trimmedQty = newQuantity.trim();
  if (!/^\d{1,10}(?:\.\d{1,6})?$/.test(trimmedQty) || Number(trimmedQty) <= 0 || Number(trimmedQty) > 1e9) {
    throw Error("Enter a positive override quantity (up to 6 decimal places).");
  }
  const trimmedReason = reason.trim();
  if (!trimmedReason) throw Error("Enter a short reason for overriding the formula quantity.");
  const target = current.worksheet.find((l) => l.id === lineId);
  if (!target) throw Error("Worksheet line not found.");
  if (!target.assembly) throw Error("Only assembly-derived lines support formula override tracking.");

  const nextWorksheet = current.worksheet.map((line) =>
    line.id === lineId
      ? {
          ...line,
          quantity: trimmedQty,
          assembly: {
            ...line.assembly!,
            basis: "override" as const,
            overrideReason: trimmedReason.slice(0, 400),
          },
        }
      : line,
  );
  return priceBookLibrarySchema.parse({
    ...current,
    revision: current.revision + 1,
    worksheet: nextWorksheet,
  });
}

/**
 * Restores a previous worksheet snapshot as a valid `revision + 1` undo step while preserving
 * all append-only book revisions, issued quotes, and cost control history.
 */
export function undoWorksheetToSnapshot(
  current: PriceBookLibrary,
  previousWorksheet: PriceBookLibrary["worksheet"],
): PriceBookLibrary {
  const parsedCurrent = priceBookLibrarySchema.parse(current);
  return priceBookLibrarySchema.parse({
    ...parsedCurrent,
    revision: parsedCurrent.revision + 1,
    worksheet: previousWorksheet,
  });
}

/* ==========================================================================
 * 6. Quote Templates: Capture, Edit (v1 -> v2), Apply, & Looplet Exchange
 * ========================================================================== */

export function captureQuoteTemplateFromLibrary(
  library: PriceBookLibrary,
  meta: {
    name: string;
    trade: string;
    notes?: string;
    existingTemplate?: QuoteTemplate | null;
    now?: string;
    makeId?: () => string;
  },
): QuoteTemplate {
  const current = priceBookLibrarySchema.parse(library);
  if (!current.worksheet.length) throw Error("Add at least one priced line before saving a quote template.");
  const now = meta.now ?? new Date().toISOString();
  const makeId = meta.makeId ?? (() => crypto.randomUUID());

  const projectTax = resolveProjectTaxSetting(current);
  const lines: TemplateLine[] = current.worksheet.map((line) => {
    const resolved = resolvePricedLine(current, line);
    const m = resolved.revision.metadata;
    const effectivePct = m.taxBasis === "exclusive"
      ? (line.assembly || m.taxPercent === null ? projectTax.taxPercent : m.taxPercent)
      : m.taxPercent;
    return {
      description: resolved.row.description,
      stockCode: resolved.row.stockCode,
      unit: resolved.row.unit,
      quantity: line.quantity,
      rate: resolved.row.rate,
      currency: m.currency,
      taxBasis: m.taxBasis,
      taxPercent: effectivePct,
      supplier: m.supplier,
      effectiveDate: m.effectiveDate,
      sourceReference: m.sourceReference,
      ...(line.assembly
        ? {
            formula: line.assembly.formula,
            assemblyId: line.assembly.assemblyId,
            assemblyName: line.assembly.assemblyName,
            lineKey: line.assembly.lineKey,
          }
        : {}),
    };
  });

  const prelims = (current.preliminaries ?? []).map((p) => ({
    label: p.label,
    kind: p.kind,
    currency: p.currency,
    taxBasis: p.taxBasis,
    taxPercent: p.taxPercent,
    ...(p.amount !== undefined ? { amount: p.amount } : {}),
    ...(p.weeklyRate !== undefined ? { weeklyRate: p.weeklyRate } : {}),
    ...(p.weeks !== undefined ? { weeks: p.weeks } : {}),
    ...(p.percent !== undefined ? { percent: p.percent } : {}),
    source: p.source,
  }));

  const existing = meta.existingTemplate;
  return quoteTemplateSchema.parse({
    schema: "xray.quote-template/v1",
    id: existing ? existing.id : makeId(),
    version: existing ? existing.version + 1 : 1,
    name: meta.name.trim(),
    trade: meta.trade.trim() || "General",
    currency: lines[0]?.currency ?? "AUD",
    notes: (meta.notes ?? existing?.notes ?? "").trim(),
    createdAt: existing ? existing.createdAt : now,
    updatedAt: now,
    lines,
    preliminaries: prelims,
  });
}

export function bumpQuoteTemplateVersion(
  template: QuoteTemplate,
  changes: { name?: string; trade?: string; notes?: string; lines?: TemplateLine[] },
  now = new Date().toISOString(),
): QuoteTemplate {
  const parsed = quoteTemplateSchema.parse(template);
  return quoteTemplateSchema.parse({
    ...parsed,
    version: parsed.version + 1,
    name: changes.name !== undefined ? changes.name.trim() : parsed.name,
    trade: changes.trade !== undefined ? changes.trade.trim() : parsed.trade,
    notes: changes.notes !== undefined ? changes.notes.trim() : parsed.notes,
    lines: changes.lines ?? parsed.lines,
    updatedAt: now,
  });
}

/**
 * Applies a saved Quote Template to a project in ONE atomic `revision + 1` update.
 * Pins the template's exact `version` and rates into project price books so future edits
 * to the template (v2, v3...) NEVER silently alter this project's quote.
 */
export async function applyTemplateToLibrary(
  library: PriceBookLibrary,
  template: QuoteTemplate,
  options: {
    replaceWorksheet?: boolean;
    now?: string;
    makeId?: () => ReturnType<typeof crypto.randomUUID>;
  } = {},
): Promise<PriceBookLibrary> {
  const current = priceBookLibrarySchema.parse(library);
  const tpl = quoteTemplateSchema.parse(template);
  const now = options.now ?? new Date().toISOString();
  const makeId = options.makeId ?? (() => crypto.randomUUID());

  // Group lines by (currency, taxBasis, taxPercent, supplier, effectiveDate) so every rate keeps its exact provenance & tax basis.
  const groups = new Map<string, { meta: TemplateLine; items: { line: TemplateLine; idx: number }[] }>();
  tpl.lines.forEach((line, idx) => {
    const gKey = JSON.stringify([line.currency, line.taxBasis, line.taxPercent, line.supplier, line.effectiveDate]);
    const g = groups.get(gKey) ?? { meta: line, items: [] };
    g.items.push({ line, idx });
    groups.set(gKey, g);
  });

  let books = current.books;
  const lineRefs = new Map<number, { bookId: string; bookRevision: number; sourceLine: number }>();

  let groupIdx = 0;
  for (const g of groups.values()) {
    groupIdx++;
    const bookName = `Template: ${tpl.name} v${tpl.version}${groups.size > 1 ? ` (${groupIdx})` : ""}`.slice(0, 120);
    const incoming = await buildSingleBatchBookImport(
      bookName,
      {
        supplier: g.meta.supplier,
        currency: g.meta.currency,
        taxBasis: g.meta.taxBasis,
        taxPercent: g.meta.taxBasis === "exclusive" && current.taxMode === "gst-free" ? null : g.meta.taxPercent,
        effectiveDate: g.meta.effectiveDate,
        sourceReference: `Quote template "${tpl.name}" v${tpl.version} (${tpl.trade})`,
      },
      g.items.map(({ line, idx }) => ({
        stockCode: line.stockCode || `TPL-${tpl.version}-${idx + 1}`,
        description: line.description,
        unit: line.unit,
        rate: line.rate,
      })),
    );
    const existingBook = books.find((b) => !b.archived && b.name === bookName);
    let bookId: string;
    let bookRevision: number;
    if (existingBook && sameRevisionRates(existingBook.revisions.at(-1)!, incoming)) {
      bookId = existingBook.id;
      bookRevision = existingBook.revisions.at(-1)!.revision;
    } else if (existingBook) {
      const nextRev = { ...incoming, revision: existingBook.revisions.length + 1, importedAt: now };
      books = books.map((b) => (b.id === existingBook.id ? { ...b, revisions: [...b.revisions, nextRev] } : b));
      bookId = existingBook.id;
      bookRevision = nextRev.revision;
    } else {
      const createdId = makeId();
      books = [...books, { id: createdId, name: bookName, archived: false, revisions: [{ ...incoming, revision: 1, importedAt: now }] }];
      bookId = createdId;
      bookRevision = 1;
    }
    g.items.forEach(({ idx }, rowOffset) => {
      lineRefs.set(idx, { bookId, bookRevision, sourceLine: rowOffset + 2 });
    });
  }

  const newLines: PriceBookLibrary["worksheet"] = tpl.lines.map((tplLine, idx) => {
    const ref = lineRefs.get(idx)!;
    const assemblyMeta: AssemblyLink = {
      assemblyId: tplLine.assemblyId ?? `template:${tpl.id}`,
      assemblyName: tplLine.assemblyName ?? tpl.name,
      lineKey: tplLine.lineKey ?? `line-${idx + 1}`,
      formula: tplLine.formula ?? tplLine.quantity,
      basis: "assembly-derived",
      computedQuantity: tplLine.quantity,
      inputSummary: `Template "${tpl.name}" v${tpl.version}`,
      templateRef: {
        templateId: tpl.id,
        templateName: tpl.name,
        version: tpl.version,
      },
    };
    return {
      id: makeId(),
      bookId: ref.bookId,
      bookRevision: ref.bookRevision,
      sourceLine: ref.sourceLine,
      quantity: tplLine.quantity,
      addedAt: now,
      assembly: assemblyMeta,
    };
  });

  const existingPrelims = current.preliminaries ?? [];
  const addedPrelims: NonNullable<PriceBookLibrary["preliminaries"]> = tpl.preliminaries.map((p) => ({
    id: makeId(),
    label: p.label,
    kind: p.kind,
    currency: p.currency,
    taxBasis: p.taxBasis,
    taxPercent: p.taxPercent,
    ...(p.amount !== undefined ? { amount: p.amount } : {}),
    ...(p.weeklyRate !== undefined ? { weeklyRate: p.weeklyRate } : {}),
    ...(p.weeks !== undefined ? { weeks: p.weeks } : {}),
    ...(p.percent !== undefined ? { percent: p.percent } : {}),
    source: p.source,
    notInMeasuredRates: true as const,
    addedAt: now,
  }));

  const nextWorksheet = options.replaceWorksheet ? newLines : [...current.worksheet, ...newLines];
  const nextPrelims = options.replaceWorksheet ? addedPrelims : [...existingPrelims, ...addedPrelims];

  return priceBookLibrarySchema.parse({
    ...current,
    revision: current.revision + 1,
    books,
    worksheet: nextWorksheet,
    ...(nextPrelims.length ? { preliminaries: nextPrelims } : {}),
  });
}

/** Exports a QuoteTemplate into Looplet's quoting template JSON format with cent-reconciled totals. */
export function exportLoopletQuoteTemplate(template: QuoteTemplate): LoopletQuoteTemplate {
  const tpl = quoteTemplateSchema.parse(template);
  let subtotalMinor = 0n;
  let gstMinor = 0n;

  const items = tpl.lines.map((line) => {
    const gstPct = line.taxPercent ?? 10;
    const rateExGst =
      line.taxBasis === "inclusive" && gstPct > 0
        ? Number((line.rate / (1 + gstPct / 100)).toFixed(6))
        : line.rate;
    const amountStr = priceLineAmount(rateExGst, line.quantity, 2);
    const minor = BigInt(amountStr.replace(".", ""));
    const lineGst = gstPct > 0 ? (minor * BigInt(Math.round(gstPct * 100)) + 5000n) / 10000n : 0n;
    subtotalMinor += minor;
    gstMinor += lineGst;
    return {
      title: line.description,
      sku: line.stockCode,
      unit: line.unit,
      quantity: Number(line.quantity),
      unitPriceExGst: rateExGst,
      gstPercent: gstPct,
      supplier: line.supplier,
      rateDate: line.effectiveDate,
      sourceReference: line.sourceReference,
      ...(line.formula ? { formula: line.formula } : {}),
    };
  });

  return loopletQuoteTemplateSchema.parse({
    schema: "looplet.quote-template/v1",
    templateId: tpl.id,
    version: tpl.version,
    name: tpl.name,
    trade: tpl.trade,
    currency: tpl.currency,
    gstIncluded: false,
    gstRatePercent: tpl.lines[0]?.taxPercent ?? 10,
    updatedAt: tpl.updatedAt,
    notes: tpl.notes,
    items,
    expectedSubtotalExGst: formatCents(subtotalMinor),
    expectedGst: formatCents(gstMinor),
    expectedTotalIncGst: formatCents(subtotalMinor + gstMinor),
  });
}

export function importLoopletQuoteTemplate(raw: unknown, now = new Date().toISOString()): QuoteTemplate {
  const lp = loopletQuoteTemplateSchema.parse(raw);
  return quoteTemplateSchema.parse({
    schema: "xray.quote-template/v1",
    id: lp.templateId,
    version: lp.version,
    name: lp.name,
    trade: lp.trade,
    currency: lp.currency,
    notes: lp.notes,
    createdAt: lp.updatedAt,
    updatedAt: now,
    lines: lp.items.map((item) => ({
      description: item.title,
      stockCode: item.sku,
      unit: item.unit,
      quantity: formatDecimalQuantity(item.quantity),
      rate: item.unitPriceExGst,
      currency: lp.currency,
      taxBasis: "exclusive",
      taxPercent: item.gstPercent,
      supplier: item.supplier,
      effectiveDate: item.rateDate,
      sourceReference: item.sourceReference,
      ...(item.formula ? { formula: item.formula } : {}),
    })),
    preliminaries: [],
  });
}

/* ==========================================================================
 * 7. Account-Level Shared Price Books (Carry Across Projects + Stale Check)
 * ========================================================================== */

export function shareBookToAccountRecord(book: PriceBook, now = new Date().toISOString()): AccountPriceBook {
  const latest = book.revisions.at(-1);
  if (!latest) throw Error("Price book has no saved revision to share.");
  return accountPriceBookSchema.parse({
    schema: "xray.account-price-book/v1",
    id: book.id,
    name: book.name,
    supplier: latest.metadata.supplier,
    currency: latest.metadata.currency,
    taxBasis: latest.metadata.taxBasis,
    taxPercent: latest.metadata.taxPercent,
    effectiveDate: latest.metadata.effectiveDate,
    sourceReference: latest.metadata.sourceReference,
    revision: latest.revision,
    sharedAt: now,
    rows: latest.rows.map((r) => ({
      stockCode: r.stockCode,
      description: r.description,
      unit: r.unit,
      rate: r.rate,
    })),
  });
}

export async function importAccountBookToLibrary(
  library: PriceBookLibrary,
  accountBook: AccountPriceBook,
  options: { now?: string; makeId?: () => ReturnType<typeof crypto.randomUUID> } = {},
): Promise<PriceBookLibrary> {
  const current = priceBookLibrarySchema.parse(library);
  const ab = accountPriceBookSchema.parse(accountBook);
  const now = options.now ?? new Date().toISOString();
  const makeId = options.makeId ?? (() => crypto.randomUUID());

  const numericRows = ab.rows.filter((r): r is { stockCode: string; description: string; unit: string; rate: number } => r.rate !== null);
  if (!numericRows.length) throw Error("Account price book contains no numeric rates to load.");

  const incoming = await buildSingleBatchBookImport(
    ab.name,
    {
      supplier: ab.supplier,
      currency: ab.currency,
      taxBasis: ab.taxBasis,
      taxPercent: ab.taxPercent,
      effectiveDate: ab.effectiveDate,
      sourceReference: `${ab.sourceReference} (Account library rev ${ab.revision})`.slice(0, 2000),
    },
    numericRows,
  );

  const existing = current.books.find((b) => !b.archived && b.name === ab.name);
  if (existing && sameRevisionRates(existing.revisions.at(-1)!, incoming)) {
    return priceBookLibrarySchema.parse({ ...current, revision: current.revision + 1 });
  }
  return appendPriceBookRevision(current, incoming, ab.name, existing?.id ?? null, makeId, now);
}

/* ==========================================================================
 * 8. Offline-First Account-Level IndexedDB Store (+ Memory Store for Tests)
 * ========================================================================== */

export type AccountQuoteLibrarySnapshot = {
  templates: QuoteTemplate[];
  customAssemblies: FormulaAssembly[];
  accountPriceBooks: AccountPriceBook[];
};

export interface AccountQuoteStore {
  loadAll(): Promise<AccountQuoteLibrarySnapshot>;
  saveTemplate(template: QuoteTemplate): Promise<QuoteTemplate>;
  deleteTemplate(id: string): Promise<void>;
  saveCustomAssembly(assembly: FormulaAssembly): Promise<FormulaAssembly>;
  deleteCustomAssembly(id: string): Promise<void>;
  saveAccountPriceBook(book: AccountPriceBook): Promise<AccountPriceBook>;
  deleteAccountPriceBook(id: string): Promise<void>;
}

const IDB_NAME = "xray-account-quote-library-v1";
const IDB_VERSION = 1;
const STORE_TEMPLATES = "templates";
const STORE_ASSEMBLIES = "customAssemblies";
const STORE_BOOKS = "accountPriceBooks";

function openAccountQuoteDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is unavailable in this environment."));
      return;
    }
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_TEMPLATES)) db.createObjectStore(STORE_TEMPLATES, { keyPath: "id" });
      if (!db.objectStoreNames.contains(STORE_ASSEMBLIES)) db.createObjectStore(STORE_ASSEMBLIES, { keyPath: "id" });
      if (!db.objectStoreNames.contains(STORE_BOOKS)) db.createObjectStore(STORE_BOOKS, { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Could not open account quote IndexedDB."));
  });
}

function idbGetAll<T>(db: IDBDatabase, storeName: string): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readonly");
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve((req.result as T[]) ?? []);
    req.onerror = () => reject(req.error ?? new Error(`Failed reading ${storeName}.`));
  });
}

function idbPut<T>(db: IDBDatabase, storeName: string, value: T): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error(`Failed writing ${storeName}.`));
  });
}

function idbDelete(db: IDBDatabase, storeName: string, id: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    tx.objectStore(storeName).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error(`Failed deleting from ${storeName}.`));
  });
}

export function memoryAccountQuoteStore(): AccountQuoteStore {
  const templates = new Map<string, QuoteTemplate>();
  const customAssemblies = new Map<string, FormulaAssembly>();
  const accountPriceBooks = new Map<string, AccountPriceBook>();
  return {
    async loadAll() {
      return {
        templates: [...templates.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
        customAssemblies: [...customAssemblies.values()],
        accountPriceBooks: [...accountPriceBooks.values()].sort((a, b) => b.sharedAt.localeCompare(a.sharedAt)),
      };
    },
    async saveTemplate(template) {
      const parsed = quoteTemplateSchema.parse(template);
      templates.set(parsed.id, parsed);
      return parsed;
    },
    async deleteTemplate(id) {
      templates.delete(id);
    },
    async saveCustomAssembly(assembly) {
      const parsed = formulaAssemblySchema.parse(assembly);
      customAssemblies.set(parsed.id, parsed);
      return parsed;
    },
    async deleteCustomAssembly(id) {
      customAssemblies.delete(id);
    },
    async saveAccountPriceBook(book) {
      const parsed = accountPriceBookSchema.parse(book);
      accountPriceBooks.set(parsed.id, parsed);
      return parsed;
    },
    async deleteAccountPriceBook(id) {
      accountPriceBooks.delete(id);
    },
  };
}

let cachedBrowserStore: AccountQuoteStore | null = null;

export function browserAccountQuoteStore(): AccountQuoteStore {
  if (cachedBrowserStore) return cachedBrowserStore;
  if (typeof indexedDB === "undefined") {
    cachedBrowserStore = memoryAccountQuoteStore();
    return cachedBrowserStore;
  }
  cachedBrowserStore = {
    async loadAll() {
      const db = await openAccountQuoteDb();
      try {
        const [rawTemplates, rawAssemblies, rawBooks] = await Promise.all([
          idbGetAll<unknown>(db, STORE_TEMPLATES),
          idbGetAll<unknown>(db, STORE_ASSEMBLIES),
          idbGetAll<unknown>(db, STORE_BOOKS),
        ]);
        const templates = rawTemplates
          .map((item) => quoteTemplateSchema.safeParse(item))
          .filter((r): r is { success: true; data: QuoteTemplate } => r.success)
          .map((r) => r.data)
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        const customAssemblies = rawAssemblies
          .map((item) => formulaAssemblySchema.safeParse(item))
          .filter((r): r is { success: true; data: FormulaAssembly } => r.success)
          .map((r) => r.data);
        const accountPriceBooks = rawBooks
          .map((item) => accountPriceBookSchema.safeParse(item))
          .filter((r): r is { success: true; data: AccountPriceBook } => r.success)
          .map((r) => r.data)
          .sort((a, b) => b.sharedAt.localeCompare(a.sharedAt));
        return { templates, customAssemblies, accountPriceBooks };
      } finally {
        db.close();
      }
    },
    async saveTemplate(template) {
      const parsed = quoteTemplateSchema.parse(template);
      const db = await openAccountQuoteDb();
      try {
        await idbPut(db, STORE_TEMPLATES, parsed);
        return parsed;
      } finally {
        db.close();
      }
    },
    async deleteTemplate(id) {
      const db = await openAccountQuoteDb();
      try {
        await idbDelete(db, STORE_TEMPLATES, id);
      } finally {
        db.close();
      }
    },
    async saveCustomAssembly(assembly) {
      const parsed = formulaAssemblySchema.parse(assembly);
      const db = await openAccountQuoteDb();
      try {
        await idbPut(db, STORE_ASSEMBLIES, parsed);
        return parsed;
      } finally {
        db.close();
      }
    },
    async deleteCustomAssembly(id) {
      const db = await openAccountQuoteDb();
      try {
        await idbDelete(db, STORE_ASSEMBLIES, id);
      } finally {
        db.close();
      }
    },
    async saveAccountPriceBook(book) {
      const parsed = accountPriceBookSchema.parse(book);
      const db = await openAccountQuoteDb();
      try {
        await idbPut(db, STORE_BOOKS, parsed);
        return parsed;
      } finally {
        db.close();
      }
    },
    async deleteAccountPriceBook(id) {
      const db = await openAccountQuoteDb();
      try {
        await idbDelete(db, STORE_BOOKS, id);
      } finally {
        db.close();
      }
    },
  };
  return cachedBrowserStore;
}

export { localDate };
