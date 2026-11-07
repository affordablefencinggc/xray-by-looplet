// Shared helpers for the I-13 / I-14 journeys (wk-i13, 2026-11-06). The storage snapshot and diff are the Z-09 technique (proof/growth/2026-11-05-z09-rest-of-limits/browser/z09-rest.mjs
// lines 213-286), copied here so this package runs on its own: SHA-256 of every record of every IndexedDB database and of every localStorage record.
import { createHash } from "node:crypto";
import { clean } from "../../2026-10-27-lifecycle-lib/lib.mjs";
export const sha256 = (b) => createHash("sha256").update(b).digest("hex");
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** SHA-256 of every IndexedDB record of every database, of every record's bytes, and of every localStorage record. Reading only: nothing is written. */
export const snapshotStorage = (page) => page.evaluate(async () => {
  const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  const sha = async (data) => hex(await crypto.subtle.digest("SHA-256", data));
  const utf8 = (s) => new TextEncoder().encode(s);
  async function canon(v) {
    if (v === null || typeof v !== "object") return JSON.stringify(v === undefined ? null : v) ?? "null";
    if (v instanceof ArrayBuffer) return "bytes:" + v.byteLength + ":" + await sha(v);
    if (ArrayBuffer.isView(v)) return "bytes:" + v.byteLength + ":" + await sha(new Uint8Array(v.buffer, v.byteOffset, v.byteLength));
    if (v instanceof Blob) return "blob:" + v.type + ":" + v.size + ":" + await sha(await v.arrayBuffer());
    if (v instanceof Date) return "date:" + v.toISOString();
    if (Array.isArray(v)) return "[" + (await Promise.all(v.map(canon))).join(",") + "]";
    const parts = []; for (const k of Object.keys(v).sort()) parts.push(JSON.stringify(k) + ":" + await canon(v[k]));
    return "{" + parts.join(",") + "}";
  }
  const out = { idb: {}, idbBytes: {}, ls: {}, databases: [] };
  const dbs = (await indexedDB.databases()).filter((d) => d.name).sort((a, b) => a.name.localeCompare(b.name));
  for (const info of dbs) {
    const db = await new Promise((resolve) => { const r = indexedDB.open(info.name); r.onsuccess = () => resolve(r.result); r.onerror = () => resolve(null); r.onblocked = () => resolve(null); });
    if (!db) { out.databases.push({ name: info.name, unreadable: true }); continue; }
    out.databases.push({ name: info.name, version: db.version, stores: [...db.objectStoreNames] });
    for (const store of [...db.objectStoreNames]) {
      const rows = await new Promise((resolve) => {
        const tx = db.transaction(store, "readonly"), os = tx.objectStore(store), values = os.getAll(), keys = os.getAllKeys();
        tx.oncomplete = () => resolve({ keys: keys.result, values: values.result }); tx.onerror = tx.onabort = () => resolve({ keys: [], values: [], failed: true });
      });
      for (let i = 0; i < rows.keys.length; i++) {
        const keyJson = JSON.stringify(rows.keys[i]), where = info.name + "/" + store + "/" + keyJson;
        out.idb[where] = await sha(utf8(keyJson + "=" + await canon(rows.values[i])));
        const value = rows.values[i];
        if (value && value.bytes instanceof ArrayBuffer) out.idbBytes[where] = await sha(value.bytes);
        else if (value && ArrayBuffer.isView(value.bytes)) out.idbBytes[where] = await sha(new Uint8Array(value.bytes.buffer, value.bytes.byteOffset, value.bytes.byteLength));
      }
    }
    db.close();
  }
  for (const k of Object.keys(localStorage).sort()) out.ls[k] = await sha(utf8(k + "=" + localStorage.getItem(k)));
  return out;
});
/** Navigation memory the app writes when a person changes tab (which pane was last open, which toolbar row is collapsed): not project data, so it is left out of the 'late' comparison only. */
export const NAV_MEMORY = /^xray:(last-pane|top-row):v[0-9]+:/;
export function diffSnapshots(a, b, ignoreLs = [], nav = false) {
  const d = { added: [], removed: [], changed: [] };
  for (const part of ["idb", "ls"]) {
    const x = a[part], y = b[part];
    for (const k of Object.keys(y)) { if (part === "ls" && (ignoreLs.includes(k) || (nav && NAV_MEMORY.test(k)))) continue; if (!(k in x)) d.added.push(part + ":" + k); else if (x[k] !== y[k]) d.changed.push(part + ":" + k); }
    for (const k of Object.keys(x)) { if (part === "ls" && (ignoreLs.includes(k) || (nav && NAV_MEMORY.test(k)))) continue; if (!(k in y)) d.removed.push(part + ":" + k); }
  }
  d.same = !d.added.length && !d.removed.length && !d.changed.length;
  return d;
}
export const countRecords = (s) => ({ idb: Object.keys(s.idb).length, ls: Object.keys(s.ls).length, databases: s.databases.map((x) => x.name + "@" + (x.version ?? "?")) });
export const projectState = (page) => page.evaluate(async () => {
  const { useStudio } = await import("/src/studio/store.ts");
  const s = useStudio.getState(), id = s.job.id;
  return { jobId: id, revision: s.job.revision, documents: s.job.documents.filter((d) => d.source !== "sample").length, photos: s.job.photos.length,
    priceBooks: localStorage.getItem("xray:price-books:v1:" + id), jobRaw: localStorage.getItem("xray:fencing-job:v2") };
});
export const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export const squash = (t) => clean(t).replace(/\s+/g, " ").trim();
export const alertsText = (page) => page.evaluate(() => [...document.querySelectorAll('[role="alert"]')].map((a) => a.innerText).join(" | "));
export const includesAll = (text, fragments) => fragments.every((f) => text.includes(f));
export const unreadable = (s) => s.databases.filter((d) => d.unreadable).map((d) => d.name);
