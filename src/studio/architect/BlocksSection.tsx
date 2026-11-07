import { useEffect, useMemo, useState } from "react";
import type { ArchitectProject, Point } from "./model";
import { kindOf } from "./selection.ts";
import { selectionCentre } from "./transforms.ts";
import { attributeValue, blockableKinds, deleteBlockDefinition, explodeBlock, insertBlock, setBlockAttribute } from "./blocks.ts";
import { BulkActionPreview, usePending } from "./BulkActionPreview";
import { previewMakeBlock, previewRedefineBlock } from "./bulkActionPreviews.ts";
import "./blocksSection.css";

const typed = (text: string) => (text.trim() === "" ? Number.NaN : Number(text));
const shown = (n: number) => String(Math.round(n * 1e6) / 1e6);

/** "NO=1, REV" is two attributes: NO with the default 1, and REV with none. */
export function parseAttributes(text: string): { tag: string; defaultValue: string }[] {
  return text.split(",").map((part) => part.trim()).filter(Boolean).map((part) => {
    const at = part.indexOf("=");
    return at < 0 ? { tag: part, defaultValue: "" } : { tag: part.slice(0, at).trim(), defaultValue: part.slice(at + 1).trim() };
  });
}
const attributesText = (attributes: { tag: string; defaultValue: string }[]) => attributes.map((a) => (a.defaultValue ? `${a.tag}=${a.defaultValue}` : a.tag)).join(", ");

/** One attribute value of the selected instance: taken when the field is left or Enter is pressed. */
function ValueRow({ tag, value, onTake }: { tag: string; value: string; onTake: (v: string) => void }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const take = () => { if (text !== value) onTake(text); };
  return (
    <label className="arch-field">
      {tag}
      <input value={text} aria-label={`Attribute ${tag}`} maxLength={120} onChange={(event) => setText(event.target.value)} onBlur={take} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); take(); } }} />
    </label>
  );
}

/**
 * C-10 in the right-hand inspector, in two parts mounted at two places of it. The "object" part comes with the selected object's own controls: for a selected block instance, its attribute values and Explode. The "library" part comes
 * after them, where a drawn shape's own fields are not pushed down by it: make a block of the selected drawn shapes (a name, a base point, attributes), insert it, redefine it from other shapes (every instance follows, keeping its own attribute values),
 * delete it when nothing uses it; and, for a selected block instance, edit its attribute values or explode it. Every change is one undo step; a refusal is shown here in words.
 */
