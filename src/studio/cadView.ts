import { safeErrorText } from '../lib/credentialShapes.ts';
import { parseViewMap, type ViewMap } from './cadViewMap.ts';
import { sanitizeLinework, type Linework } from './linework.ts';
import { parsePresentationModel, type PresentationModel } from './sourceModel.ts';

/**
 * Client for the local CAD view bridge (POST /api/cad-view): asks the Python
 * engine to draw a DXF as a one-page vector PDF with an exact scale and an
 * entity-handle -> page-box map. The PDF is a view only; it never replaces the
 * original bytes the job is bound to.
 */
export type CadView = {
  sourceSha256: string;
  pdfSha256: string;
  pdfBytes: Uint8Array;
  map: ViewMap;
  /**
   * The engine's quantities for the original drawing (tier, formula, evidence
   * handles), or null with the reason in takeoffError. Parse with parseTakeoff.
   */
  takeoff: unknown | null;
  takeoffError: string | null;
  /** Source-linked display geometry; kept separate from quantities. */
  presentationModel: PresentationModel | null;
  presentationModelError: string | null;
  /** The drawing's own lines in sheet units, for snapping; null when the engine sent none. */
  linework: Linework | null;
};

export class CadViewError extends Error {
  readonly status: number;
  constructor(message: string, status = 0) { super(message); this.name = 'CadViewError'; this.status = status; }
}

export type CadViewOptions = {
  signal?: AbortSignal;
  fetcher?: typeof fetch;
  /** Test seam for the desktop bridge. Production uses Tauri's invoke. */
  tauriInvoker?: (command: string, args?: Record<string, unknown>) => Promise<unknown>;
  /**
   * Runtime consumers pass the project and document that own their view. The
   * engine response is source-linked, but presentation, sheet and linework
   * state must never be shared through an in-memory promise between copied
   * projects that happen to have the same document ID and SHA-256.
   */
  cacheScope?: CadViewCacheScope | null;
};

export type CadViewCacheScope = {
  projectId: string;
  documentId: string;
};

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) binary += String.fromCharCode(...bytes.subarray(i, i + step));
  return btoa(binary);
}

function fromBase64(value: string): Uint8Array {
  const binary = atob(value);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', Uint8Array.from(bytes));
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}

const cache = new Map<string, Promise<CadView>>();

function nonEmpty(value: string | null | undefined): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

/**
 * Source-only callers (such as import-time inspection) share only a source
 * cache. Runtime callers must provide a scope and get a separate promise for
 * every project/document pair, including copied source files.
 */
export function cadViewCacheKey(sha256: string, scope: CadViewCacheScope | null | undefined): string {
  const sourceSha256 = sha256.toLowerCase();
  if (!scope) return JSON.stringify(["xray.cad-view/source-v1", sourceSha256]);
  if (!nonEmpty(scope.projectId) || !nonEmpty(scope.documentId)) throw new CadViewError("The CAD view has no project source identity.");
  return JSON.stringify(["xray.cad-view/project-v1", scope.projectId, scope.documentId, sourceSha256]);
}

/** Draw (or reuse) the PDF view of a DXF identified by its source and runtime project scope. */
export function requestCadView(bytes: Uint8Array, sha256: string, options: CadViewOptions = {}): Promise<CadView> {
  const key = cadViewCacheKey(sha256, options.cacheScope);
  const hit = cache.get(key);
  if (hit) return hit;
  const pending = fetchCadView(bytes, sha256.toLowerCase(), options).catch(error => {
    cache.delete(key); // a failure is never cached; the next attempt may succeed
    throw error;
  });
  cache.set(key, pending);
  return pending;
}

export function forgetCadViews(): void { cache.clear(); }

