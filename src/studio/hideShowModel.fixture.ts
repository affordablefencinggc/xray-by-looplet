import { readFileSync } from "node:fs";
import ts from "typescript";

/**
 * Test support for hideShowEffects.test.ts: a small model of what React does to a component's effects when it HIDES a tree and SHOWS it again (React's <Activity>), and
 * a loader that runs a REAL component source file against that model. The repository has no DOM and no test renderer, so a component that must be seen across a hide and a show
 * is compiled from its own .tsx (TypeScript transpile, as photoEvidencePanel.test.ts does), its imports are replaced by stubs, and `react` by this model.
 *
 * What the model reproduces is what React 19.2.8 was seen to do (proof/growth/2026-11-06-cleanup-only-effects/browser/mechanism.json, development, and mechanism-prod.json, production):
 *  - hide: every layout cleanup, then every passive cleanup, in declaration order; state, refs and the DOM stay; no effect runs while the tree is hidden;
 *  - show: every layout setup, then every passive setup, in declaration order, whatever their dependencies were: ONLY the setups run, the cleanups do not run again;
 *  - an effect whose setup does nothing and whose cleanup clears a guard therefore leaves the guard cleared for good.
 * Everything else (reconciliation, the DOM, events) is not modelled: a component is rendered to a plain tree of {type, props} and its handlers are called directly.
 */

type Cleanup = void | (() => void);
type EffectSlot = { kind: "effect"; layout: boolean; setup: () => Cleanup; deps: readonly unknown[] | undefined; cleanup: Cleanup; changed: boolean };
type Slot =
  | { kind: "state"; value: unknown }
  | { kind: "ref"; ref: { current: unknown } }
  | { kind: "memo"; value: unknown; deps: readonly unknown[] | undefined }
  | { kind: "id"; value: string }
  | EffectSlot;
export type FakeNode = { type: unknown; props: Record<string, any>; key?: unknown };

let currentInstance: Mounted<any> | null = null;
let idCounter = 0;
const depsChanged = (a: readonly unknown[] | undefined, b: readonly unknown[] | undefined) =>
  a === undefined || b === undefined || a.length !== b.length || a.some((value, index) => !Object.is(value, b[index]));
const need = (): Mounted<any> => { if (!currentInstance) throw Error("A hook was called outside a render of the model."); return currentInstance; };

export class Mounted<P> {
  slots: Slot[] = [];
  cursor = 0;
  hidden = false;
  removed = false;
  dirty = false;
  scheduled = false;
  output: unknown = null;
  component: (props: P) => unknown;
  props: P;
  renders = 0;
  constructor(component: (props: P) => unknown, props: P) {
    this.component = component;
    this.props = props;
    this.render();
  }

  render() {
    if (this.removed) return;
    currentInstance = this; this.cursor = 0; this.dirty = false; this.renders++;
    try { this.output = this.component(this.props); } finally { currentInstance = null; }
    this.commit();
  }

  private effects(layout: boolean) { return this.slots.filter((slot): slot is EffectSlot => slot.kind === "effect" && slot.layout === layout); }

  /** After a render: effects whose dependencies changed clean up and set up again (all cleanups first, then all setups; layout before passive). Nothing runs while hidden. */
  private commit() {
    if (this.hidden) { for (const slot of this.slots) if (slot.kind === "effect") slot.changed = false; return; }
    for (const layout of [true, false]) {
      const changed = this.effects(layout).filter((slot) => slot.changed);
      for (const slot of changed) { const cleanup = slot.cleanup; slot.cleanup = undefined; if (typeof cleanup === "function") cleanup(); }
      for (const slot of changed) { slot.changed = false; slot.cleanup = slot.setup(); }
    }
  }

  schedule() {
    this.dirty = true;
    if (this.scheduled) return;
    this.scheduled = true;
    queueMicrotask(() => { this.scheduled = false; if (this.dirty && !this.removed) this.render(); });
  }

  /** React hides the tree: every cleanup runs, nothing is unmounted. */
  hide() {
    if (this.hidden || this.removed) return;
    this.hidden = true;
    for (const layout of [true, false]) for (const slot of this.effects(layout)) { const cleanup = slot.cleanup; slot.cleanup = undefined; if (typeof cleanup === "function") cleanup(); }
  }

  /** React shows it again: only the setups run, every one of them, with the closures of the last render. */
  show() {
    if (!this.hidden || this.removed) return;
    this.hidden = false;
    for (const layout of [true, false]) for (const slot of this.effects(layout)) { slot.changed = false; slot.cleanup = slot.setup(); }
    if (this.dirty) this.schedule();
  }

  /** What a person sees when the tree is hidden and shown at once (the way a tab that keeps its panels mounted behaves). */
  hideAndShow() { this.hide(); this.show(); }

  unmount() {
    if (this.removed) return;
    for (const layout of [true, false]) for (const slot of this.effects(layout)) { const cleanup = slot.cleanup; slot.cleanup = undefined; if (typeof cleanup === "function") cleanup(); }
    this.removed = true;
  }

  /** React's StrictMode in development, on mount: setup, cleanup, setup (layout before passive each time). */
  strictRemount() { this.hide(); this.show(); }

  rerender(props: P) { this.props = props; this.render(); }
}

