/**
 * Universal Drag-and-Drop Enhancer for EVERY upload area (<input type="file">) in X-Ray.
 *
 * Ensures that every single file upload control in the app (Price Books, CAD Exchange DXF/IFC/LandXML,
 * External References, BCF Issues, Site Import, Photo Evidence, Backups, Portable Archives, Materials,
 * Trade CSV/JSON Worksheets, NCC PDFs, etc.) supports drag-and-drop seamlessly with visual feedback,
 * while never hijacking panels that manage their own native dropzone (`data-dropzone-native="true"`).
 */

const HOVER_CLASS = "xray-universal-drop-active";

function acceptMatchesFile(acceptAttr: string | null, file: File): boolean {
  if (!acceptAttr || !acceptAttr.trim()) return true;
  const tokens = acceptAttr
    .split(",")
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
  if (tokens.length === 0) return true;
  const name = file.name.toLowerCase();
  const mime = (file.type || "").toLowerCase();
  for (const token of tokens) {
    if (token === "*/*" || token === "*") return true;
    if (token.startsWith(".")) {
      if (name.endsWith(token)) return true;
    } else if (token.endsWith("/*")) {
      const prefix = token.slice(0, -1);
      if (mime.startsWith(prefix)) return true;
    } else if (mime && mime === token) {
      return true;
    }
  }
  return false;
}

function findDropZoneForNode(start: EventTarget | null): { zone: HTMLElement; inputs: HTMLInputElement[] } | null {
  if (!(start instanceof Element)) return null;
  // Let dedicated dropzones (Drawings, UniversalModelImportPanel, LiveAssistant) handle their own drag/drop.
  if (start.closest('[data-dropzone-native="true"]')) return null;

  let cur: HTMLElement | null = start instanceof HTMLElement ? start : start.parentElement;
  for (let depth = 0; cur && depth < 8; depth++, cur = cur.parentElement) {
    if (cur.tagName === "BODY" || cur.tagName === "HTML" || cur.classList.contains("studio-main")) break;
    if (cur.dataset.dropzoneNative === "true") return null;
    const allInputs = Array.from(cur.querySelectorAll<HTMLInputElement>('input[type="file"]')).filter(
      (inp) => !inp.disabled && !inp.closest('[data-dropzone-native="true"]'),
    );
    if (allInputs.length > 0) {
      // Stop at the tightest logical upload container (label, form, section, fieldset, details, card, or div with border/panel)
      const isGoodContainer =
        cur.tagName === "LABEL" ||
        cur.tagName === "SECTION" ||
        cur.tagName === "FIELDSET" ||
        cur.tagName === "FORM" ||
        cur.tagName === "DETAILS" ||
        cur.tagName === "ASIDE" ||
        cur.className.includes("panel") ||
        cur.className.includes("card") ||
        cur.className.includes("drop") ||
        cur.className.includes("import") ||
        cur.className.includes("upload") ||
        cur.className.includes("border") ||
        allInputs.length === 1;
      if (isGoodContainer) {
        return { zone: cur, inputs: allInputs };
      }
    }
  }
  return null;
}

function selectBestInput(inputs: HTMLInputElement[], files: FileList): HTMLInputElement {
  if (inputs.length === 1) return inputs[0]!;
  const first = files[0];
  if (first) {
    // Prefer an input with a specific matching `accept` attribute over a wildcard input.
    const specificMatch = inputs.find((inp) => inp.accept.trim().length > 0 && acceptMatchesFile(inp.accept, first));
    if (specificMatch) return specificMatch;
    const anyMatch = inputs.find((inp) => acceptMatchesFile(inp.accept, first));
    if (anyMatch) return anyMatch;
  }
  return inputs[0]!;
}

function hasFilePayload(dt: DataTransfer | null): boolean {
  if (!dt) return false;
  if (dt.types && Array.from(dt.types).includes("Files")) return true;
  return Boolean(dt.files && dt.files.length > 0);
}

/**
 * Installs a single document-level drag-and-drop enhancer for every `<input type="file">` upload area.
 * Returns a cleanup disposer.
 */
export function installUniversalFileDrop(): () => void {
  if (typeof document === "undefined" || typeof window === "undefined") return () => {};

  let activeZone: HTMLElement | null = null;
  let clearTimer = 0;

  const setHoveredZone = (next: HTMLElement | null) => {
    if (activeZone === next) return;
    if (activeZone) activeZone.classList.remove(HOVER_CLASS);
    activeZone = next;
    if (activeZone) activeZone.classList.add(HOVER_CLASS);
  };

  const onDragOver = (event: DragEvent) => {
    if (!hasFilePayload(event.dataTransfer)) return;
    // Always prevent browser from navigating away if a file is dropped slightly off-target
    const nativeZone = event.target instanceof Element && event.target.closest('[data-dropzone-native="true"]');
    if (nativeZone) {
      setHoveredZone(null);
      return;
    }
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
    const found = findDropZoneForNode(event.target);
    setHoveredZone(found ? found.zone : null);
    window.clearTimeout(clearTimer);
    clearTimer = window.setTimeout(() => setHoveredZone(null), 400);
  };

  const onDragLeave = (event: DragEvent) => {
    if (!activeZone) return;
    const related = event.relatedTarget as Node | null;
    if (!related || !activeZone.contains(related)) {
      setHoveredZone(null);
    }
  };

  const onDrop = (event: DragEvent) => {
    if (!hasFilePayload(event.dataTransfer)) return;
    const nativeZone = event.target instanceof Element && event.target.closest('[data-dropzone-native="true"]');
    if (nativeZone) {
      setHoveredZone(null);
      return;
    }
    event.preventDefault();
    const found = findDropZoneForNode(event.target) ?? (activeZone ? findDropZoneForNode(activeZone) : null);
    setHoveredZone(null);
    if (!found || !event.dataTransfer?.files?.length) return;

    const targetInput = selectBestInput(found.inputs, event.dataTransfer.files);
    try {
      const dt = new DataTransfer();
      const files = Array.from(event.dataTransfer.files);
      const limit = targetInput.multiple ? files.length : 1;
      for (let i = 0; i < limit; i++) {
        dt.items.add(files[i]!);
      }
      targetInput.files = dt.files;
      targetInput.dispatchEvent(new Event("change", { bubbles: true }));
    } catch {
      // Fallback: focus input if browser disallows programmatic DataTransfer assignment
      targetInput.focus();
    }
  };

  const onDragEnd = () => setHoveredZone(null);

  document.addEventListener("dragover", onDragOver, false);
  document.addEventListener("dragleave", onDragLeave, false);
  document.addEventListener("drop", onDrop, false);
  window.addEventListener("dragend", onDragEnd, false);

  return () => {
    window.clearTimeout(clearTimer);
    setHoveredZone(null);
    document.removeEventListener("dragover", onDragOver, false);
    document.removeEventListener("dragleave", onDragLeave, false);
    document.removeEventListener("drop", onDrop, false);
    window.removeEventListener("dragend", onDragEnd, false);
  };
}
