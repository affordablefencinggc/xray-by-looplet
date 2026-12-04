import { fork } from "node:child_process";
import { fileURLToPath } from "node:url";

export async function start(file, args, broker, databaseUrl) {
  const path = fileURLToPath(new URL(file, import.meta.url));
  const env = Object.fromEntries(["SystemRoot", "WINDIR", "PATH", "TMPDIR", "TEMP", "TMP"].filter(name => process.env[name]).map(name => [name, process.env[name]]));
  if (databaseUrl) {
    const target = new URL(databaseUrl);
    if (target.hostname !== "127.0.0.1" || target.pathname !== "/p09_fixture") throw Error("Expected the disposable loopback database");
    env.DATABASE_URL = databaseUrl;
  }
  const child = fork(path, args, { execArgv: [], stdio: ["ignore", "ignore", "inherit", "ipc"], env });
  const ready = Promise.withResolvers(), exit = Promise.withResolvers(), pending = new Map();
  let sequence = 0;
  child.on("exit", (code, signal) => {
    const detail = Error("Fixture process exited: " + (signal ?? code));
    ready.reject(detail);
    for (const next of pending.values()) next.done.reject(detail);
    pending.clear();
    exit.resolve({ code, signal });
  });
  child.on("error", error => ready.reject(error));
  child.on("message", async message => {
    if (message.kind === "ready") { ready.resolve(); return; }
    if (message.kind === "sql") {
      let data;
      try { data = { rows: await broker.call("query", { text: message.text, params: message.params }).done }; }
      catch (error) { data = { error: error.message }; }
      if (child.connected) child.send({ kind: "sql-result", id: message.id, data });
      return;
    }
    const next = pending.get(message.id);
    if (!next) return;
    if (message.kind === "dispatch") { next.dispatched.resolve(); return; }
    pending.delete(message.id);
    if (message.kind === "error") next.done.reject(Error(message.error)); else next.done.resolve(message.value);
  });
  try { await bounded(ready.promise, 20000); }
  catch (error) { child.kill(); await exit.promise; throw error; }
  return {
    pid: child.pid,
    call(kind, data = {}) {
      const id = ++sequence, done = Promise.withResolvers(), dispatched = Promise.withResolvers();
      // A held request can lose its worker during cleanup. Its original promise
      // still rejects for the caller, even when nobody awaited it before exit.
      done.promise.catch(() => {});
      pending.set(id, { done, dispatched });
      child.send({ kind, id, data });
      return { done: done.promise,
        async waitForDispatch() { await bounded(Promise.race([dispatched.promise,
          done.promise.then(reply => { throw Error("Request completed before a provider dispatch: " + JSON.stringify(reply)); })])); },
        release() { child.send({ kind: "release", id }); } };
    },
    async stop(crash = false) {
      if (child.exitCode === null && child.signalCode === null && child.connected) {
        if (crash) child.kill(); else child.send({ kind: "stop" });
      }
      return bounded(exit.promise, 15000);
    },
  };
}

export async function bounded(promise, ms = 8000) {
  let timer;
  try { return await Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(Error("Fixture timed out")), ms); })]); }
  finally { clearTimeout(timer); }
}