const fakeReact = {
  useState<T>(initial: T | (() => T)) {
    const instance = need(); const index = instance.cursor++;
    let slot = instance.slots[index] as Extract<Slot, { kind: "state" }> | undefined;
    if (!slot) { slot = { kind: "state", value: typeof initial === "function" ? (initial as () => T)() : initial }; instance.slots[index] = slot; }
    const owner = slot;
    const set = (next: T | ((previous: T) => T)) => {
      const value = typeof next === "function" ? (next as (previous: T) => T)(owner.value as T) : next;
      if (Object.is(value, owner.value)) return;
      owner.value = value;
      if (!instance.removed) instance.schedule();
    };
    return [owner.value as T, set] as const;
  },
  useRef<T>(initial: T) {
    const instance = need(); const index = instance.cursor++;
    let slot = instance.slots[index] as Extract<Slot, { kind: "ref" }> | undefined;
    if (!slot) { slot = { kind: "ref", ref: { current: initial } }; instance.slots[index] = slot; }
    return slot.ref as { current: T };
  },
  useMemo<T>(factory: () => T, deps?: readonly unknown[]) {
    const instance = need(); const index = instance.cursor++;
    let slot = instance.slots[index] as Extract<Slot, { kind: "memo" }> | undefined;
    if (!slot || depsChanged(slot.deps, deps)) { slot = { kind: "memo", value: factory(), deps }; instance.slots[index] = slot; }
    return slot.value as T;
  },
  useCallback<T>(callback: T, deps?: readonly unknown[]) { return fakeReact.useMemo(() => callback, deps); },
  useId() {
    const instance = need(); const index = instance.cursor++;
    let slot = instance.slots[index] as Extract<Slot, { kind: "id" }> | undefined;
    if (!slot) { slot = { kind: "id", value: `:r${++idCounter}:` }; instance.slots[index] = slot; }
    return slot.value;
  },
  useEffect(setup: () => Cleanup, deps?: readonly unknown[]) { declareEffect(false, setup, deps); },
  useLayoutEffect(setup: () => Cleanup, deps?: readonly unknown[]) { declareEffect(true, setup, deps); },
  createElement(type: unknown, props: Record<string, any> | null, ...children: unknown[]): FakeNode {
    return { type, props: { ...(props ?? {}), ...(children.length ? { children: children.length === 1 ? children[0] : children } : {}) } };
  },
  Fragment: Symbol.for("fragment"),
};

function declareEffect(layout: boolean, setup: () => Cleanup, deps?: readonly unknown[]) {
  const instance = need(); const index = instance.cursor++;
  const slot = instance.slots[index] as EffectSlot | undefined;
  if (!slot) { instance.slots[index] = { kind: "effect", layout, setup, deps, cleanup: undefined, changed: true }; return; }
  if (depsChanged(slot.deps, deps)) slot.changed = true;
  slot.setup = setup; slot.deps = deps;
}

const jsxRuntime = {
  jsx: (type: unknown, props: Record<string, any>, key?: unknown): FakeNode => ({ type, props: props ?? {}, key }),
  jsxs: (type: unknown, props: Record<string, any>, key?: unknown): FakeNode => ({ type, props: props ?? {}, key }),
  Fragment: fakeReact.Fragment,
};

/** An import the test did not name: a callable stand-in that returns itself, so a module that only imports it for markup, styles or icons loads. */
function anything(): any {
  const target = function () { return proxy; };
  const proxy: any = new Proxy(target, {
    get: (_t, key) => (key === "then" ? undefined : key === Symbol.toPrimitive ? () => "" : key === "__esModule" ? true : proxy),
    apply: () => proxy,
    construct: () => proxy,
  });
  return proxy;
}

/** Compile a real component file and run it with `react` replaced by the model and every import replaced by the stub the test names (any other import becomes anything()). */
export function loadComponentModule(file: string, stubs: Record<string, unknown> = {}): any {
  const source = readFileSync(file, "utf8");
  const js = ts.transpileModule(source, { fileName: file, compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
  const module = { exports: {} as any };
  const require = (id: string) => {
    if (id === "react") return fakeReact;
    if (id === "react/jsx-runtime" || id === "react/jsx-dev-runtime") return jsxRuntime;
    if (Object.prototype.hasOwnProperty.call(stubs, id)) return stubs[id];
    return anything();
  };
  new Function("require", "module", "exports", js)(require, module, module.exports);
  return module.exports;
}

export const hooks = fakeReact;
export const h = fakeReact.createElement;

/** Let every promise continuation and scheduled render finish. */
export const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

export function mount<P>(component: (props: P) => unknown, props: P): Mounted<P> { return new Mounted(component, props); }

function visit(node: unknown, visitor: (node: FakeNode) => void) {
  if (Array.isArray(node)) { for (const child of node) visit(child, visitor); return; }
  if (!node || typeof node !== "object" || !("props" in (node as object))) return;
  const element = node as FakeNode;
  visitor(element);
  visit(element.props?.children, visitor);
}
export const textOf = (node: unknown): string => {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  return textOf((node as FakeNode).props?.children);
};
export function findAll(tree: unknown, predicate: (node: FakeNode) => boolean): FakeNode[] {
  const found: FakeNode[] = []; visit(tree, (node) => { if (predicate(node)) found.push(node); }); return found;
}
export const findButton = (tree: unknown, label: string | RegExp) =>
  findAll(tree, (node) => node.type === "button" && (typeof label === "string" ? textOf(node).trim() === label : label.test(textOf(node)))).at(0);
export const findByLabel = (tree: unknown, label: string) => findAll(tree, (node) => node.props["aria-label"] === label).at(0);
export const pageText = (tree: unknown) => textOf(tree).replace(/\s+/g, " ").trim();

/** Call a handler the way React would, with an event that has only what these components read. */
export async function fire(node: FakeNode | undefined, handler: "onClick" | "onChange", event: Record<string, unknown> = {}) {
  if (!node) throw Error(`No element to ${handler}.`);
  const fn = node.props[handler] as ((event: unknown) => unknown) | undefined;
  if (typeof fn !== "function") throw Error(`The element has no ${handler}.`);
  await fn({ preventDefault() {}, stopPropagation() {}, target: {}, currentTarget: {}, ...event });
  await settle();
}
