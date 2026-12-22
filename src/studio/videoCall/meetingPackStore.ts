import { useSyncExternalStore } from "react";
import {
  MAX_ATTACHMENT_BYTES,
  MAX_PACK_ITEMS,
  createDefaultMeetingPack,
  meetingPackSchema,
  normalizeLoopletEndpoint,
  parseInviteeList,
  sanitizePackFileName,
  toLoopletVideoCallPayload,
  type MeetingCallRules,
  type MeetingDurationMinutes,
  type MeetingItemKind,
  type MeetingItemSource,
  type MeetingItemVisibility,
  type MeetingMode,
  type MeetingPack,
  type MeetingPackItem,
} from "./meetingPackContract.ts";

const STORAGE_PREFIX = "xray.videoCallPack.v1.";
const LOOPLT_HANDOFF_KEY = "looplet.xray.latestVideoCallHandoff.v1";
const LOOPLT_BROADCAST_CHANNEL = "looplet-xray-video-bridge";

const packCache = new Map<string, MeetingPack>();
const binaryStore = new Map<string, { bytes: Uint8Array; objectUrl: string | null; mimeType: string }>();
const listeners = new Set<() => void>();
let storeVersion = 0;

function notify(): void {
  storeVersion += 1;
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // ignore subscriber errors
    }
  }
}

function readStorage(key: string): string | null {
  try {
    return typeof localStorage !== "undefined" ? localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(key, value);
    }
  } catch {
    // ignore quota errors; in-memory pack remains intact
  }
}

export function getMeetingPack(projectId: string, projectName: string): MeetingPack {
  const existing = packCache.get(projectId);
  if (existing) return existing;

  const raw = readStorage(`${STORAGE_PREFIX}${projectId}`);
  if (raw) {
    try {
      const parsed = meetingPackSchema.safeParse(JSON.parse(raw));
      if (parsed.success) {
        // Reconcile binary availability across reloads (in-memory blobs don't survive page refresh)
        const reconciled: MeetingPack = {
          ...parsed.data,
          items: parsed.data.items.map((item) => ({
            ...item,
            hasBinaryPayload: binaryStore.has(item.id),
          })),
        };
        packCache.set(projectId, reconciled);
        return reconciled;
      }
    } catch {
      // fall through to fresh default
    }
  }

  const created = createDefaultMeetingPack(projectId, projectName);
  packCache.set(projectId, created);
  return created;
}

function commitPack(projectId: string, next: MeetingPack): MeetingPack {
  const normalized: MeetingPack = {
    ...next,
    items: next.items.map((item, idx) => ({ ...item, order: idx })),
    updatedAt: new Date().toISOString(),
  };
  packCache.set(projectId, normalized);
  // Strip previewDataUrl above 48 KB before writing to localStorage to keep storage lean
  const persistable: MeetingPack = {
    ...normalized,
    items: normalized.items.map((item) => ({
      ...item,
      previewDataUrl:
        item.previewDataUrl && item.previewDataUrl.length <= 48_000 ? item.previewDataUrl : undefined,
    })),
  };
  writeStorage(`${STORAGE_PREFIX}${projectId}`, JSON.stringify(persistable));
  notify();
  return normalized;
}