async function fetchCadView(bytes: Uint8Array, sha256: string, options: CadViewOptions): Promise<CadView> {
  if (!/^[a-f0-9]{64}$/.test(sha256)) throw new CadViewError('The drawing has no valid hash.');
  options.signal?.throwIfAborted();
  const request = { dxfBase64: toBase64(bytes), sha256 };
  let body: Record<string, unknown>;
  const isDesktop = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
  if (options.tauriInvoker || isDesktop) {
    let invoke = options.tauriInvoker;
    try {
      if (!invoke) {
        const tauri = await import('@tauri-apps/api/core');
        invoke = tauri.invoke;
      }
      const requestId = globalThis.crypto?.randomUUID?.() ?? `cad-view-${Date.now()}-${Math.random().toString(16).slice(2)}`;
      const cancel = () => { void invoke?.('xray_cancel_cad_view', { requestId }).catch(() => {}); };
      options.signal?.addEventListener('abort', cancel, { once: true });
      let payload: unknown;
      try {
        options.signal?.throwIfAborted();
        payload = await invoke('xray_read_cad_view', {
          requestId,
          sourceSha256: sha256,
          sourceBytesBase64: request.dxfBase64,
        });
        options.signal?.throwIfAborted();
      } catch (error) {
        if (options.signal?.aborted) throw error;
        const message = typeof error === 'string' ? error : error instanceof Error ? error.message : '';
        throw new CadViewError(message.slice(0, 300) || 'The desktop CAD view could not be created.');
      } finally {
        options.signal?.removeEventListener('abort', cancel);
      }
      body = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>;
    } catch (error) {
      if (options.signal?.aborted) throw error;
      if (error instanceof CadViewError) throw error;
      throw new CadViewError('The desktop CAD view engine could not be reached.');
    }
  } else {
    const doFetch = options.fetcher ?? fetch;
    let response: Response;
    try {
      response = await doFetch('/api/cad-view', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(request),
        signal: options.signal,
      });
    } catch (error) {
      if (options.signal?.aborted) throw error;
      throw new CadViewError('The CAD view engine could not be reached.');
    }
    let payload: unknown;
    try { payload = await response.json(); } catch { payload = null; }
    body = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>;
    if (!response.ok) {
      throw new CadViewError(safeErrorText(body.error, 'The CAD view could not be drawn.'), response.status);
    }
  }
  if (body.schema !== 'xray.cad-view/v1' || body.sourceSha256 !== sha256 || typeof body.pdfBase64 !== 'string' || typeof body.pdfSha256 !== 'string') {
    throw new CadViewError('The CAD view does not match the drawing that was sent.');
  }
  const map = parseViewMap(body.map);
  if (!map) throw new CadViewError('The CAD view has no usable sheet.');
  let pdfBytes: Uint8Array;
  try { pdfBytes = fromBase64(body.pdfBase64); } catch { throw new CadViewError('The CAD view could not be decoded.'); }
  if (await sha256Hex(pdfBytes) !== body.pdfSha256) throw new CadViewError('The CAD view was corrupted in transit.');
  const takeoff = body.takeoff && typeof body.takeoff === 'object' ? body.takeoff : null;
  const takeoffError = typeof body.takeoffError === 'string' ? safeErrorText(body.takeoffError, '') : null;
  const candidateModel = body.presentationModel == null ? null : parsePresentationModel(body.presentationModel);
  const presentationModel = candidateModel?.source.sha256 === sha256 ? candidateModel : null;
  const presentationModelError = typeof body.presentationModelError === 'string'
    ? body.presentationModelError
    : body.presentationModel != null && presentationModel === null
      ? 'The source-linked presentation model did not match the current drawing.'
      : null;
  return {
    sourceSha256: sha256,
    pdfSha256: body.pdfSha256,
    pdfBytes,
    map,
    takeoff,
    takeoffError,
    presentationModel,
    presentationModelError,
    linework: parseLinework(body.linework),
  };
}

function numberList(value: unknown): number[] {
  return Array.isArray(value) ? value.filter((item): item is number => typeof item === 'number') : [];
}

/** Snap geometry is a convenience: anything malformed is dropped, never an error. */
function parseLinework(raw: unknown): Linework | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  const clean = sanitizeLinework({ lines: numberList(value.lines), points: numberList(value.points), truncated: value.truncated === true });
  return clean.lines.length || clean.points.length ? clean : null;
}
