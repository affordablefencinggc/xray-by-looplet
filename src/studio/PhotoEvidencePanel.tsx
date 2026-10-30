import { safeErrorText } from "../lib/credentialShapes";
import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from "react";
import { ArrowDown, ArrowUp, FileImage, ImagePlus, Trash2 } from "lucide-react";
import type { GateRecord, PhotoEvidence } from "./domain";
import type { EditableFenceRun } from "./tracing";
import { EvidenceGallery } from "./EvidenceGallery";
import { ProjectActivityBusyError, useProjectActivity, withProjectActivity } from "./projectActivity";
import { WorkspaceDialog } from "./WorkspaceDialog";

type EvidenceLink = Pick<EditableFenceRun | GateRecord, "id" | "label">;
type PhotoPatch = Partial<Pick<PhotoEvidence, "caption" | "runIds" | "gateIds">>;

export type PhotoEvidencePanelProps = {
  photos: readonly PhotoEvidence[];
  photoPreviewUrls: Readonly<Record<string, string>>;
  runs: readonly EvidenceLink[];
  gates: readonly EvidenceLink[];
  error: string | null;
  onAddPhotos: (files: File[]) => Promise<void>;
  onUpdatePhoto: (photoId: string, expectedRevision: number, patch: PhotoPatch) => void;
  onReorderPhoto: (photoId: string, toIndex: number, expectedRevision: number) => void;
  onRemovePhoto: (photoId: string, expectedRevision: number) => Promise<void>;
  disabled?: boolean;
};