export function updateMeetingPackMeta(
  projectId: string,
  projectName: string,
  patch: Partial<{
    title: string;
    mode: MeetingMode;
    scheduledAt: string;
    durationMinutes: MeetingDurationMinutes;
    topics: string[];
    whatToBring: string;
    inviteesRaw: string;
    loopletEndpoint: string;
    rules: Partial<MeetingCallRules>;
  }>,
): MeetingPack {
  const current = getMeetingPack(projectId, projectName);
  const nextInviteesRaw = patch.inviteesRaw !== undefined ? patch.inviteesRaw : current.inviteesRaw;
  const parsedInvitees = parseInviteeList(nextInviteesRaw);
  return commitPack(projectId, {
    ...current,
    projectName: projectName.trim() || current.projectName,
    title: patch.title !== undefined ? patch.title : current.title,
    mode: patch.mode !== undefined ? patch.mode : current.mode,
    scheduledAt: patch.scheduledAt !== undefined ? patch.scheduledAt : current.scheduledAt,
    durationMinutes: patch.durationMinutes !== undefined ? patch.durationMinutes : current.durationMinutes,
    topics: patch.topics !== undefined ? patch.topics : current.topics,
    whatToBring: patch.whatToBring !== undefined ? patch.whatToBring : current.whatToBring,
    inviteesRaw: nextInviteesRaw,
    invitees: parsedInvitees.valid,
    loopletEndpoint:
      patch.loopletEndpoint !== undefined
        ? normalizeLoopletEndpoint(patch.loopletEndpoint)
        : current.loopletEndpoint,
    rules: patch.rules ? { ...current.rules, ...patch.rules } : current.rules,
  });
}

export type AddPackItemInput = {
  kind: MeetingItemKind;
  source: MeetingItemSource;
  title: string;
  fileName: string;
  mimeType: string;
  bytes?: Uint8Array | null;
  sha256?: string;
  visibility?: MeetingItemVisibility;
  talkingPoint?: string;
  durationSec?: number;
  preset?: "morning" | "midday" | "golden" | "dusk";
  externalUrl?: string;
  previewDataUrl?: string;
};

