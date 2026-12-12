import { deflateSync, inflateSync } from "fflate";
import { parseFencingJob } from "../domain.ts";
import { projectLocalKeys, type KeyStorage } from "../projectData.ts";
import { PROJECT_REGISTRY_KEY, shelfKey, type StorageLike } from "../projectRegistry.ts";
import { sha256Hex } from "../sha256Hex.ts";

// A binned shelf is the only authority for packed keys. Its compact index is
// written first and expanded last. Each key is always either the exact original
// or a self-contained lossless copy, including after interruption.
const FORMAT = "xray.bin/1";
const PREFIX = FORMAT + ":";
export const isCompressedShelf = (text: string) => text.startsWith('{"format":"' + FORMAT + '",');
// Stable v1 DEFLATE dictionary, independent of future changes to default jobs.
// This lets even a small empty project's index fit in its original slot.
const SHELF_V1 = new TextEncoder().encode('{"schemaVersion":2,"id":"job-","revision":1,"name":"New project","trade":"general","status":"draft","createdAt":"","updatedAt":"","disciplineId":"auto","site":{"address":"","estimator":"","inspectionDate":"","notes":""},"documents":[],"activeDocumentId":null,"calibrations":[{"sheet":0,"pageRotationDeg":0,"metresPerUnit":1,"source":"unverified","confidence":0,"locked":false,"knownDistanceM":null,"points":null,"transform":{"a":1,"b":0,"c":0,"d":1,"e":0,"f":0},"inputDistance":null,"candidates":[],"selectedCandidateId":null,"conflict":null}],"runs":[],"gates":[],"photos":[],"bom":[],"quoteDraft":null,"revisionHistory":[]}');
const MAX_BYTES = 32 * 1024 * 1024;
const damaged = () => Error("The compressed project did not pass its checks. Its records have been kept in the bin.");
const changed = () => Error("Saved records changed. Refresh the project library before trying again.");
type Slot = { key: string; stored: string; original: string };

function encode(text: string): string | null {
  const bytes = new TextEncoder().encode(text);
  if (bytes.length > MAX_BYTES) return null;
  const data = deflateSync(bytes, { level: 3, dictionary: SHELF_V1 });
  let binary = "";
  for (let i = 0; i < data.length; i += 16384) binary += String.fromCharCode(...data.subarray(i, i + 16384));
  return PREFIX + bytes.length + ":" + btoa(binary);
}

function decode(value: string, budget: { remaining: number }): string {
  if (!value.startsWith(PREFIX)) {
    budget.remaining -= new TextEncoder().encode(value).length;
    if (budget.remaining < 0) throw damaged();
    return value;
  }
  const end = value.indexOf(":", PREFIX.length);
  const length = Number(value.slice(PREFIX.length, end));
  if (end < 0 || !Number.isSafeInteger(length) || length < 1 || length > budget.remaining || value.length > MAX_BYTES) throw damaged();
  budget.remaining -= length;
  const compressed = Uint8Array.from(atob(value.slice(end + 1)), c => c.charCodeAt(0));
  const bytes = inflateSync(compressed, { out: new Uint8Array(length + 1), dictionary: SHELF_V1 });
  if (bytes.length !== length) throw damaged();
  return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
}

function checksum(slots: Slot[]) {
  return sha256Hex(JSON.stringify(slots.map(s => [s.key, s.original])));
}

// The legacy asset owner scans read these fields directly from shelf JSON.
// Keep them visible even while the project is hidden from the open list.
function ownership(text: string) {
  const job = parseFencingJob(text);
  const photos = [...(job.photos ?? []), ...Object.values(job.documentWorkspaces ?? {}).flatMap(w => w.photos ?? [])];
  return { id: job.id, documents: job.documents, photos };
}

// Only project-owned records at or above the threshold (or already packed)
// belong to the checksum. Reconstruct the same sorted set at every read. A
// missing, swapped or truncated record must fail before the first restore write.
function moduleSlots(storage: StorageLike, id: string, budget: { remaining: number }): Slot[] {
  if (!("key" in storage) || !("length" in storage)) throw damaged();
  const slots: Slot[] = [];
  for (const key of projectLocalKeys(storage as KeyStorage, id)) {
    // Only known, unambiguous keys. A sibling id can contain a colon, so a
    // prefix match alone must never select its shelf, modules or sealed quotes.
    const encoded = encodeURIComponent(id);
    const recovery = key.startsWith(`xray:scale-recovery:${id}:`) &&
      /^\d+:\d+$/.test(key.slice(`xray:scale-recovery:${id}:`.length));
    const module = ["xray:architect:v1:", "xray:architect:history:v1:", "xray:bom-state:v1:",
      "xray:component-inventory:v1:", "xray:fencing-recipe-state:v1:", "xray.industry-drafts.v1:"]
      .some(prefix => key === prefix + encoded);
    if (!recovery && !module) continue;
    const stored = storage.getItem(key);
    if (stored === null) throw changed();
    if (stored.length < 512 && !stored.startsWith(PREFIX)) continue;
    slots.push({ key, stored, original: decode(stored, budget) });
  }
  return slots;
}

