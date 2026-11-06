/**
 * C-11: formulas for parameters. A parameter may be an expression of other parameters, all in millimetres: numbers, parameter names (any case), + - * / and brackets, and six functions: min and max (one or more numbers), abs
 * (one), and ceil, floor and round (one number, or a number and a step: ceil(Width, 600) is Width rounded up to a multiple of 600, which is how a module or a sheet size is allowed for). Nothing is evaluated with `eval`:
 * the text is read by a small parser, checked, and only then run. Every refusal is a sentence that says what is wrong with the formula and, when it was given, whose it is.
 * This module knows nothing of the design: parameterSchema.ts hands it the parameters and the limits of a value.
 */
export const FORMULA_MAX_LENGTH = 200;
const MAX_TOKENS = 120, MAX_DEPTH = 24;
const FUNCTIONS: Record<string, readonly [min: number, max: number]> = { min: [1, 20], max: [1, 20], abs: [1, 1], ceil: [1, 2], floor: [1, 2], round: [1, 2] };
export const FORMULA_FUNCTIONS = Object.keys(FUNCTIONS);

export class FormulaError extends Error {}

type Node =
  | { t: "num"; v: number }
  | { t: "name"; name: string }
  | { t: "neg"; a: Node }
  | { t: "bin"; op: "+" | "-" | "*" | "/"; a: Node; b: Node }
  | { t: "call"; fn: string; args: Node[] };
type Token = { k: "num"; v: number; at: number } | { k: "id"; v: string; at: number } | { k: "op"; v: string; at: number };

const whose = (text: string, owner?: string) => (owner ? `The formula of ${owner}, "${text}",` : `The formula "${text}"`);

function tokens(text: string, owner?: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  while (i < text.length) {
    const c = text[i]!;
    if (/\s/.test(c)) { i++; continue; }
    const number = /^(\d+(\.\d*)?|\.\d+)/.exec(text.slice(i));
    if (number) { out.push({ k: "num", v: Number(number[0]), at: i }); i += number[0].length; }
    else if (/[A-Za-z]/.test(c)) { const id = /^[A-Za-z][A-Za-z0-9_]*/.exec(text.slice(i))![0]; out.push({ k: "id", v: id, at: i }); i += id.length; }
    else if ("+-*/(),".includes(c)) { out.push({ k: "op", v: c, at: i }); i++; }
    else throw new FormulaError(`${whose(text, owner)} has a character it cannot read: "${c}" (character ${i + 1}).`);
    if (out.length > MAX_TOKENS) throw new FormulaError(`${whose(text, owner)} is too long: at most ${MAX_TOKENS} numbers, names and signs.`);
  }
  return out;
}

/** The syntax tree of a formula. Throws the sentence for text that is empty, too long, or not a formula. */
export function parseFormula(text: string, owner?: string): Node {
  if (!text.trim()) throw new FormulaError(`${owner ? `The formula of ${owner}` : "The formula"} is empty.`);
  if (text.length > FORMULA_MAX_LENGTH) throw new FormulaError(`${whose(text.slice(0, 30) + "...", owner)} is too long: at most ${FORMULA_MAX_LENGTH} characters.`);
  const toks = tokens(text, owner);
  let at = 0, depth = 0;
  const fail = (why: string): never => { throw new FormulaError(`${whose(text, owner)} ${why}`); };
  const peek = () => toks[at];
  const isOp = (v: string) => peek()?.k === "op" && peek()!.v === v;
  const after = () => (at > 0 ? ` after "${toks[at - 1]!.v}"` : "");
  const expr = (): Node => {
    if (++depth > MAX_DEPTH) fail(`is nested too deeply: at most ${MAX_DEPTH} brackets deep.`);
    let left = term();
    while (isOp("+") || isOp("-")) { const op = toks[at++]!.v as "+" | "-"; left = { t: "bin", op, a: left, b: term() }; }
    depth--;
    return left;
  };
  const term = (): Node => {
    let left = unary();
    while (isOp("*") || isOp("/")) { const op = toks[at++]!.v as "*" | "/"; left = { t: "bin", op, a: left, b: unary() }; }
    return left;
  };
  const unary = (): Node => {
    if (isOp("-")) { at++; return { t: "neg", a: unary() }; }
    if (isOp("+")) { at++; return unary(); }
    return primary();
  };
  const primary = (): Node => {
    const tok = toks[at];
    if (!tok) return fail(`ends too soon: it needs a number, a parameter or a bracket${after()}.`);
    if (tok.k === "num") { at++; return { t: "num", v: tok.v }; }
    if (tok.k === "id") {
      at++;
      if (isOp("(")) {
        const fn = tok.v.toLowerCase(), arity = FUNCTIONS[fn];
        if (!arity) return fail(`uses ${tok.v}, which is not a function here (${FORMULA_FUNCTIONS.join(", ")}).`);
        at++;
        const args: Node[] = [];
        if (!isOp(")")) { args.push(expr()); while (isOp(",")) { at++; args.push(expr()); } }
        if (!isOp(")")) fail(peek() ? `has "${peek()!.v}" where a comma or a closing bracket belongs.` : "is missing a closing bracket.");
        at++;
        if (args.length < arity[0] || args.length > arity[1]) fail(`gives ${fn} ${args.length} ${args.length === 1 ? "number" : "numbers"}; it takes ${arity[0] === arity[1] ? arity[0] : `${arity[0]} to ${arity[1]}`}.`);
        return { t: "call", fn, args };
      }
      return { t: "name", name: tok.v };
    }
    if (tok.v === "(") {
      at++;
      const inner = expr();
      if (!isOp(")")) fail(peek() ? `has "${peek()!.v}" where a closing bracket belongs.` : "is missing a closing bracket.");
      at++;
      return inner;
    }
    return fail(`has "${tok.v}" where a number, a parameter or a bracket belongs.`);
  };
  const tree = expr();
  if (at < toks.length) fail(toks[at]!.v === ")" ? "has a closing bracket with no opening one." : `has "${toks[at]!.v}" where an operator or the end belongs.`);
  return tree;
}