export function addMeetingPackItem(
  projectId: string,
  projectName: string,
  input: AddPackItemInput,
): { ok: true; item: MeetingPackItem; pack: MeetingPack } | { ok: false; error: string } {
  const current = getMeetingPack(projectId, projectName);
  if (current.items.length >= MAX_PACK_ITEMS) {
    return { ok: false, error: `Meeting pack limit reached (${MAX_PACK_ITEMS} items max). Remove an item first.` };
  }
  const bytes = input.bytes ?? null;
  if (bytes && bytes.byteLength > MAX_ATTACHMENT_BYTES) {
    return {
      ok: false,
      error: `${input.fileName} exceeds the 25 MB per-attachment limit.`,
    };
  }
  const id = `item-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  if (bytes && bytes.byteLength > 0) {
    binaryStore.set(id, { bytes, objectUrl: null, mimeType: input.mimeType });
  }
  const item: MeetingPackItem = {
    id,
    kind: input.kind,
    source: input.source,
    title: input.title.trim() || sanitizePackFileName(input.fileName),
    fileName: sanitizePackFileName(input.fileName),
    mimeType: input.mimeType || "application/octet-stream",
    sizeBytes: bytes ? bytes.byteLength : 0,
    sha256: input.sha256,
    visibility: input.visibility ?? "everyone",
    order: current.items.length,
    talkingPoint: (input.talkingPoint ?? "").slice(0, 400),
    createdAt: new Date().toISOString(),
    durationSec: input.durationSec,
    preset: input.preset,
    externalUrl: input.externalUrl,
    hasBinaryPayload: Boolean(bytes && bytes.byteLength > 0),
    previewDataUrl: input.previewDataUrl,
  };
  const pack = commitPack(projectId, {
    ...current,
    items: [...current.items, item],
  });
  return { ok: true, item, pack };
}

export function updateMeetingPackItem(
  projectId: string,
  projectName: string,
  itemId: string,
  patch: Partial<Pick<MeetingPackItem, "title" | "visibility" | "talkingPoint">>,
): MeetingPack {
  const current = getMeetingPack(projectId, projectName);
  return commitPack(projectId, {
    ...current,
    items: current.items.map((item) =>
      item.id === itemId
        ? {
            ...item,
            title: patch.title !== undefined ? patch.title : item.title,
            visibility: patch.visibility !== undefined ? patch.visibility : item.visibility,
            talkingPoint: patch.talkingPoint !== undefined ? patch.talkingPoint.slice(0, 400) : item.talkingPoint,
          }
        : item,
    ),
  });
}

export function moveMeetingPackItem(
  projectId: string,
  projectName: string,
  itemId: string,
  direction: "up" | "down",
): MeetingPack {
  const current = getMeetingPack(projectId, projectName);
  const idx = current.items.findIndex((i) => i.id === itemId);
  if (idx === -1) return current;
  const target = direction === "up" ? idx - 1 : idx + 1;
  if (target < 0 || target >= current.items.length) return current;
  const nextItems = [...current.items];
  const [moved] = nextItems.splice(idx, 1);
  nextItems.splice(target, 0, moved!);
  return commitPack(projectId, { ...current, items: nextItems });
}

export function removeMeetingPackItem(
  projectId: string,
  projectName: string,
  itemId: string,
): MeetingPack {
  const current = getMeetingPack(projectId, projectName);
  const stored = binaryStore.get(itemId);
  if (stored?.objectUrl && typeof URL !== "undefined") {
    try {
      URL.revokeObjectURL(stored.objectUrl);
    } catch {
      // ignore
    }
  }
  binaryStore.delete(itemId);
  return commitPack(projectId, {
    ...current,
    items: current.items.filter((item) => item.id !== itemId),
  });
}

export function clearMeetingPackItems(projectId: string, projectName: string): MeetingPack {
  const current = getMeetingPack(projectId, projectName);
  for (const item of current.items) {
    const stored = binaryStore.get(item.id);
    if (stored?.objectUrl && typeof URL !== "undefined") {
      try {
        URL.revokeObjectURL(stored.objectUrl);
      } catch {
        // ignore
      }
    }
    binaryStore.delete(item.id);
  }
  return commitPack(projectId, { ...current, items: [] });
}

export function getMeetingPackBinary(itemId: string): Uint8Array | null {
  return binaryStore.get(itemId)?.bytes ?? null;
}

export function getMeetingPackObjectUrl(itemId: string): string | null {
  const entry = binaryStore.get(itemId);
  if (!entry) return null;
  if (entry.objectUrl) return entry.objectUrl;
  if (typeof Blob === "undefined" || typeof URL === "undefined") return null;
  const blob = new Blob([entry.bytes.slice().buffer], { type: entry.mimeType });
  const url = URL.createObjectURL(blob);
  entry.objectUrl = url;
  return url;
}

/**
 * Publishes the Looplet Video Call handoff payload into localStorage + BroadcastChannel
 * so a local or same-origin Looplet Video Studio tab can hydrate the pre-attached Meeting Folder automatically.
 */
export function publishLoopletVideoHandoff(pack: MeetingPack): ReturnType<typeof toLoopletVideoCallPayload> {
  const payload = toLoopletVideoCallPayload(pack);
  writeStorage(LOOPLT_HANDOFF_KEY, JSON.stringify(payload));
  try {
    if (typeof BroadcastChannel !== "undefined") {
      const channel = new BroadcastChannel(LOOPLT_BROADCAST_CHANNEL);
      channel.postMessage(payload);
      channel.close();
    }
  } catch {
    // ignore environments without BroadcastChannel
  }
  return payload;
}

export function subscribeMeetingPacks(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useMeetingPack(projectId: string, projectName: string): MeetingPack {
  useSyncExternalStore(
    subscribeMeetingPacks,
    () => storeVersion,
    () => 0,
  );
  return getMeetingPack(projectId, projectName);
}

/** Test-only reset helper */
export function __resetMeetingPackStoreForTests(): void {
  for (const entry of binaryStore.values()) {
    if (entry.objectUrl && typeof URL !== "undefined") {
      try {
        URL.revokeObjectURL(entry.objectUrl);
      } catch {
        // ignore
      }
    }
  }
  binaryStore.clear();
  packCache.clear();
  notify();
}
