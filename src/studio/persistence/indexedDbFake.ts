/**
 * A small in-memory IndexedDB for the standing storage tests (Q-12). Node has no IndexedDB, and the real stores (project materials, plan sources,
 * photos, backups, site files) all keep a person's work there, so they could not be put under the same hostile-bytes / stale-writer / full-store
 * battery as the localStorage stores. This fake implements just what those stores use: several databases and object stores, in-line and out-of-line
 * keys (single and compound), indexes, get / getAll / getAllKeys / add / put / delete / count / clear / openCursor, transactions that commit or
 * roll back as a unit, aborts, and a switch that makes every writing transaction fail the way Chromium does when the quota is used up
 * (the transaction aborts with a QuotaExceededError whose message is EMPTY).
 *
 * It is a test double, not a spec-complete implementation: a store that needs more than this fails loudly here rather than behaving differently.
 */
type Key = string | number | readonly (string | number)[];
type Row = { key: Key; value: unknown };
type StoreDef = { keyPath: string | string[] | null; autoIncrement: boolean; rows: Map<string, Row>; indexes: Map<string, { keyPath: string; unique: boolean }>; nextKey: number };
type DbDef = { name: string; version: number; stores: Map<string, StoreDef> };

const ser = (key: Key) => JSON.stringify(key);
const pick = (value: unknown, path: string): unknown => path.split(".").reduce<unknown>((o, p) => (o && typeof o === "object" ? (o as Record<string, unknown>)[p] : undefined), value);
const keyOf = (def: StoreDef, value: unknown, explicit?: Key): Key => {
  if (def.keyPath !== null) {
    if (explicit !== undefined) throw new DOMException("An out-of-line key was given for a store with a key path.", "DataError");
    const key = Array.isArray(def.keyPath) ? def.keyPath.map(p => pick(value, p)) : pick(value, def.keyPath);
    if (key === undefined || (Array.isArray(key) && key.some(k => k === undefined))) throw new DOMException("The record has no usable key.", "DataError");
    return key as Key;
  }
  if (explicit !== undefined) return explicit;
  if (!def.autoIncrement) throw new DOMException("The store needs an explicit key.", "DataError");
  return ++def.nextKey;
};
const cloneDef = (def: StoreDef): StoreDef => ({ ...def, rows: new Map([...def.rows].map(([k, r]) => [k, { key: r.key, value: r.value }])), indexes: new Map(def.indexes) });

export type FakeIndexedDb = {
  factory: IDBFactory;
  /** While true every transaction that writes aborts at commit with QuotaExceededError (empty message), as a full browser does. */
  full: boolean;
  /** Fail the next N writing transactions at commit with the given error, then behave normally. */
  failNext(count: number, error?: DOMException): void;
  /** Every record of one object store, as stored. */
  rows(db: string, store: string): Array<{ key: Key; value: unknown }>;
  put(db: string, store: string, value: unknown, key?: Key): void;
  names(): string[];
  /** Number of transactions that committed with writes. */
  commits: number;
};