const names = (n: Node, into: string[]) => {
  if (n.t === "name") { if (!into.some((x) => x.toLowerCase() === n.name.toLowerCase())) into.push(n.name); }
  else if (n.t === "neg") names(n.a, into);
  else if (n.t === "bin") { names(n.a, into); names(n.b, into); }
  else if (n.t === "call") n.args.forEach((a) => names(a, into));
  return into;
};
/** The parameter names a formula uses, as typed, each once. Throws for text that is not a formula. */
export const formulaNames = (text: string, owner?: string): string[] => names(parseFormula(text, owner), []);

/** Evaluate a formula. `valueOf` gives a parameter's value by name (any case), or undefined when there is no such parameter. */
export function evaluateFormula(text: string, valueOf: (name: string) => number | undefined, owner?: string): number {
  const tree = parseFormula(text, owner);
  const fail = (why: string): never => { throw new FormulaError(`${whose(text, owner)} ${why}`); };
  const run = (n: Node): number => {
    if (n.t === "num") return n.v;
    if (n.t === "name") { const v = valueOf(n.name); if (v === undefined) return fail(`uses ${n.name}, which is not a parameter.`); return v; }
    if (n.t === "neg") return -run(n.a);
    if (n.t === "bin") {
      const a = run(n.a), b = run(n.b);
      if (n.op === "+") return a + b;
      if (n.op === "-") return a - b;
      if (n.op === "*") return a * b;
      if (Math.abs(b) < 1e-12) return fail("divides by zero.");
      return a / b;
    }
    const args = n.args.map(run);
    if (n.fn === "min") return Math.min(...args);
    if (n.fn === "max") return Math.max(...args);
    if (n.fn === "abs") return Math.abs(args[0]!);
    const step = args[1] ?? 1;
    if (!(step > 0)) return fail(`gives ${n.fn} a step of ${step}: a step is above zero.`);
    // A tiny allowance, so that 4200 rounded up to a multiple of 600 stays 4200 whatever the floating point noise.
    if (n.fn === "ceil") return Math.ceil(args[0]! / step - 1e-9) * step;
    if (n.fn === "floor") return Math.floor(args[0]! / step + 1e-9) * step;
    return Math.round(args[0]! / step) * step;
  };
  const value = run(tree);
  if (!Number.isFinite(value)) return fail("does not give a number.");
  return value;
}

export type FormulaParameter = { name: string; value: number; formula?: string };
const mm = (n: number) => `${Math.round(n * 100) / 100} mm`;

/**
 * The value of every parameter that has a formula, worked out in dependency order (a parameter a formula uses is worked out before it). Returns them by lower-case name. Throws the sentence for a formula that is not a formula,
 * that uses a name that is not a parameter, that is part of a circle, or that gives a value outside `limits`.
 */
export function workOutFormulas(parameters: readonly FormulaParameter[], limits: { min: number; max: number }): Map<string, number> {
  const byName = new Map(parameters.map((p) => [p.name.toLowerCase(), p]));
  const worked = new Map<string, number>();
  const visiting: string[] = [];
  const valueOf = (key: string): number | undefined => {
    const p = byName.get(key);
    if (!p) return undefined;
    if (p.formula === undefined) return p.value;
    if (worked.has(key)) return worked.get(key);
    if (visiting.includes(key)) {
      const loop = [...visiting.slice(visiting.indexOf(key)), key].map((k) => byName.get(k)!).slice(0, -1);
      if (loop.length === 1) throw new FormulaError(`${loop[0]!.name} uses itself: ${loop[0]!.name} = ${loop[0]!.formula}.`);
      throw new FormulaError(`${loop.map((x) => x.name).join(", ").replace(/, ([^,]*)$/, " and $1")} work each other out in a circle (${loop.map((x) => `${x.name} = ${x.formula}`).join("; ")}).`);
    }
    visiting.push(key);
    const v = evaluateFormula(p.formula, (name) => valueOf(name.toLowerCase()), p.name);
    visiting.pop();
    if (v < limits.min || v > limits.max) throw new FormulaError(`The formula of ${p.name}, "${p.formula}", gives ${mm(v)}: a parameter is from ${limits.min} to ${limits.max.toLocaleString("en-AU")} mm.`);
    worked.set(key, v);
    return v;
  };
  for (const p of parameters) if (p.formula !== undefined) valueOf(p.name.toLowerCase());
  return worked;
}