export function PhotoEvidencePanel({
  photos,
  photoPreviewUrls,
  runs,
  gates,
  error,
  onAddPhotos,
  onUpdatePhoto,
  onReorderPhoto,
  onRemovePhoto,
  disabled = false,
}: PhotoEvidencePanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  // A phone or tablet can take the photo with its camera through a picker of its own; a mouse-driven desktop is not offered it.
  const cameraRef = useRef<HTMLInputElement>(null);
  const [coarsePointer, setCoarsePointer] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const query = window.matchMedia("(pointer: coarse)");
    const update = () => setCoarsePointer(query.matches);
    update();
    query.addEventListener?.("change", update);
    return () => query.removeEventListener?.("change", update);
  }, []);
  const [pending, setPending] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [selectedPhoto, setSelectedPhoto] = useState<string | null>(null);
  const projectSwitching = useProjectActivity((state) => state.switching);
  const interactionDisabled = disabled || pending || projectSwitching;
  const ordered = [...photos].sort(
    (left, right) => left.order - right.order || left.id.localeCompare(right.id),
  );
  const activePhoto = ordered.find((photo) => photo.id === selectedPhoto);
  const visibleError = projectSwitching ? null : error ?? actionError;

  useEffect(() => {
    if (!projectSwitching) return;
    setSelectedPhoto(null);
    setActionError(null);
  }, [projectSwitching]);

  const interactionIsCurrent = () =>
    !disabled && !pending && !useProjectActivity.getState().switching;

  function openFilePicker() {
    if (!interactionIsCurrent()) return;
    inputRef.current?.click();
  }

  function selectPhoto(photoId: string) {
    if (!interactionIsCurrent()) return;
    setSelectedPhoto(photoId);
  }

  function updatePhoto(photoId: string, expectedRevision: number, patch: PhotoPatch) {
    if (!interactionIsCurrent()) return;
    onUpdatePhoto(photoId, expectedRevision, patch);
  }

  function reorderPhoto(photoId: string, toIndex: number, expectedRevision: number) {
    if (!interactionIsCurrent()) return;
    onReorderPhoto(photoId, toIndex, expectedRevision);
  }

  function guardDownload(event: ReactMouseEvent<HTMLAnchorElement>) {
    if (!useProjectActivity.getState().switching) return;
    event.preventDefault();
    setSelectedPhoto(null);
    setActionError("Wait for the project change to finish before downloading a photo.");
  }

  async function selectFiles(files: FileList | null) {
    if (!files?.length || !interactionIsCurrent()) return;
    setPending(true);
    setActionError(null);
    try {
      await withProjectActivity(() => onAddPhotos(Array.from(files)));
    } catch (failure) {
      setActionError(
        failure instanceof ProjectActivityBusyError
          ? "Wait for the project change to finish before adding photos."
          : failure instanceof Error
            ? failure.message
            : "Photos could not be added.",
      );
    } finally {
      setPending(false);
      if (inputRef.current) inputRef.current.value = "";
      if (cameraRef.current) cameraRef.current.value = "";
    }
  }

  async function removePhoto(photoId: string, expectedRevision: number) {
    if (!interactionIsCurrent()) return;
    setPending(true);
    setActionError(null);
    try {
      await withProjectActivity(() => onRemovePhoto(photoId, expectedRevision));
    } catch (failure) {
      setActionError(
        failure instanceof ProjectActivityBusyError
          ? "Wait for the project change to finish before removing a photo."
          : failure instanceof Error
            ? failure.message
            : "The photo could not be removed.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <section
      className="photo-evidence-panel"
      aria-labelledby="photo-evidence-heading"
      aria-busy={pending || projectSwitching || undefined}
    >
      <header className="photo-evidence-heading-row">
        <div>
          <span className="eyebrow">Site evidence</span>
          <h2 id="photo-evidence-heading">Inspection photos</h2>
        </div>
        <span className="muted-count">{ordered.length}</span>
      </header>
      <input
        ref={inputRef}
        className="sr-only"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        disabled={interactionDisabled}
        aria-label="Choose site evidence photos"
        onChange={(event) => void selectFiles(event.currentTarget.files)}
      />
      <input
        ref={cameraRef}
        className="sr-only"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        disabled={interactionDisabled}
        aria-label="Take a site evidence photo with the camera"
        onChange={(event) => void selectFiles(event.currentTarget.files)}
      />
      {visibleError ? (
        <div className="photo-evidence-error" role="alert">
          <strong>Photo evidence needs attention</strong>
          <span>{safeErrorText(visibleError, "")}</span>
        </div>
      ) : null}

      {ordered.length === 0 ? (
        <button
          className="photo-evidence-drop"
          type="button"
          disabled={interactionDisabled}
          onClick={openFilePicker}
        >
          <ImagePlus className="size-6" aria-hidden="true" />
          <strong>{pending ? "Adding photos" : "Add site photos"}</strong>
          <span>JPEG, PNG or WebP evidence of ground, access, corners and existing conditions</span>
        </button>
      ) : (
        <>
          <div className="photo-card-list">
            {ordered.map((photo, index) => (
              <article className="photo-evidence-card" key={photo.id}>
                <button
                  type="button"
                  className="photo-thumbnail"
                  aria-label={`View photo ${photo.name}`}
                  disabled={interactionDisabled}
                  onClick={() => selectPhoto(photo.id)}
                >
                  {photoPreviewUrls[photo.id] ? (
                    <img src={photoPreviewUrls[photo.id]} alt={photo.caption || photo.name} />
                  ) : (
                    <span role="status">
                      <FileImage className="size-5" aria-hidden="true" />
                      Original unavailable
                    </span>
                  )}
                </button>
                <div className="photo-card-body">
                  <div className="photo-card-title">
                    <strong>{photo.name}</strong>
                    <span>Rev {photo.revision}</span>
                  </div>
                  <span className="photo-card-meta">
                    {formatFileSize(photo.sizeBytes)} · {photo.source} ·{" "}
                    {photo.sha256 ? `SHA ${photo.sha256.slice(0, 10)}…` : "Hash pending"}
                  </span>
                  {photo.capturedAt ? <span className="photo-card-meta" data-photo-captured={photo.id} style={{ display: "block" }}>Taken {photo.capturedAt}</span> : null}
                  {photo.sha256 ? (
                    <code className="photo-card-hash" title={photo.sha256} style={{ display: "block", overflowWrap: "anywhere" }}>
                      SHA-256 {photo.sha256}
                    </code>
                  ) : (
                    <span className="photo-card-integrity" role="status">
                      Integrity hash unavailable
                    </span>
                  )}
                  {!photoPreviewUrls[photo.id] ? (
                    <span className="photo-card-integrity" role="alert">
                      The original image bytes could not be retrieved. Re-import the photo before
                      relying on this evidence.
                    </span>
                  ) : null}
                  <label className="field">
                    <span>Caption</span>
                    <textarea
                      rows={2}
                      disabled={interactionDisabled}
                      value={photo.caption}
                      onChange={(event) =>
                        updatePhoto(photo.id, photo.revision, {
                          caption: event.currentTarget.value,
                        })
                      }
                      placeholder="What does this photo prove?"
                    />
                  </label>
                  <EvidenceLinks
                    label="Link to runs"
                    items={runs}
                    selectedIds={photo.runIds}
                    disabled={interactionDisabled}
                    onChange={(runIds) => updatePhoto(photo.id, photo.revision, { runIds })}
                  />
                  <EvidenceLinks
                    label="Link to gates"
                    items={gates}
                    selectedIds={photo.gateIds}
                    disabled={interactionDisabled}
                    onChange={(gateIds) => updatePhoto(photo.id, photo.revision, { gateIds })}
                  />
                  <div className="photo-card-actions">
                    <button
                      type="button"
                      aria-label={`Move ${photo.name} earlier`}
                      disabled={interactionDisabled || index === 0}
                      onClick={() => reorderPhoto(photo.id, index - 1, photo.revision)}
                    >
                      <ArrowUp className="size-4" aria-hidden="true" />
                      Earlier
                    </button>
                    <button
                      type="button"
                      aria-label={`Move ${photo.name} later`}
                      disabled={interactionDisabled || index === ordered.length - 1}
                      onClick={() => reorderPhoto(photo.id, index + 1, photo.revision)}
                    >
                      <ArrowDown className="size-4" aria-hidden="true" />
                      Later
                    </button>
                    <button
                      type="button"
                      className="remove"
                      aria-label={`Remove ${photo.name}`}
                      disabled={interactionDisabled}
                      onClick={() => void removePhoto(photo.id, photo.revision)}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                      Remove
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
          <button
            className="photo-add-more"
            type="button"
            disabled={interactionDisabled}
            onClick={openFilePicker}
          >
            <ImagePlus className="size-4" aria-hidden="true" />{" "}
            {pending ? "Adding photos" : "Add photos"}
          </button>
        </>
      )}
      {coarsePointer ? (
        <button className="photo-add-more" type="button" disabled={interactionDisabled} onClick={() => cameraRef.current?.click()}>
          <ImagePlus className="size-4" aria-hidden="true" /> Take photo
        </button>
      ) : null}
      {activePhoto && !projectSwitching && (
        <WorkspaceDialog title="Inspection photo viewer" onClose={() => setSelectedPhoto(null)}>
          <EvidenceGallery
            activeId={activePhoto.id}
            onSelect={selectPhoto}
            items={ordered.map((photo) => ({
              id: photo.id,
              title: photo.caption || photo.name,
              preview: photoPreviewUrls[photo.id] ? (
                <img src={photoPreviewUrls[photo.id]} alt={photo.caption || photo.name} />
              ) : (
                <span>Original unavailable</span>
              ),
            }))}
            tools={
              <div className="photo-viewer-tools">
                <h3>Photo tools</h3>
                {photoPreviewUrls[activePhoto.id] && !interactionDisabled ? (
                  <a
                    className="pill"
                    href={photoPreviewUrls[activePhoto.id]}
                    download={activePhoto.name}
                    onClick={guardDownload}
                  >
                    Download original
                  </a>
                ) : (
                  <span className="pill" aria-disabled="true">
                    {projectSwitching ? "Download paused while project changes" : "Original unavailable"}
                  </span>
                )}
                <button
                  className="pill"
                  disabled={interactionDisabled}
                  onClick={openFilePicker}
                >
                  Add photos
                </button>
                <label>
                  Caption
                  <textarea
                    aria-label="Photo caption"
                    rows={3}
                    disabled={interactionDisabled}
                    value={activePhoto.caption}
                    onChange={(e) =>
                      updatePhoto(activePhoto.id, activePhoto.revision, {
                        caption: e.target.value,
                      })
                    }
                  />
                </label>
                <EvidenceLinks
                  label="Link to runs"
                  items={runs}
                  selectedIds={activePhoto.runIds}
                  disabled={interactionDisabled}
                  onChange={(runIds) =>
                    updatePhoto(activePhoto.id, activePhoto.revision, { runIds })
                  }
                />
                <EvidenceLinks
                  label="Link to gates"
                  items={gates}
                  selectedIds={activePhoto.gateIds}
                  disabled={interactionDisabled}
                  onChange={(gateIds) =>
                    updatePhoto(activePhoto.id, activePhoto.revision, { gateIds })
                  }
                />
                <details>
                  <summary>More actions</summary>
                  <div className="settings-actions">
                    <button
                      className="pill"
                      disabled={interactionDisabled || ordered[0].id === activePhoto.id}
                      onClick={() =>
                        reorderPhoto(
                          activePhoto.id,
                          ordered.findIndex((p) => p.id === activePhoto.id) - 1,
                          activePhoto.revision,
                        )
                      }
                    >
                      Move earlier
                    </button>
                    <button
                      className="pill"
                      disabled={interactionDisabled || ordered.at(-1)?.id === activePhoto.id}
                      onClick={() =>
                        reorderPhoto(
                          activePhoto.id,
                          ordered.findIndex((p) => p.id === activePhoto.id) + 1,
                          activePhoto.revision,
                        )
                      }
                    >
                      Move later
                    </button>
                    <button
                      className="pill"
                      disabled={interactionDisabled}
                      onClick={() => void removePhoto(activePhoto.id, activePhoto.revision)}
                    >
                      Remove photo
                    </button>
                  </div>
                </details>
                <div className="gallery-image-details">
                  <h3>Image details</h3>
                  <strong>{activePhoto.name}</strong>
                  <p>
                    {formatFileSize(activePhoto.sizeBytes)} · Revision {activePhoto.revision}
                  </p>
                  <p>{activePhoto.source}</p>
                  <code style={{ display: "block", overflowWrap: "anywhere" }}>SHA-256 {activePhoto.sha256 ?? "Unavailable"}</code>
                </div>
              </div>
            }
          >
            {photoPreviewUrls[activePhoto.id] ? (
              <img
                className="gallery-original-photo"
                src={photoPreviewUrls[activePhoto.id]}
                alt={activePhoto.caption || activePhoto.name}
              />
            ) : (
              <p>The original image could not be retrieved. Re-import it to restore the preview.</p>
            )}
          </EvidenceGallery>
        </WorkspaceDialog>
      )}
    </section>
  );
}

function EvidenceLinks({
  label,
  items,
  selectedIds,
  disabled,
  onChange,
}: {
  label: string;
  items: readonly EvidenceLink[];
  selectedIds: readonly string[];
  disabled: boolean;
  onChange: (ids: string[]) => void;
}) {
  return (
    <fieldset className="photo-evidence-links">
      <legend>{label}</legend>
      {items.length ? (
        <div>
          {items.map((item) => {
            const checked = selectedIds.includes(item.id);
            return (
              <label key={item.id}>
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={disabled}
                  onChange={() =>
                    onChange(
                      checked
                        ? selectedIds.filter((id) => id !== item.id)
                        : [...selectedIds, item.id],
                    )
                  }
                />
                <span>{item.label}</span>
              </label>
            );
          })}
        </div>
      ) : (
        <span>No {label.endsWith("runs") ? "runs" : "gates"} available yet.</span>
      )}
    </fieldset>
  );
}

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