export function createFakeIndexedDb(): FakeIndexedDb {
  const dbs = new Map<string, DbDef>();
  let failures: DOMException[] = [];
  const api: FakeIndexedDb = {
    full: false, commits: 0,
    failNext(count, error = new DOMException("", "QuotaExceededError")) { failures = Array.from({ length: count }, () => error); },
    rows(db, store) { const d = dbs.get(db)?.stores.get(store); return d ? [...d.rows.values()].map(r => ({ key: r.key, value: structuredClone(r.value) })) : []; },
    put(db, store, value, key) { const d = dbs.get(db)?.stores.get(store); if (!d) throw new Error(`no store ${db}/${store}`); const k = keyOf(d, value, key); d.rows.set(ser(k), { key: k, value: structuredClone(value) }); },
    names() { return [...dbs.keys()]; },
    factory: undefined as unknown as IDBFactory,
  };

  const later = (fn: () => void) => queueMicrotask(fn);

  function connection(def: DbDef, upgrade: Transaction | null) {
    let closed = false;
    const conn: Record<string, unknown> = {
      name: def.name, version: def.version, onversionchange: null,
      objectStoreNames: Object.assign([...def.stores.keys()], { contains: (n: string) => def.stores.has(n) }),
      close() { closed = true; },
      createObjectStore(name: string, options: { keyPath?: string | string[]; autoIncrement?: boolean } = {}) {
        if (!upgrade) throw new DOMException("Not in a version change.", "InvalidStateError");
        if (def.stores.has(name)) throw new DOMException("Store exists.", "ConstraintError");
        def.stores.set(name, { keyPath: options.keyPath ?? null, autoIncrement: options.autoIncrement ?? false, rows: new Map(), indexes: new Map(), nextKey: 0 });
        (conn.objectStoreNames as string[]).push(name);
        upgrade.addStore(name, def.stores.get(name)!);
        return upgrade.store(name);
      },
      transaction(names: string | string[], mode: IDBTransactionMode = "readonly") {
        if (closed) throw new DOMException("The connection is closed.", "InvalidStateError");
        const list = Array.isArray(names) ? names : [names];
        for (const n of list) if (!def.stores.has(n)) throw new DOMException(`No object store ${n}.`, "NotFoundError");
        return new Transaction(def, list, mode === "readwrite").facade;
      },
    };
    return conn as unknown as IDBDatabase;
  }

  class Transaction {
    readonly facade: IDBTransaction;
    private pending = 0;
    private settled = false;
    private aborted = false;
    private work = new Map<string, StoreDef>();
    private wrote = false;
    error: DOMException | null = null;
    private readonly def: DbDef;
    private readonly writable: boolean;
    constructor(def: DbDef, names: string[], writable: boolean) {
      this.def = def; this.writable = writable;
      for (const n of names) this.work.set(n, cloneDef(def.stores.get(n)!));
      const self = this;
      const t: Record<string, unknown> = {
        oncomplete: null, onabort: null, onerror: null,
        get error() { return self.error; },
        objectStore: (name: string) => { if (!self.work.has(name)) throw new DOMException(`Store ${name} is not in this transaction.`, "NotFoundError"); return self.store(name); },
        abort: () => self.abort(null),
      };
      this.facade = t as unknown as IDBTransaction;
      later(() => this.maybeFinish());
    }
    addStore(name: string, shared: StoreDef) { this.work.set(name, shared); }
    abort(error: DOMException | null) {
      if (this.settled || this.aborted) return;
      this.aborted = true; this.error = error;
      later(() => { this.settled = true; (this.facade as unknown as { onabort?: (() => void) | null }).onabort?.(); });
    }
    private maybeFinish() {
      if (this.settled || this.aborted || this.pending > 0) return;
      this.settled = true;
      if (this.wrote && this.writable) {
        const failure = failures.shift() ?? (api.full ? new DOMException("", "QuotaExceededError") : null);
        if (failure) { this.settled = false; this.abort(failure); return; }
        for (const [name, work] of this.work) this.def.stores.set(name, work);
        api.commits += 1;
      }
      (this.facade as unknown as { oncomplete?: (() => void) | null }).oncomplete?.();
    }
    private request<T>(operation: () => T, write: boolean, source: unknown = null): IDBRequest<T> {
      if (write && !this.writable) throw new DOMException("The transaction is read-only.", "ReadOnlyError");
      this.pending += 1;
      const r: Record<string, unknown> = { result: undefined, error: null, onsuccess: null, onerror: null, source, readyState: "pending" };
      Object.defineProperty(r, "transaction", { get: () => this.facade });
      later(() => {
        if (this.aborted) { this.pending -= 1; return; }
        try {
          r.result = operation(); r.readyState = "done"; if (write) this.wrote = true;
          (r.onsuccess as ((e: unknown) => void) | null)?.({ target: r });
        } catch (error) {
          r.error = error; r.readyState = "done";
          let prevented = false;
          (r.onerror as ((e: unknown) => void) | null)?.({ target: r, preventDefault: () => { prevented = true; } });
          (this.facade as unknown as { onerror?: ((e: unknown) => void) | null }).onerror?.({ target: r, preventDefault: () => { prevented = true; } });
          if (!prevented) this.abort(error instanceof DOMException ? error : new DOMException(String(error), "UnknownError"));
        } finally { this.pending -= 1; if (this.pending === 0) later(() => this.maybeFinish()); }
      });
      return r as unknown as IDBRequest<T>;
    }
    store(name: string): IDBObjectStore {
      const self = this;
      const def = () => this.work.get(name)!;
      const matching = (query?: unknown) => {
        const rows = [...def().rows.values()];
        if (query === undefined || query === null) return rows;
        const wanted = ser(query as Key);
        return rows.filter(r => ser(r.key) === wanted);
      };
      const indexApi = (indexName: string) => {
        const meta = () => { const m = def().indexes.get(indexName); if (!m) throw new DOMException(`No index ${indexName}.`, "NotFoundError"); return m; };
        const hits = (query: unknown) => [...def().rows.values()].filter(r => ser(pick(r.value, meta().keyPath) as Key) === ser(query as Key));
        return {
          get: (q: unknown) => self.request(() => { const h = hits(q)[0]; return h ? structuredClone(h.value) : undefined; }, false),
          getAll: (q: unknown) => self.request(() => hits(q).map(r => structuredClone(r.value)), false),
          getAllKeys: (q: unknown) => self.request(() => hits(q).map(r => r.key), false),
          count: (q: unknown) => self.request(() => hits(q).length, false),
          openCursor: (q?: unknown) => cursor(q === undefined ? [...def().rows.values()].sort((a, b) => ser(pick(a.value, meta().keyPath) as Key) < ser(pick(b.value, meta().keyPath) as Key) ? -1 : 1) : hits(q)),
        };
      };
      const cursor = (rows: Row[]) => {
        let i = 0;
        const req = self.request(() => (rows.length ? makeCursor() : null), false);
        const makeCursor = (): unknown => ({ get key() { return rows[i].key; }, get primaryKey() { return rows[i].key; }, get value() { return structuredClone(rows[i].value); },
          continue() { i += 1; const next = rows[i]; self.pendingCursor(req, next ? makeCursor() : null); } });
        return req;
      };
      const store = {
        name, get keyPath() { return def().keyPath; }, get autoIncrement() { return def().autoIncrement; },
        get: (key: Key) => self.request(() => { const r = def().rows.get(ser(key)); return r ? structuredClone(r.value) : undefined; }, false),
        getAll: (query?: unknown) => self.request(() => matching(query).map(r => structuredClone(r.value)), false),
        getAllKeys: (query?: unknown) => self.request(() => matching(query).map(r => r.key), false),
        count: (query?: unknown) => self.request(() => matching(query).length, false),
        add: (value: unknown, key?: Key) => self.request(() => { const d = def(); const k = keyOf(d, value, key); if (d.rows.has(ser(k))) throw new DOMException("A record with that key already exists.", "ConstraintError"); d.rows.set(ser(k), { key: k, value: structuredClone(value) }); return k; }, true),
        put: (value: unknown, key?: Key) => self.request(() => { const d = def(); const k = keyOf(d, value, key); d.rows.set(ser(k), { key: k, value: structuredClone(value) }); return k; }, true),
        delete: (key: Key) => self.request(() => { def().rows.delete(ser(key)); }, true),
        clear: () => self.request(() => { def().rows.clear(); }, true),
        createIndex: (indexName: string, keyPath: string, options: { unique?: boolean } = {}) => { def().indexes.set(indexName, { keyPath, unique: options.unique ?? false }); return {} as IDBIndex; },
        index: (indexName: string) => indexApi(indexName),
        openCursor: () => cursor([...def().rows.values()]),
      };
      return store as unknown as IDBObjectStore;
    }
    pendingCursor(req: IDBRequest, next: unknown) {
      this.pending += 1;
      later(() => {
        if (this.aborted) { this.pending -= 1; return; }
        (req as unknown as { result: unknown }).result = next;
        (req as unknown as { onsuccess?: ((e: unknown) => void) | null }).onsuccess?.({ target: req });
        this.pending -= 1; if (this.pending === 0) later(() => this.maybeFinish());
      });
    }
  }

  const factory = {
    open(name: string, version = 1) {
      const request: Record<string, unknown> = { result: null, error: null, onsuccess: null, onerror: null, onblocked: null, onupgradeneeded: null };
      later(() => {
        let def = dbs.get(name);
        const created = !def;
        if (!def) { def = { name, version: 0, stores: new Map() }; dbs.set(name, def); }
        if (version < def.version) { request.error = new DOMException("The requested version is lower than the existing one.", "VersionError"); (request.onerror as (() => void) | null)?.(); return; }
        if (created || version > def.version) {
          const old = def.version; def.version = version;
          const upgrade = new Transaction(def, [...def.stores.keys()], true);
          request.result = connection(def, upgrade);
          (request as { oldVersion?: number }).oldVersion = old;
          (request.onupgradeneeded as ((e: unknown) => void) | null)?.({ oldVersion: old, newVersion: version, target: request });
        } else request.result = connection(def, null);
        later(() => (request.onsuccess as ((e: unknown) => void) | null)?.({ target: request }));
      });
      return request as unknown as IDBOpenDBRequest;
    },
    deleteDatabase(name: string) { dbs.delete(name); const r: Record<string, unknown> = { result: undefined, onsuccess: null, onerror: null }; later(() => (r.onsuccess as (() => void) | null)?.()); return r as unknown as IDBOpenDBRequest; },
    databases: async () => [...dbs.values()].map(d => ({ name: d.name, version: d.version })),
  };
  api.factory = factory as unknown as IDBFactory;
  return api;
}

/** Runs a test body with a fresh fake installed as the global indexedDB, then puts the previous one back. */
export async function withFakeIndexedDb<T>(run: (fake: FakeIndexedDb) => Promise<T>): Promise<T> {
  const fake = createFakeIndexedDb();
  const previous = Object.getOwnPropertyDescriptor(globalThis, "indexedDB");
  Object.defineProperty(globalThis, "indexedDB", { configurable: true, writable: true, value: fake.factory });
  try { return await run(fake); }
  finally { if (previous) Object.defineProperty(globalThis, "indexedDB", previous); else Reflect.deleteProperty(globalThis, "indexedDB"); }
}
