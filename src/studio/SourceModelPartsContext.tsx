import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { PresentationModel } from "./sourceModel.ts";
import { useStudio } from "./store";

export type SourceModelKind = "components" | "plan-trace" | "framing";

export type SourceModelPartOption = {
  id: string;
  label: string;
  type: string;
  page: number | null;
};

export type PublishedSourceModel = {
  projectId: string;
  documentId: string;
  sourceSha256: string;
  fingerprint: string;
  kind: SourceModelKind;
  revision: string;
  parts: SourceModelPartOption[];
};

type SourceModelPartsContextValue = {
  current: PublishedSourceModel | null;
  publish: (model: PresentationModel, kind: SourceModelKind, revision: string | number | undefined) => void;
  clear: () => void;
};

const SourceModelPartsContext = createContext<SourceModelPartsContextValue>({
  current: null,
  publish: () => {},
  clear: () => {},
});

function activeSourceBinding() {
  const state = useStudio.getState();
  const job = state.job;
  const document = job.documents.find((entry) => entry.id === job.activeDocumentId) ?? null;
  const binary = state.activePlanBinary;
  if (
    !document || document.source === "sample" || !document.sha256 ||
    state.activePlanProjectId !== job.id || binary?.documentId !== document.id ||
    binary.sha256 !== document.sha256 || state.assetReadiness.document.state !== "ready" ||
    state.projectWriteStale || state.persistenceRecoveryBlocked
  ) return null;
  return {
    projectId: job.id,
    documentId: document.id,
    sourceSha256: document.sha256,
    key: `${job.id}\u0000${document.id}\u0000${document.sha256}`,
  };
}

async function fingerprintModel(model: PresentationModel, kind: SourceModelKind, revision: string): Promise<string | null> {
  if (!globalThis.crypto?.subtle) return null;
  const parts = model.objects.map((part) => ({
    id: part.nodeId,
    type: part.type,
    box: part.box,
    sourceId: part.source.id,
    layer: part.source.layer,
    path: part.source.path,
    page: typeof part.source.attributes.page === "number" ? part.source.attributes.page : null,
    sourceLabel: typeof part.source.attributes.sourceLabel === "string" ? part.source.attributes.sourceLabel : null,
    note: typeof part.source.attributes.note === "string" ? part.source.attributes.note : null,
  })).sort((left, right) => left.id.localeCompare(right.id));
  const payload = JSON.stringify({
    schema: model.schema,
    sourceSha256: model.source.sha256,
    kind,
    revision,
    parts,
  });
  const bytes = new TextEncoder().encode(payload);
  if (bytes.byteLength > 24 * 1024 * 1024) return null;
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((value) => value.toString(16).padStart(2, "0")).join("");
}

export function SourceModelPartsProvider({ children }: { children: ReactNode }) {
  const bindingKey = useStudio((state) => {
    const job = state.job;
    const document = job.documents.find((entry) => entry.id === job.activeDocumentId) ?? null;
    const binary = state.activePlanBinary;
    if (
      !document || document.source === "sample" || !document.sha256 ||
      state.activePlanProjectId !== job.id || binary?.documentId !== document.id ||
      binary.sha256 !== document.sha256 || state.assetReadiness.document.state !== "ready" ||
      state.projectWriteStale || state.persistenceRecoveryBlocked
    ) return "";
    return `${job.id}\u0000${document.id}\u0000${document.sha256}`;
  });
  const [published, setPublished] = useState<PublishedSourceModel | null>(null);
  const generation = useRef(0);

  useEffect(() => {
    generation.current += 1;
    setPublished((current) => current && bindingKey &&
      `${current.projectId}\u0000${current.documentId}\u0000${current.sourceSha256}` === bindingKey
      ? current
      : null);
  }, [bindingKey]);

  const publish = useCallback((model: PresentationModel, kind: SourceModelKind, revision: string | number | undefined) => {
    const binding = activeSourceBinding();
    if (!binding || model.source.sha256.toLowerCase() !== binding.sourceSha256) return;
    const token = ++generation.current;
    const modelRevision = String(revision ?? "default").slice(0, 200);
    setPublished(null);
    void fingerprintModel(model, kind, modelRevision).then((fingerprint) => {
      if (!fingerprint || token !== generation.current) return;
      const current = activeSourceBinding();
      if (!current || current.key !== binding.key || model.source.sha256.toLowerCase() !== current.sourceSha256) return;
      const parts = model.objects.map((part) => ({
        id: part.nodeId,
        label: typeof part.source.attributes.sourceLabel === "string" && part.source.attributes.sourceLabel.trim()
          ? part.source.attributes.sourceLabel.trim().slice(0, 300)
          : part.type,
        type: part.type,
        page: typeof part.source.attributes.page === "number" && Number.isInteger(part.source.attributes.page) && part.source.attributes.page > 0 && part.source.attributes.page <= 1000
          ? part.source.attributes.page
          : null,
      }));
      setPublished({ ...binding, fingerprint, kind, revision: modelRevision, parts });
    }).catch(() => {});
  }, []);

  const clear = useCallback(() => {
    generation.current += 1;
    setPublished(null);
  }, []);

  const current = useMemo(() => {
    if (!published || !bindingKey) return null;
    const parts = bindingKey.split("\u0000");
    return published.projectId === parts[0] && published.documentId === parts[1] && published.sourceSha256 === parts[2]
      ? published
      : null;
  }, [published, bindingKey]);

  return <SourceModelPartsContext.Provider value={{ current, publish, clear }}>{children}</SourceModelPartsContext.Provider>;
}

export function useSourceModelParts(): SourceModelPartsContextValue {
  return useContext(SourceModelPartsContext);
}