export function BlocksSection({ project, selection, levelId, onChange, onSelection, disabled = false, part }: { part: "object" | "library"; project: ArchitectProject; selection: readonly string[]; levelId: string; onChange: (next: ArchitectProject) => boolean; onSelection?: (ids: string[]) => void; disabled?: boolean }) {
  const shapes = useMemo(() => selection.filter((id) => blockableKinds.includes(kindOf(project, id) as never)), [project, selection]);
  const definitions = project.blockDefinitions ?? [], instances = project.blockInstances ?? [];
  const instance = selection.length === 1 ? instances.find((i) => i.id === selection[0]) : undefined;
  const instanceDefinition = instance ? definitions.find((d) => d.id === instance.definitionId) : undefined;
  const centre = useMemo(() => (shapes.length ? selectionCentre(project, shapes) : null), [project, shapes]);
  const [name, setName] = useState(""), [baseX, setBaseX] = useState(""), [baseY, setBaseY] = useState(""), [attributes, setAttributes] = useState(""), [keep, setKeep] = useState(false);
  const [atX, setAtX] = useState("0"), [atY, setAtY] = useState("0"), [turn, setTurn] = useState("0"), [scale, setScale] = useState("1");
  const [message, setMessage] = useState<{ text: string; revision: number } | null>(null), [notice, setNotice] = useState<{ text: string; revision: number } | null>(null);
  const key = shapes.join("|");
  // U-10: Make block and Redefine from selection show what they would change before they change anything; Apply commits the draft they showed.
  const [pending, setPending] = usePending<{ kind: "make" } | { kind: "redefine"; definitionId: string }>(`${project.revision}|${selection.join("|")}`);
  const blockPreview = useMemo(() => {
    if (!pending) return null;
    const at: Point = [typed(baseX), typed(baseY)];
    if (pending.kind === "make") return previewMakeBlock(project, () => ({ name, ids: shapes, base: at, attributes: parseAttributes(attributes), keepOriginals: keep }));
    const existing = (project.blockDefinitions ?? []).find((d) => d.id === pending.definitionId);
    return previewRedefineBlock(project, () => ({ definitionId: pending.definitionId, ids: shapes, base: at, attributes: attributes.trim() ? parseAttributes(attributes) : existing?.attributes ?? [], keepOriginals: keep }));
  }, [pending, project, shapes, name, baseX, baseY, attributes, keep]);
  // The base point starts at the centre of the shapes selected, rounded to a millimetre; typing in the fields overrides it until the selection changes.
  useEffect(() => { setBaseX(centre ? shown(Math.round(centre[0])) : ""); setBaseY(centre ? shown(Math.round(centre[1])) : ""); setMessage(null); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => setMessage(null), [selection.join("|")]); // eslint-disable-line react-hooks/exhaustive-deps
  // The sentence an explode leaves is shown in the object part after the instance is gone, one step later.
  const noticeShown = notice !== null && project.revision === notice.revision + 1;
  if (part === "object" ? !instance && !noticeShown : !shapes.length && !definitions.length) return null;

  const base = (): Point => [typed(baseX), typed(baseY)];
  function run(make: () => ArchitectProject, then?: () => void, told?: () => string) {
    let next: ArchitectProject;
    try { next = make(); } catch (failure) { setMessage({ text: failure instanceof Error ? failure.message : String(failure), revision: project.revision }); return; }
    if (onChange(next)) { setMessage(null); setNotice(told ? { text: told(), revision: project.revision } : null); then?.(); } else setMessage({ text: "The change was not made. The reason is shown with the drawing.", revision: project.revision });
  }
  const make = () => setPending({ kind: "make" });
  const applyBlock = () => {
    if (!blockPreview?.draft) return;
    const draft = blockPreview.draft, select = blockPreview.selectAfter;
    run(() => draft, () => { if (select && onSelection) onSelection(select); });
  };
  const insertAt = (definitionId: string) => {
    let made: ReturnType<typeof insertBlock> | undefined;
    run(() => { made = insertBlock(project, { definitionId, levelId, at: [typed(atX), typed(atY)], rotation: typed(turn), scale: typed(scale) }); return made.project; }, () => { if (made && onSelection) onSelection([made.instanceId]); });
  };

  return (
    <section className="arch-blocks" aria-label={part === "object" ? "Selected block" : "Blocks"} data-testid={part === "object" ? "block-object" : "blocks-section"}>
      {message && message.revision === project.revision && <p role="alert" className="arch-blocks-message">{message.text}</p>}
      {notice && noticeShown && <p role="status" className="arch-blocks-notice">{notice.text}</p>}
      {part === "object" && instance && instanceDefinition && (
        <div className="arch-blocks-instance" data-testid="block-instance">
          <p>{instanceDefinition.name} · {instanceDefinition.members.length} {instanceDefinition.members.length === 1 ? "shape" : "shapes"} · turned {shown(instance.rotation)} degrees · scale {shown(instance.scale)}</p>
          {instanceDefinition.attributes.length === 0 && <p>This block has no attributes.</p>}
          {instanceDefinition.attributes.map((a) => (
            <ValueRow key={`${instance.id}-${a.tag}`} tag={a.tag} value={attributeValue(instanceDefinition, instance, a.tag)} onTake={(v) => run(() => setBlockAttribute(project, instance.id, a.tag, v))} />
          ))}
          <button type="button" disabled={disabled} onClick={() => { let note = ""; run(() => { const made = explodeBlock(project, instance.id); note = made.note; return made.project; }, () => onSelection?.([]), () => note); }}>Explode block</button>
          <small>Exploding turns the instance into its drawn shapes and drops its attributes.</small>
        </div>
      )}
      {part === "library" && shapes.length > 0 && (
        <form className="arch-blocks-make" onSubmit={(event) => { event.preventDefault(); make(); }}>
          <h3>Make a block of {shapes.length} {shapes.length === 1 ? "shape" : "shapes"}</h3>
          <label className="arch-field">Block name<input value={name} maxLength={60} aria-label="Block name" disabled={disabled} onChange={(event) => setName(event.target.value)} /></label>
          <label className="arch-field">Base point X mm<input value={baseX} inputMode="decimal" aria-label="Base point X mm" disabled={disabled} onChange={(event) => setBaseX(event.target.value)} /></label>
          <label className="arch-field">Base point Y mm<input value={baseY} inputMode="decimal" aria-label="Base point Y mm" disabled={disabled} onChange={(event) => setBaseY(event.target.value)} /></label>
          <label className="arch-field">Attributes (TAG=default, TAG, ...)<input value={attributes} aria-label="Attributes" disabled={disabled} placeholder="NO=1, REV" onChange={(event) => setAttributes(event.target.value)} /></label>
          <label className="arch-blocks-keep"><input type="checkbox" checked={keep} disabled={disabled} onChange={(event) => setKeep(event.target.checked)} />Keep the original shapes</label>
          <button type="submit" disabled={disabled}>Make block</button>
        </form>
      )}
      {part === "library" && pending?.kind === "make" && blockPreview && <BulkActionPreview preview={blockPreview} onApply={applyBlock} onCancel={() => setPending(null)} />}
      {part === "library" && definitions.length > 0 && (
        <div className="arch-blocks-list">
          <h3>Blocks in this design</h3>
          <div className="arch-blocks-place">
            <label className="arch-field">Insert at X mm<input value={atX} inputMode="decimal" aria-label="Insert at X mm" onChange={(event) => setAtX(event.target.value)} /></label>
            <label className="arch-field">Insert at Y mm<input value={atY} inputMode="decimal" aria-label="Insert at Y mm" onChange={(event) => setAtY(event.target.value)} /></label>
            <label className="arch-field">Turn degrees<input value={turn} inputMode="decimal" aria-label="Insert turn degrees" onChange={(event) => setTurn(event.target.value)} /></label>
            <label className="arch-field">Scale<input value={scale} inputMode="decimal" aria-label="Insert scale" onChange={(event) => setScale(event.target.value)} /></label>
          </div>
          <ul>
            {definitions.map((d) => {
              const used = instances.filter((i) => i.definitionId === d.id).length;
              return (
                <li key={d.id} data-testid="block-definition">
                  <strong>{d.name}</strong>
                  <span>{d.members.length} {d.members.length === 1 ? "shape" : "shapes"} · {d.attributes.length ? attributesText(d.attributes) : "no attributes"} · {used} {used === 1 ? "instance" : "instances"}</span>
                  <button type="button" disabled={disabled} aria-label={`Insert block ${d.name}`} onClick={() => insertAt(d.id)}>Insert</button>
                  <button type="button" disabled={disabled || !shapes.length} aria-label={`Redefine ${d.name} from the selection`} onClick={() => setPending({ kind: "redefine", definitionId: d.id })}>Redefine from selection</button>
                  <button type="button" disabled={disabled} aria-label={`Delete block ${d.name}`} onClick={() => run(() => deleteBlockDefinition(project, d.id))}>Delete</button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {part === "library" && pending?.kind === "redefine" && blockPreview && <BulkActionPreview preview={blockPreview} onApply={applyBlock} onCancel={() => setPending(null)} />}
    </section>
  );
}