export function readBinSlots(storage: StorageLike, id: string, raw: string): Slot[] {
  try {
    const envelope = JSON.parse(raw);
    const key = shelfKey(id);
    if (envelope?.format !== FORMAT) {
      // A copied or replaced plaintext shelf must not expose leftover packed
      // module bytes to an editor expecting JSON.
      if ("length" in storage && "key" in storage && projectLocalKeys(storage as KeyStorage, id)
        .some(k => storage.getItem(k)?.startsWith(PREFIX))) throw damaged();
      return [{ key, stored: raw, original: raw }];
    }
    if (envelope.id !== id || typeof envelope.data !== "string" || !envelope.data.startsWith(PREFIX)) throw damaged();
    const budget = { remaining: MAX_BYTES };
    const shelf = decode(envelope.data, budget);
    const slots = [{ key, stored: raw, original: shelf }, ...moduleSlots(storage, id, budget)];
    const meta = ownership(shelf);
    if (checksum(slots) !== envelope.sha256 || meta.id !== id ||
        JSON.stringify(meta.documents) !== JSON.stringify(envelope.documents) ||
        JSON.stringify(meta.photos) !== JSON.stringify(envelope.photos)) throw damaged();
    return slots;
  } catch { throw damaged(); }
}

function replace(storage: StorageLike, expectedRegistry: string | null, key: string, before: string, after: string) {
  if (storage.getItem(PROJECT_REGISTRY_KEY) !== expectedRegistry || storage.getItem(key) !== before) throw changed();
  storage.setItem(key, after);
  if (storage.getItem(key) !== after) throw changed();
}

export function packBinSlots(storage: KeyStorage, id: string, raw: string, expected: string | null): number {
  const key = shelfKey(id);
  const original = readBinSlots(storage, id, raw);
  const shelf = original[0].original;
  const meta = ownership(shelf);
  if (meta.id !== id) throw damaged();
  // On a retry an existing index remains the authority. Never absorb new keys
  // from a different session or make a nested compressed record.
  const retry = shelf !== raw;
  const slots = retry ? original : [original[0], ...moduleSlots(storage, id, { remaining: MAX_BYTES })];
  const replacements = new Map<string, string>();
  for (const s of slots.slice(1)) {
    if (s.stored.startsWith(PREFIX)) {
      if (!retry) throw damaged();
      continue;
    }
    const packed = encode(s.original);
    if (!packed || packed.length >= s.stored.length || decode(packed, { remaining: MAX_BYTES }) !== s.original) continue;
    replacements.set(s.key, packed);
  }
  if (!retry) {
    const data = encode(shelf);
    if (!data) return 0;
    const envelope = JSON.stringify({ format: FORMAT, ...meta, data, sha256: checksum(slots) });
    if (envelope.length >= raw.length) return 0;
    // Validate the complete round trip, including the aggregate size limit,
    // before replacing the very first value. No temporary quota is required.
    if (readBinSlots(storage, id, envelope)[0].original !== raw) throw damaged();
    replacements.set(key, envelope);
  }
  let freed = 0;
  for (const s of slots) {
    const packed = replacements.get(s.key);
    if (packed === undefined) continue;
    replace(storage, expected, s.key, s.stored, packed);
    freed += s.stored.length - packed.length;
  }
  const saved = storage.getItem(key);
  if (!saved || readBinSlots(storage, id, saved)[0].original !== shelf) throw damaged();
  return freed;
}

export function expandBinSlots(storage: StorageLike, slots: Slot[], expected: string | null) {
  const expanded: Slot[] = [];
  try {
    for (const s of [...slots].reverse()) {
      if (s.stored === s.original) continue;
      replace(storage, expected, s.key, s.stored, s.original);
      expanded.push(s);
    }
  } catch (failure) {
    // A restore that runs out of room should not eat the remaining space.
    // Keep the index intact so even an interrupted rollback is retryable.
    for (const s of expanded.reverse()) {
      try { replace(storage, expected, s.key, s.original, s.stored); } catch { break; }
    }
    throw failure;
  }
}
