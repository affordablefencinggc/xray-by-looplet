// A stub of the React DevTools hook, installed before the page loads (context.addInitScript(hideHookInit)). React tells it about every commit; each commit is walked for
// HIDDEN Offscreen fibers (tag 22 with mode "hidden"): that is the fiber React puts under Activity and under a Suspense boundary that shows its fallback over existing content.
// window.__hideEvents gets one entry whenever the set of hidden subtrees changes. Reading only: it changes nothing in the page.
export function hideHookInit() {
  const events = [];
  const nameOf = (f) => { const t = f?.type; return typeof t === "function" ? (t.displayName || t.name || "anon") : typeof t === "string" ? t : "tag" + f?.tag; };
  const chainOf = (f) => { const out = []; for (let n = f?.return; n && out.length < 60; n = n.return) if (typeof n.type === "function") out.push(nameOf(n)); return out.slice(0, 6).join(" < "); };
  const walk = (f, hiddenAbove, found) => {
    for (let n = f; n; n = n.sibling) {
      const hidden = n.tag === 22 && n.pendingProps?.mode === "hidden";
      if (hidden && !hiddenAbove) found.push({ parentTag: n.return?.tag, below: nameOf(n.child), chain: chainOf(n) });
      if (n.child) walk(n.child, hiddenAbove || hidden, found);
    }
  };
  let last = "", commits = 0;
  window.__hideEvents = events;
  window.__hideCommits = () => commits;
  window.__strictAt = null; // the first fiber down the tree that runs in StrictEffectsMode (mode flag 16): where <StrictMode> starts
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    supportsFiber: true, isDisabled: false, renderers: new Map(),
    inject(renderer) { this.renderers.set(1, renderer); return 1; },
    onCommitFiberRoot(id, root) {
      commits++;
      if (window.__strictAt === null) { let depth = 0; for (let n = root.current.child; n; n = n.child, depth++) if (n.mode & 16) { window.__strictAt = { depth, tag: n.tag, name: nameOf(n) }; break; } }
      const found = []; walk(root.current.child, false, found);
      const key = JSON.stringify(found);
      if (key !== last) { last = key; events.push({ commit: commits, hidden: found }); }
    },
    onCommitFiberUnmount() {}, onPostCommitFiberRoot() {}, checkDCE() {}, on() {}, off() {}, emit() {}, sub() { return () => {}; },
  };
}
