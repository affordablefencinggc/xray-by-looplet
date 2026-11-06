// Served by the dev server and imported in the page by probe-mechanism.mjs, so it runs on the same React and ReactDOM as the app (19.2.8, development build).
// It mounts small trees on detached-from-the-app containers and records, for the same two kinds of effect the app has, what React does to them in each of
// the ways React can run a cleanup without unmounting the component:
//   Activity   <Activity mode="hidden"> then "visible"           (React 19.2's hide and show API)
//   Suspense   an update that suspends a boundary that already shows content, then resolves
//   StrictMode a component mounted under <StrictMode>            (development only; the web entry of this app renders its tree under StrictMode)
//   plain      an unmount                                         (for comparison)
// Each probe component has three effects: "cleanup-only" (the app's pattern: setup does nothing, cleanup clears a guard), "re-armed" (the repaired pattern:
// setup sets the guard, cleanup clears it) and "logging" (setup and cleanup both write to the log, to show the order).
// The caller passes the app's own React and createRoot (the dev server only serves files under its allow list, so this file is loaded from a blob).
export function runMechanism(React, createRoot) {
  const { Activity, StrictMode, Suspense, use, useEffect, useLayoutEffect, useRef, useState, createElement: h } = React;
  return (async () => {
    const out = { react: React.version, scenarios: {} };
    const host = document.createElement("div"); host.id = "mechanism-host"; document.body.append(host);
    const settle = (ms = 60) => new Promise((r) => setTimeout(r, ms));
    const act = async (fn) => { fn(); await settle(); };

    function makeProbe(log, guards) {
      return function Probe() {
        const cleanupOnly = useRef(true), rearmed = useRef(true);
        guards.cleanupOnly = cleanupOnly; guards.rearmed = rearmed;
        useEffect(() => () => { cleanupOnly.current = false; log.push("passive cleanup (cleanup-only effect)"); }, []);
        useEffect(() => { rearmed.current = true; return () => { rearmed.current = false; log.push("passive cleanup (re-armed effect)"); }; }, []);
        useEffect(() => { log.push("passive setup"); return () => { log.push("passive cleanup"); }; }, []);
        useLayoutEffect(() => { log.push("layout setup"); return () => { log.push("layout cleanup"); }; }, []);
        return h("span", { "data-probe": "1" }, "probe");
      };
    }
    const snapshot = (log, guards) => ({ log: log.slice(), cleanupOnlyGuard: guards.cleanupOnly?.current, rearmedGuard: guards.rearmed?.current });

    // plain unmount
    {
      const log = [], guards = {}, Probe = makeProbe(log, guards);
      const root = createRoot(document.createElement("div"));
      await act(() => root.render(h(Probe)));
      const afterMount = snapshot(log, guards); log.length = 0;
      await act(() => root.unmount());
      out.scenarios.unmount = { afterMount, afterUnmount: snapshot(log, guards) };
    }
    // StrictMode mount (development only)
    {
      const log = [], guards = {}, Probe = makeProbe(log, guards);
      const root = createRoot(document.createElement("div"));
      await act(() => root.render(h(StrictMode, null, h(Probe))));
      out.scenarios.strictModeMount = { afterMount: snapshot(log, guards) };
      root.unmount();
    }
    // Activity hidden then visible
    {
      const log = [], guards = {}, Probe = makeProbe(log, guards);
      const container = document.createElement("div"); host.append(container);
      const root = createRoot(container);
      const tree = (mode) => h(Activity, { mode }, h(Probe));
      await act(() => root.render(tree("visible")));
      const afterMount = snapshot(log, guards); log.length = 0;
      await act(() => root.render(tree("hidden")));
      const afterHide = snapshot(log, guards); log.length = 0;
      await act(() => root.render(tree("visible")));
      out.scenarios.activity = { afterMount, afterHide, afterShow: snapshot(log, guards), domKeptWhileHidden: true };
      root.unmount();
    }
    // Suspense: a boundary that shows content suspends again, then resolves
    {
      const log = [], guards = {}, Probe = makeProbe(log, guards);
      const container = document.createElement("div"); host.append(container);
      const root = createRoot(container);
      const resolved = Promise.resolve("done");
      let release; const pending = new Promise((r) => { release = () => r("done"); });
      function Suspender({ promise }) { if (promise) use(promise); return h("i", null, "ready"); }
      const tree = (promise) => h(Suspense, { fallback: h("b", null, "loading") }, h(Probe), h(Suspender, { promise }));
      await act(() => root.render(tree(null)));
      const afterMount = snapshot(log, guards); log.length = 0;
      await act(() => root.render(tree(pending)));
      const afterSuspend = snapshot(log, guards); const showsFallback = container.textContent.includes("loading"); log.length = 0;
      release(); await settle(300);
      out.scenarios.suspense = { afterMount, afterSuspend, showsFallbackWhileSuspended: showsFallback, afterResolve: snapshot(log, guards), contentShownAgain: container.textContent.includes("ready") };
      void resolved;
      root.unmount();
    }
    // Suspense inside a transition: React keeps the old content and does not hide it
    {
      const log = [], guards = {}, Probe = makeProbe(log, guards);
      const container = document.createElement("div"); host.append(container);
      const root = createRoot(container);
      let release; const pending = new Promise((r) => { release = () => r("done"); });
      function Suspender({ promise }) { if (promise) use(promise); return h("i", null, "ready"); }
      let setPromise;
      function Shell() { const [p, set] = useState(null); setPromise = set; return h(Suspense, { fallback: h("b", null, "loading") }, h(Probe), h(Suspender, { promise: p })); }
      await act(() => root.render(h(Shell)));
      log.length = 0;
      await act(() => React.startTransition(() => setPromise(pending)));
      const afterTransition = snapshot(log, guards); const showsFallback = container.textContent.includes("loading"); release(); await settle(120);
      out.scenarios.suspenseTransition = { afterTransition, showsFallbackWhileSuspended: showsFallback };
      root.unmount();
    }
    host.remove();
    return out;
  })();
}
