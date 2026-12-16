import { strToU8, unzipSync, zipSync, zlibSync } from "fflate";
import { ifcGlobalId } from "./ifc.ts";
import type { ArchitectProject } from "./model.ts";

const STORE_SCHEMA = "xray.bcf-issues/v1";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const IFC_GUID = /^[0-9A-Za-z_$]{22}$/;
const MAX_ZIP_BYTES = 20 * 1024 * 1024;
const MAX_UNZIPPED_BYTES = 32 * 1024 * 1024;
const MAX_ENTRIES = 500;
const MAX_XML_CHARS = 1_500_000;
const MAX_STORE_CHARS = 2_500_000;
const MAX_TOPICS = 200;
const MAX_COMMENTS = 500;
const MAX_COMPONENTS = 1000;

export type BcfComponentReference = {
  ifcGuid: string;
  elementId: string | null;
  label: string;
};

export type BcfViewpoint = {
  guid: string;
  fileName: string;
  snapshotFileName?: string;
  componentGuids: string[];
  xml: string;
};

export type BcfComment = {
  guid: string;
  date: string;
  author: string;
  text: string;
  viewpointGuid: string | null;
};

export type BcfAttachment = {
  path: string;
  base64: string;
};

export type BcfIssue = {
  guid: string;
  title: string;
  description: string;
  topicType: string;
  topicStatus: string;
  createdAt: string;
  createdBy: string;
  componentRefs: BcfComponentReference[];
  viewpoints: BcfViewpoint[];
  comments: BcfComment[];
  attachments: BcfAttachment[];
  sourceMarkupXml?: string;
};

export type BcfIssueStore = {
  issues: BcfIssue[];
  rootFiles: BcfAttachment[];
};

export type BcfPackage = BcfIssueStore;

type StorageLike = Pick<Storage, "getItem" | "setItem">;
type XmlContent = XmlNode | string;
type XmlNode = {
  name: string;
  attributes: Record<string, string>;
  content: XmlContent[];
};

const EMPTY_STORE = (): BcfIssueStore => ({ issues: [], rootFiles: [] });
const encoder = new TextEncoder();

function fail(message: string): never {
  throw new Error(message);
}

function requireString(value: unknown, label: string, max: number, allowEmpty = false) {
  if (typeof value !== "string" || value.length > max || (!allowEmpty && !value.trim())) {
    fail(`${label} is missing or exceeds its supported length.`);
  }
  return value;
}

function requireUuid(value: unknown, label: string) {
  if (typeof value !== "string" || !UUID.test(value)) fail(`${label} must be a hyphenated UUID.`);
  return value;
}

function requireIfcGuid(value: unknown, label: string) {
  if (typeof value !== "string" || !IFC_GUID.test(value)) fail(`${label} must be a 22-character IFC GlobalId.`);
  return value;
}

function requireDate(value: unknown, label: string) {
  const date = requireString(value, label, 80);
  if (!Number.isFinite(Date.parse(date))) fail(`${label} must be a valid date.`);
  return date;
}

function makeUuid() {
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi?.randomUUID) fail("Secure UUID generation is unavailable in this browser.");
  return cryptoApi.randomUUID();
}

function xmlEscape(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\"/g, "&quot;").replace(/'/g, "&apos;");
}

function xmlUnescape(value: string) {
  if (/&(?!(?:#(?:x[0-9a-f]+|[0-9]+)|amp|lt|gt|quot|apos);)/i.test(value)) fail("BCF XML contains an unknown entity.");
  const decoded = value.replace(/&(#(?:x[0-9a-f]+|[0-9]+)|amp|lt|gt|quot|apos);/gi, (whole, entity: string) => {
    if (entity === "amp") return "&";
    if (entity === "lt") return "<";
    if (entity === "gt") return ">";
    if (entity === "quot") return "\"";
    if (entity === "apos") return "'";
    const code = entity[1]?.toLowerCase() === "x" ? Number.parseInt(entity.slice(2), 16) : Number.parseInt(entity.slice(1), 10);
    if (!Number.isInteger(code) || code <= 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) {
      fail("BCF XML contains an invalid numeric entity.");
    }
    return String.fromCodePoint(code);
  });
  return decoded;
}

function findTagEnd(xml: string, start: number) {
  let quote = "";
  for (let i = start; i < xml.length; i++) {
    const char = xml[i];
    if (quote) {
      if (char === quote) quote = "";
    } else if (char === "\"" || char === "'") {
      quote = char;
    } else if (char === ">") {
      return i;
    }
  }
  fail("BCF XML has an unfinished tag.");
}

/** The namespace declarations accepted, and only on a file's root element: the two that .NET XML writers put on BCF files. Any other declaration is refused in words. */
const ACCEPTED_NAMESPACES: Readonly<Record<string, string>> = { xsi: "http://www.w3.org/2001/XMLSchema-instance", xsd: "http://www.w3.org/2001/XMLSchema" };
/** A value taken from the file, for a message: no markup or control characters, at most 60 characters. */
function shown(value: string) {
  const clean = value.replace(/[<>&"'\u0000-\u001f\u007f]/g, "?");
  return `"${clean.length > 60 ? `${clean.slice(0, 60)}...` : clean}"`;
}

function parseOpeningTag(body: string, isRoot: boolean): XmlNode {
  let cursor = 0;
  const skipSpace = () => { while (/\s/.test(body[cursor] ?? "")) cursor++; };
  skipSpace();
  const nameMatch = /^[A-Za-z_][A-Za-z0-9_.:-]*/.exec(body.slice(cursor));
  if (!nameMatch) fail("BCF XML has an invalid element name.");
  const name = nameMatch[0];
  if (name.includes(":")) fail(`BCF XML element "${name}" uses a namespace prefix; BCF markup has no prefixed elements, so this exchange path does not read it.`);
  cursor += name.length;
  const attributes: Record<string, string> = {};
  while (cursor < body.length) {
    skipSpace();
    if (cursor >= body.length) break;
    const attributeMatch = /^[A-Za-z_][A-Za-z0-9_.:-]*/.exec(body.slice(cursor));
    if (!attributeMatch) fail("BCF XML has an invalid attribute.");
    const attribute = attributeMatch[0];
    cursor += attribute.length;
    skipSpace();
    if (body[cursor++] !== "=") fail("BCF XML attribute is missing an equals sign.");
    skipSpace();
    const quote = body[cursor++];
    if (quote !== "\"" && quote !== "'") fail("BCF XML attribute is not quoted.");
    const end = body.indexOf(quote, cursor);
    if (end < 0) fail("BCF XML attribute is unfinished.");
    if (Object.hasOwn(attributes, attribute)) fail("BCF XML repeats an attribute.");
    const value = xmlUnescape(body.slice(cursor, end));
    if (attribute === "xmlns") fail(`BCF XML declares a default namespace (${shown(value)}); BCF markup declares none, so this exchange path does not read it.`);
    if (attribute.startsWith("xmlns:")) {
      const prefix = attribute.slice("xmlns:".length), expected = Object.hasOwn(ACCEPTED_NAMESPACES, prefix) ? ACCEPTED_NAMESPACES[prefix] : null;
      if (!isRoot) fail(`BCF XML declares the namespace prefix "${prefix}" on the nested element "${name}"; only the root element may declare xmlns:xsi and xmlns:xsd.`);
      if (!expected) fail(`BCF XML declares the namespace prefix "${prefix}" for ${shown(value)}; only xmlns:xsi and xmlns:xsd are accepted, on the root element.`);
      if (value !== expected) fail(`BCF XML binds the namespace prefix "${prefix}" to ${shown(value)}; only ${expected} is accepted for it.`);
    } else if (attribute.includes(":")) fail(`BCF XML attribute "${attribute}" uses a namespace prefix; this exchange path does not read prefixed attributes.`);
    attributes[attribute] = value;
    cursor = end + 1;
  }
  return { name, attributes, content: [] };
}

function parseXml(xml: string): XmlNode {
  if (xml.length > MAX_XML_CHARS || /<!DOCTYPE|<!ENTITY/i.test(xml)) fail("BCF XML exceeds the supported size or declares entities.");
  let cursor = 0;
  let root: XmlNode | null = null;
  const stack: XmlNode[] = [];
  while (cursor < xml.length) {
    if (xml.startsWith("<!--", cursor)) {
      const end = xml.indexOf("-->", cursor + 4);
      if (end < 0) fail("BCF XML has an unfinished comment.");
      cursor = end + 3;
      continue;
    }
    if (xml.startsWith("<?xml", cursor)) {
      const end = xml.indexOf("?>", cursor + 5);
      if (end < 0) fail("BCF XML has an unfinished declaration.");
      cursor = end + 2;
      continue;
    }
    if (xml.startsWith("<?", cursor)) fail("BCF XML processing instructions are not supported.");
    if (xml.startsWith("<![CDATA[", cursor)) {
      const end = xml.indexOf("]]>", cursor + 9);
      if (end < 0 || !stack.length) fail("BCF XML has an invalid CDATA section.");
      stack.at(-1)!.content.push(xml.slice(cursor + 9, end));
      cursor = end + 3;
      continue;
    }
    if (xml[cursor] !== "<") {
      const end = xml.indexOf("<", cursor);
      const text = xmlUnescape(xml.slice(cursor, end < 0 ? xml.length : end));
      if (stack.length) stack.at(-1)!.content.push(text);
      else if (text.trim()) fail("BCF XML has text outside its root element.");
      cursor = end < 0 ? xml.length : end;
      continue;
    }
    if (xml.startsWith("<!", cursor)) fail("BCF XML declarations other than the XML header are not supported.");
    const end = findTagEnd(xml, cursor + 1);
    const body = xml.slice(cursor + 1, end);
    if (body.startsWith("/")) {
      const closing = body.slice(1).trim();
      if (!/^[A-Za-z_][A-Za-z0-9_.-]*$/.test(closing) || stack.at(-1)?.name !== closing) fail("BCF XML element nesting is invalid.");
      stack.pop();
    } else {
      const selfClosing = /\/\s*$/.test(body);
      const node = parseOpeningTag(selfClosing ? body.replace(/\/\s*$/, "") : body, !stack.length && !root);
      if (stack.length) stack.at(-1)!.content.push(node);
      else if (root) fail("BCF XML has more than one root element.");
      else root = node;
      if (!selfClosing) stack.push(node);
    }
    cursor = end + 1;
  }
  if (stack.length || !root) fail("BCF XML is incomplete.");
  return root;
}

function xmlChildren(node: XmlNode, name: string) {
  return node.content.filter((entry): entry is XmlNode => typeof entry !== "string" && entry.name === name);
}

function xmlChild(node: XmlNode, name: string) {
  return xmlChildren(node, name)[0] ?? null;
}

function xmlText(node: XmlNode | null): string {
  if (!node) return "";
  return node.content.map((entry) => typeof entry === "string" ? entry : xmlText(entry)).join("");
}

function serializeNode(node: XmlNode): string {
  const attributes = Object.entries(node.attributes).map(([key, value]) => ` ${key}="${xmlEscape(value)}"`).join("");
  if (!node.content.length) return `<${node.name}${attributes}/>`;
  return `<${node.name}${attributes}>${node.content.map((entry) => typeof entry === "string" ? xmlEscape(entry) : serializeNode(entry)).join("")}</${node.name}>`;
}

function textNode(name: string, value: string): XmlNode {
  return { name, attributes: {}, content: [value] };
}

function validateRelativePath(path: string) {
  if (typeof path !== "string" || !path || path.length > 240 || path.startsWith("/") || path.includes("\\") || /^[A-Za-z]:/.test(path)) {
    fail("BCF archive contains an unsafe file path.");
  }
  const segments = path.split("/");
  if (segments.some((part, index) => part === "." || part === ".." || (!part && index !== segments.length - 1))) {
    fail("BCF archive contains an unsafe file path.");
  }
  if (/[\u0000-\u001f\u007f]/.test(path)) fail("BCF archive contains a control character in a path.");
  return path;
}

function inspectZip(bytes: Uint8Array) {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength < 22 || bytes.byteLength > MAX_ZIP_BYTES) fail("BCF file is not a supported ZIP archive.");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const scanFrom = Math.max(0, bytes.byteLength - 22 - 0xffff);
  let endRecord = -1;
  for (let i = bytes.byteLength - 22; i >= scanFrom; i--) {
    if (view.getUint32(i, true) === 0x06054b50) { endRecord = i; break; }
  }
  if (endRecord < 0) fail("BCF ZIP has no end record.");
  const disk = view.getUint16(endRecord + 4, true),
    centralDisk = view.getUint16(endRecord + 6, true),
    diskEntries = view.getUint16(endRecord + 8, true),
    entries = view.getUint16(endRecord + 10, true),
    centralBytes = view.getUint32(endRecord + 12, true),
    centralOffset = view.getUint32(endRecord + 16, true),
    commentBytes = view.getUint16(endRecord + 20, true);
  if (disk || centralDisk || diskEntries !== entries || entries > MAX_ENTRIES || entries === 0xffff || centralBytes === 0xffffffff || centralOffset === 0xffffffff) {
    fail("BCF ZIP uses an unsupported multi-disk or ZIP64 layout.");
  }
  if (endRecord + 22 + commentBytes !== bytes.byteLength || centralOffset + centralBytes !== endRecord) fail("BCF ZIP directory bounds are invalid.");
  const names = new Set<string>();
  let offset = centralOffset;
  let uncompressedBytes = 0;
  for (let i = 0; i < entries; i++) {
    if (offset + 46 > endRecord || view.getUint32(offset, true) !== 0x02014b50) fail("BCF ZIP directory entry is invalid.");
    const flags = view.getUint16(offset + 8, true),
      method = view.getUint16(offset + 10, true),
      compressed = view.getUint32(offset + 20, true),
      uncompressed = view.getUint32(offset + 24, true),
      nameBytes = view.getUint16(offset + 28, true),
      extraBytes = view.getUint16(offset + 30, true),
      entryCommentBytes = view.getUint16(offset + 32, true),
      localOffset = view.getUint32(offset + 42, true),
      nameStart = offset + 46,
      entryEnd = nameStart + nameBytes + extraBytes + entryCommentBytes;
    if (entryEnd > endRecord || compressed === 0xffffffff || uncompressed === 0xffffffff || localOffset === 0xffffffff || localOffset >= centralOffset) fail("BCF ZIP entry exceeds supported bounds.");
    if ((flags & 1) || (method !== 0 && method !== 8)) fail("BCF ZIP uses encryption or an unsupported compression method.");
    const rawName = bytes.subarray(nameStart, nameStart + nameBytes);
    let name: string;
    try {
      name = flags & 0x800 ? new TextDecoder("utf-8", { fatal: true }).decode(rawName) : [...rawName].map((byte) => {
        if (byte > 0x7f) fail("BCF archive paths must use ASCII or UTF-8 names.");
        return String.fromCharCode(byte);
      }).join("");
    } catch {
      fail("BCF ZIP contains an invalid UTF-8 path.");
    }
    validateRelativePath(name);
    const collisionKey = name.toLocaleLowerCase("en-US");
    if (names.has(collisionKey)) fail("BCF ZIP repeats a file path.");
    names.add(collisionKey);
    uncompressedBytes += uncompressed;
    if (uncompressed > MAX_XML_CHARS * 4 || uncompressedBytes > MAX_UNZIPPED_BYTES) fail("BCF ZIP expands beyond the supported size.");
    offset = entryEnd;
  }
  if (offset !== centralOffset + centralBytes) fail("BCF ZIP directory size does not match its entries.");
}

function decodeUtf8(bytes: Uint8Array, label: string) {
  try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
  catch { return fail(`${label} is not valid UTF-8.`); }
}

function toBase64(bytes: Uint8Array) {
  let binary = "";
  for (let start = 0; start < bytes.length; start += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(start, Math.min(start + 0x8000, bytes.length)));
  }
  return btoa(binary);
}

function fromBase64(value: string) {
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) fail("BCF attachment data is invalid.");
  const binary = atob(value),
    bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function asRecord(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) fail(`${label} is invalid.`);
  return value as Record<string, unknown>;
}

function validateAttachment(value: unknown): BcfAttachment {
  const record = asRecord(value, "BCF attachment"),
    path = validateRelativePath(requireString(record.path, "BCF attachment path", 240)),
    base64 = requireString(record.base64, "BCF attachment data", 2_800_000, true);
  if (path.endsWith("/")) fail("BCF attachments must be files, not directories.");
  fromBase64(base64);
  return { path, base64 };
}

function validateIssue(value: unknown): BcfIssue {
  const record = asRecord(value, "BCF topic");
  if (!Array.isArray(record.componentRefs) || record.componentRefs.length > MAX_COMPONENTS) fail("BCF topic has too many component references.");
  if (!Array.isArray(record.viewpoints) || record.viewpoints.length > 100) fail("BCF topic has too many viewpoints.");
  if (!Array.isArray(record.comments) || record.comments.length > MAX_COMMENTS) fail("BCF topic has too many comments.");
  if (!Array.isArray(record.attachments) || record.attachments.length > 100) fail("BCF topic has too many attachments.");
  const componentRefs = record.componentRefs.map((item) => {
    const ref = asRecord(item, "BCF component reference");
    return {
      ifcGuid: requireIfcGuid(ref.ifcGuid, "BCF component GlobalId"),
      elementId: ref.elementId === null ? null : requireString(ref.elementId, "BCF component entity id", 100),
      label: requireString(ref.label, "BCF component label", 240, true),
    };
  });
  const viewpoints = record.viewpoints.map((item) => {
    const view = asRecord(item, "BCF viewpoint"),
      fileName = validateRelativePath(requireString(view.fileName, "BCF viewpoint filename", 240));
    if (fileName.includes("/") || !/\.bcfv$/i.test(fileName)) fail("BCF viewpoint filename must be a topic-local .bcfv file.");
    const snapshotFileName =
      view.snapshotFileName === undefined
        ? undefined
        : validateRelativePath(requireString(view.snapshotFileName, "BCF snapshot filename", 240));
    if (snapshotFileName && (snapshotFileName.includes("/") || !/\.(png|jpg|jpeg)$/i.test(snapshotFileName))) {
      fail("BCF snapshot filename must be a topic-local image file.");
    }
    return {
      guid: requireUuid(view.guid, "BCF viewpoint GUID"),
      fileName,
      ...(snapshotFileName ? { snapshotFileName } : {}),
      componentGuids: (() => {
        if (!Array.isArray(view.componentGuids) || view.componentGuids.length > MAX_COMPONENTS) fail("BCF viewpoint has too many selected components.");
        return view.componentGuids.map((id) => requireIfcGuid(id, "BCF viewpoint component GlobalId"));
      })(),
      xml: requireString(view.xml, "BCF viewpoint XML", MAX_XML_CHARS),
    };
  });
  if (new Set(viewpoints.map((view) => view.guid.toLowerCase())).size !== viewpoints.length) fail("BCF topic repeats a viewpoint GUID.");
  if (new Set(viewpoints.map((view) => view.fileName.toLowerCase())).size !== viewpoints.length) fail("BCF topic repeats a viewpoint filename.");
  const comments = record.comments.map((item) => {
    const comment = asRecord(item, "BCF comment");
    return {
      guid: requireUuid(comment.guid, "BCF comment GUID"),
      date: requireDate(comment.date, "BCF comment date"),
      author: requireString(comment.author, "BCF comment author", 200),
      text: requireString(comment.text, "BCF comment text", 10_000, true),
      viewpointGuid: comment.viewpointGuid === null ? null : requireUuid(comment.viewpointGuid, "BCF comment viewpoint GUID"),
    };
  });
  const sourceMarkupXml = record.sourceMarkupXml === undefined ? undefined : requireString(record.sourceMarkupXml, "BCF markup XML", MAX_XML_CHARS);
  if (sourceMarkupXml) parseXml(sourceMarkupXml);
  const viewpointIds = new Set(viewpoints.map((view) => view.guid.toLowerCase()));
  if (comments.some((comment) => comment.viewpointGuid && !viewpointIds.has(comment.viewpointGuid.toLowerCase()))) fail("BCF comment refers to a missing viewpoint.");
  for (const view of viewpoints) {
    const root = parseXml(view.xml);
    if (root.name !== "VisualizationInfo" || root.attributes.Guid?.toLowerCase() !== view.guid.toLowerCase()) fail("BCF viewpoint XML does not match its GUID.");
  }
  return {
    guid: requireUuid(record.guid, "BCF topic GUID"),
    title: requireString(record.title, "BCF topic title", 255),
    description: requireString(record.description, "BCF topic description", 20_000, true),
    topicType: requireString(record.topicType, "BCF topic type", 120),
    topicStatus: requireString(record.topicStatus, "BCF topic status", 120),
    createdAt: requireDate(record.createdAt, "BCF topic creation date"),
    createdBy: requireString(record.createdBy, "BCF topic creation author", 200),
    componentRefs,
    viewpoints,
    comments,
    attachments: record.attachments.map(validateAttachment),
    ...(sourceMarkupXml ? { sourceMarkupXml } : {}),
  };
}

function validateStore(value: unknown, projectId: string): BcfIssueStore {
  const record = asRecord(value, "BCF project store");
  if (record.schema !== STORE_SCHEMA || record.projectId !== projectId || !Array.isArray(record.issues) || !Array.isArray(record.rootFiles)) {
    fail("Saved BCF issue data does not match this project or supported schema.");
  }
  if (record.issues.length > MAX_TOPICS || record.rootFiles.length > 100) fail("Saved BCF project store exceeds supported limits.");
  return {
    issues: record.issues.map(validateIssue),
    rootFiles: record.rootFiles.map(validateAttachment),
  };
}

export function bcfIssueStorageKey(projectId: string) {
  if (!projectId || projectId.length > 100) fail("A valid project id is required for BCF storage.");
  return `xray:architect:bcf:v1:${encodeURIComponent(projectId)}`;
}

export function loadBcfIssueStore(projectId: string, storage: StorageLike): BcfIssueStore {
  const raw = storage.getItem(bcfIssueStorageKey(projectId));
  if (raw === null) return EMPTY_STORE();
  if (raw.length > MAX_STORE_CHARS) fail("Saved BCF data exceeds the supported project-store size.");
  let parsed: unknown;
  try { parsed = JSON.parse(raw); }
  catch { return fail("Saved BCF issue data is not valid JSON; it was left untouched."); }
  return validateStore(parsed, projectId);
}

export function saveBcfIssueStore(projectId: string, store: BcfIssueStore, storage: StorageLike) {
  const validated = validateStore({ schema: STORE_SCHEMA, projectId, ...store }, projectId),
    serialized = JSON.stringify({ schema: STORE_SCHEMA, projectId, ...validated });
  if (serialized.length > MAX_STORE_CHARS) fail("BCF issues exceed the supported project-store size; nothing was saved.");
  storage.setItem(bcfIssueStorageKey(projectId), serialized);
}

/**
 * A project backup carries the BCF topic store as the exact text saved on this device. It is checked first: a store that is
 * damaged, too large or saved for another project is refused in words, so a backup never carries or restores it silently.
 */
export function validateBackedUpBcfIssues(raw: string | null | undefined, projectId: string): BcfIssueStore | null {
  if (raw == null) return null;
  if (raw.length > MAX_STORE_CHARS) fail("Backed-up BCF topics exceed the supported project-store size.");
  let parsed: unknown;
  try { parsed = JSON.parse(raw); }
  catch { return fail("Backed-up BCF topics are not valid JSON."); }
  const record = asRecord(parsed, "Backed-up BCF topics");
  if (record.projectId !== projectId) fail("Backed-up BCF topics belong to a different project.");
  return validateStore(record, projectId);
}

/** The project's saved BCF topic store for a backup: the stored text unchanged once it is valid, or null when there is none. */
export function storedBcfIssuesForBackup(projectId: string, storage: Pick<Storage, "getItem">): string | null {
  const raw = storage.getItem(bcfIssueStorageKey(projectId));
  validateBackedUpBcfIssues(raw, projectId);
  return raw;
}

export function loadBcfIssues(projectId: string, storage: StorageLike) {
  return loadBcfIssueStore(projectId, storage).issues;
}

export function saveBcfIssues(projectId: string, issues: BcfIssue[], storage: StorageLike) {
  const existing = loadBcfIssueStore(projectId, storage);
  saveBcfIssueStore(projectId, { ...existing, issues }, storage);
}

export function ifcComponentsForProject(project: ArchitectProject): BcfComponentReference[] {
  return [
    ...project.levels.map((level) => ({ ifcGuid: ifcGlobalId(level.id), elementId: level.id, label: `${level.name} (storey)` })),
    ...project.walls.map((wall) => ({ ifcGuid: ifcGlobalId(wall.id), elementId: wall.id, label: wall.name })),
    ...project.openings.map((opening) => ({ ifcGuid: ifcGlobalId(opening.id), elementId: opening.id, label: opening.tag })),
    ...(project.skylights ?? []).map((sky) => ({ ifcGuid: ifcGlobalId(sky.id), elementId: sky.id, label: `${sky.tag} (skylight)` })),
    ...project.slabs.map((slab) => ({ ifcGuid: ifcGlobalId(slab.id), elementId: slab.id, label: slab.name })),
    ...project.roofs.map((roof) => ({ ifcGuid: ifcGlobalId(roof.id), elementId: roof.id, label: roof.name })),
    ...(project.columns ?? []).map((col) => ({ ifcGuid: ifcGlobalId(col.id), elementId: col.id, label: col.name })),
    ...(project.beams ?? []).map((beam) => ({ ifcGuid: ifcGlobalId(beam.id), elementId: beam.id, label: beam.name })),
    ...(project.balustrades ?? []).map((bal) => ({ ifcGuid: ifcGlobalId(bal.id), elementId: bal.id, label: bal.name })),
    ...(project.stairs ?? []).map((stair) => ({ ifcGuid: ifcGlobalId(stair.id), elementId: stair.id, label: stair.name })),
  ];
}

function projectBounds(project: ArchitectProject) {
  const points = [
    ...project.walls.flatMap((wall) => [wall.a, wall.b]),
    ...project.slabs.flatMap((slab) => slab.points),
  ];
  if (!points.length) return { minX: 0, maxX: 1000, minY: 0, maxY: 1000 };
  return {
    minX: Math.min(...points.map(([x]) => x)),
    maxX: Math.max(...points.map(([x]) => x)),
    minY: Math.min(...points.map(([, y]) => y)),
    maxY: Math.max(...points.map(([, y]) => y)),
  };
}

function buildViewpointXml(project: ArchitectProject, guid: string, componentGuids: string[]) {
  const bounds = projectBounds(project),
    widthMeters = (bounds.maxX - bounds.minX) / 1000,
    heightMeters = (bounds.maxY - bounds.minY) / 1000,
    scale = Math.max(widthMeters, heightMeters, 1) * 1.1,
    topZ = Math.max(...project.levels.map((level) => level.elevation + level.height), 1000) / 1000,
    centerX = (bounds.minX + bounds.maxX) / 2000,
    // BCF coordinates are the IFC file's own, and the IFC export writes plan y negated (ifc.ts), so the model sits at -y: the camera centre must too.
    centerY = -(bounds.minY + bounds.maxY) / 2000,
    cameraZ = topZ + scale;
  const components = componentGuids.map((id) => `<Component IfcGuid="${xmlEscape(id)}"/>`).join("");
  return `<?xml version="1.0" encoding="UTF-8"?><VisualizationInfo Guid="${xmlEscape(guid)}"><Components><Selection>${components}</Selection><Visibility DefaultVisibility="true"/></Components><OrthogonalCamera><CameraViewPoint><X>${centerX}</X><Y>${centerY}</Y><Z>${cameraZ}</Z></CameraViewPoint><CameraDirection><X>0</X><Y>0</Y><Z>-1</Z></CameraDirection><CameraUpVector><X>0</X><Y>1</Y><Z>0</Z></CameraUpVector><ViewToWorldScale>${scale}</ViewToWorldScale></OrthogonalCamera></VisualizationInfo>`;
}

export type CreateBcfIssueInput = {
  guid?: string;
  viewpointGuid?: string;
  title: string;
  description?: string;
  topicType?: string;
  topicStatus?: string;
  createdAt?: string;
  createdBy: string;
  componentRefs?: BcfComponentReference[];
  snapshotBase64?: string;
};

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[i] = c >>> 0;
  }
  return table;
})();

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length, false);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  let crc = 0xffffffff;
  for (let i = 4; i < 8 + data.length; i++) crc = CRC_TABLE[(crc ^ out[i]!) & 0xff]! ^ (crc >>> 8);
  view.setUint32(8 + data.length, (crc ^ 0xffffffff) >>> 0, false);
  return out;
}

export function createBcfFallbackSnapshotPngBase64(
  project: ArchitectProject,
  highlightedElementIds: readonly string[] = [],
): string {
  const width = 480;
  const height = 360;
  const stride = 1 + width * 3;
  const raw = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const row = y * stride;
    raw[row] = 0;
    const gridY = y % 24 === 0;
    for (let x = 0; x < width; x++) {
      const i = row + 1 + x * 3;
      const border = x < 2 || y < 2 || x >= width - 2 || y >= height - 2;
      const grid = !border && (gridY || x % 24 === 0);
      raw[i] = border ? 105 : grid ? 236 : 248;
      raw[i + 1] = border ? 115 : grid ? 233 : 245;
      raw[i + 2] = border ? 120 : grid ? 225 : 238;
    }
  }
  const walls = project.walls.filter((w) => w.lifecycle?.status !== "demolished");
  const openings = project.openings.filter((o) => o.lifecycle?.status !== "demolished");
  const highlighted = new Set(highlightedElementIds);
  if (walls.length > 0) {
    let minX = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;
    for (const w of walls) {
      minX = Math.min(minX, w.a[0], w.b[0]);
      maxX = Math.max(maxX, w.a[0], w.b[0]);
      minY = Math.min(minY, w.a[1], w.b[1]);
      maxY = Math.max(maxY, w.a[1], w.b[1]);
    }
    const spanX = Math.max(maxX - minX, 1000);
    const spanY = Math.max(maxY - minY, 1000);
    const pad = 36;
    const scale = Math.min((width - pad * 2) / spanX, (height - pad * 2) / spanY);
    const ox = (width - (maxX - minX) * scale) / 2 - minX * scale;
    const oy = (height - (maxY - minY) * scale) / 2 - minY * scale;

    const plotLine = (x0: number, y0: number, x1: number, y1: number, r: number, g: number, b: number, radius: number) => {
      const steps = Math.max(2, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const ix = Math.round(x0 + (x1 - x0) * t);
        const iy = Math.round(y0 + (y1 - y0) * t);
        for (let dy = -radius; dy <= radius; dy++) {
          for (let dx = -radius; dx <= radius; dx++) {
            const tx = ix + dx;
            const ty = iy + dy;
            if (tx < 2 || ty < 2 || tx >= width - 2 || ty >= height - 2) continue;
            const idx = ty * stride + 1 + tx * 3;
            raw[idx] = r;
            raw[idx + 1] = g;
            raw[idx + 2] = b;
          }
        }
      }
    };

    // Draw subtle interior footprint fill
    const fx0 = Math.max(3, Math.round(minX * scale + ox));
    const fx1 = Math.min(width - 4, Math.round(maxX * scale + ox));
    const fy0 = Math.max(3, Math.round(minY * scale + oy));
    const fy1 = Math.min(height - 4, Math.round(maxY * scale + oy));
    for (let y = fy0; y <= fy1; y++) {
      for (let x = fx0; x <= fx1; x++) {
        const idx = y * stride + 1 + x * 3;
        raw[idx] = 240;
        raw[idx + 1] = 236;
        raw[idx + 2] = 226;
      }
    }

    const wallById = new Map(walls.map((w) => [w.id, w]));
    for (const w of walls) {
      const isHi = highlighted.has(w.id);
      plotLine(
        w.a[0] * scale + ox,
        w.a[1] * scale + oy,
        w.b[0] * scale + ox,
        w.b[1] * scale + oy,
        isHi ? 210 : 42,
        isHi ? 38 : 56,
        isHi ? 38 : 64,
        isHi ? 3 : 2,
      );
    }
    for (const op of openings) {
      const host = wallById.get(op.wallId);
      if (!host) continue;
      const dx = host.b[0] - host.a[0];
      const dy = host.b[1] - host.a[1];
      const len = Math.hypot(dx, dy);
      if (len < 1) continue;
      const ux = dx / len;
      const uy = dy / len;
      const sx = host.a[0] + ux * op.offset;
      const sy = host.a[1] + uy * op.offset;
      const ex = sx + ux * op.width;
      const ey = sy + uy * op.width;
      const isHi = highlighted.has(op.id);
      const isDoor = op.kind === "door";
      plotLine(
        sx * scale + ox,
        sy * scale + oy,
        ex * scale + ox,
        ey * scale + oy,
        isHi ? 220 : isDoor ? 36 : 20,
        isHi ? 38 : isDoor ? 112 : 148,
        isHi ? 38 : isDoor ? 196 : 140,
        isHi ? 4 : 3,
      );
    }
  }
  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, width, false);
  ihdrView.setUint32(4, height, false);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  const idat = zlibSync(raw, { level: 6 });
  const sig = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const c1 = pngChunk("IHDR", ihdr);
  const c2 = pngChunk("IDAT", idat);
  const c3 = pngChunk("IEND", new Uint8Array(0));
  const png = new Uint8Array(sig.length + c1.length + c2.length + c3.length);
  let off = 0;
  for (const part of [sig, c1, c2, c3]) {
    png.set(part, off);
    off += part.length;
  }
  return toBase64(png);
}

function normalizeSnapshotPngBase64(value: string | undefined): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const cleaned = value.trim().replace(/^data:image\/png;base64,/i, "");
  try {
    const bytes = fromBase64(cleaned);
    if (
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47
    ) {
      return cleaned;
    }
  } catch {
    return null;
  }
  return null;
}

export function createBcfIssue(project: ArchitectProject, input: CreateBcfIssueInput): BcfIssue {
  const guid = requireUuid(input.guid ?? makeUuid(), "BCF topic GUID"),
    viewpointGuid = requireUuid(input.viewpointGuid ?? makeUuid(), "BCF viewpoint GUID"),
    title = requireString(input.title.trim(), "BCF topic title", 255),
    componentRefs = (input.componentRefs ?? []).map((item) => ({
      ifcGuid: requireIfcGuid(item.ifcGuid, "BCF component GlobalId"),
      elementId: item.elementId,
      label: item.label,
    })),
    componentGuids = [...new Set(componentRefs.map(({ ifcGuid }) => ifcGuid))];
  if (componentGuids.length > MAX_COMPONENTS) fail("BCF topic has too many selected IFC components.");
  const highlightedIds = (input.componentRefs ?? []).map((ref) => ref.elementId).filter((id): id is string => Boolean(id));
  const snapshotBase64 = normalizeSnapshotPngBase64(input.snapshotBase64) ?? createBcfFallbackSnapshotPngBase64(project, highlightedIds);
  const viewpoint: BcfViewpoint = {
    guid: viewpointGuid,
    fileName: "viewpoint.bcfv",
    snapshotFileName: "snapshot.png",
    componentGuids,
    xml: buildViewpointXml(project, viewpointGuid, componentGuids),
  };
  return validateIssue({
    guid,
    title,
    description: input.description ?? "",
    topicType: input.topicType ?? "Issue",
    topicStatus: input.topicStatus ?? "Open",
    createdAt: input.createdAt ?? new Date().toISOString(),
    createdBy: input.createdBy,
    componentRefs,
    viewpoints: [viewpoint],
    comments: [],
    attachments: [{ path: "snapshot.png", base64: snapshotBase64 }],
  });
}

export type AddBcfCommentInput = {
  guid?: string;
  date?: string;
  author: string;
  text: string;
  viewpointGuid?: string | null;
};

export function addBcfComment(issue: BcfIssue, input: AddBcfCommentInput): BcfIssue {
  const current = validateIssue(issue),
    guid = requireUuid(input.guid ?? makeUuid(), "BCF comment GUID"),
    viewpointGuid = input.viewpointGuid === undefined
      ? current.viewpoints.at(-1)?.guid ?? null
      : input.viewpointGuid === null ? null : requireUuid(input.viewpointGuid, "BCF comment viewpoint GUID");
  if (current.comments.some((comment) => comment.guid.toLowerCase() === guid.toLowerCase())) fail("BCF comment GUID already exists in this topic.");
  if (viewpointGuid && !current.viewpoints.some((view) => view.guid.toLowerCase() === viewpointGuid.toLowerCase())) fail("BCF comment viewpoint does not exist in this topic.");
  return validateIssue({
    ...current,
    comments: [...current.comments, {
      guid,
      date: input.date ?? new Date().toISOString(),
      author: input.author,
      text: input.text,
      viewpointGuid,
    }],
  });
}

function dateText(value: string, label: string) {
  return xmlEscape(requireDate(value, label));
}

function generatedMarkup(project: ArchitectProject, issue: BcfIssue) {
  const filename = `${(project.name || "design").replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || "design"}.ifc`,
    comments = issue.comments.map((comment) => `<Comment Guid="${xmlEscape(comment.guid)}"><Date>${dateText(comment.date, "BCF comment date")}</Date><Author>${xmlEscape(comment.author)}</Author><Comment>${xmlEscape(comment.text)}</Comment>${comment.viewpointGuid ? `<Viewpoint Guid="${xmlEscape(comment.viewpointGuid)}"/>` : ""}</Comment>`).join(""),
    views = issue.viewpoints.map((view, index) => `<Viewpoints Guid="${xmlEscape(view.guid)}"><Viewpoint>${xmlEscape(view.fileName)}</Viewpoint>${view.snapshotFileName ? `<Snapshot>${xmlEscape(view.snapshotFileName)}</Snapshot>` : ""}<Index>${index}</Index></Viewpoints>`).join("");
  return `<?xml version="1.0" encoding="UTF-8"?><Markup><Header><File IfcProject="${ifcGlobalId(project.id)}" isExternal="true"><Filename>${xmlEscape(filename)}</Filename></File></Header><Topic Guid="${xmlEscape(issue.guid)}" TopicType="${xmlEscape(issue.topicType)}" TopicStatus="${xmlEscape(issue.topicStatus)}"><Title>${xmlEscape(issue.title)}</Title><CreationDate>${dateText(issue.createdAt, "BCF topic creation date")}</CreationDate><CreationAuthor>${xmlEscape(issue.createdBy)}</CreationAuthor><Description>${xmlEscape(issue.description)}</Description></Topic>${comments}${views}</Markup>`;
}

function markupWithNewComments(issue: BcfIssue) {
  if (!issue.sourceMarkupXml) return null;
  const root = parseXml(issue.sourceMarkupXml);
  if (root.name !== "Markup") fail("Saved BCF markup has an unsupported root element.");
  const existing = new Set(xmlChildren(root, "Comment").map((comment) => (comment.attributes.Guid ?? "").toLowerCase())),
    existingViewpoints = new Set(xmlChildren(root, "Viewpoints").map((view) => (view.attributes.Guid ?? "").toLowerCase())),
    newComments = issue.comments.filter((comment) => !existing.has(comment.guid.toLowerCase())),
    newViewpoints = issue.viewpoints.filter((view) => !existingViewpoints.has(view.guid.toLowerCase()));
  if (!newComments.length && !newViewpoints.length) return issue.sourceMarkupXml;
  const nodes = newComments.map((comment): XmlNode => ({
    name: "Comment",
    attributes: { Guid: comment.guid },
    content: [
      textNode("Date", comment.date),
      textNode("Author", comment.author),
      textNode("Comment", comment.text),
      ...(comment.viewpointGuid ? [{ name: "Viewpoint", attributes: { Guid: comment.viewpointGuid }, content: [] } satisfies XmlNode] : []),
    ],
  }));
  const viewpointAt = root.content.findIndex((entry) => typeof entry !== "string" && entry.name === "Viewpoints");
  root.content.splice(viewpointAt < 0 ? root.content.length : viewpointAt, 0, ...nodes);
  const existingIndices = xmlChildren(root, "Viewpoints")
      .map((view) => Number(xmlText(xmlChild(view, "Index"))))
      .filter((index) => Number.isInteger(index)),
    firstNewIndex = Math.max(existingViewpoints.size, 0, ...existingIndices.map((index) => index + 1));
  const viewNodes = newViewpoints.map((view, index): XmlNode => ({
    name: "Viewpoints",
    attributes: { Guid: view.guid },
    content: [
      textNode("Viewpoint", view.fileName),
      ...(view.snapshotFileName ? [textNode("Snapshot", view.snapshotFileName)] : []),
      textNode("Index", String(firstNewIndex + index)),
    ],
  }));
  let lastViewpointAt = -1;
  root.content.forEach((entry, index) => { if (typeof entry !== "string" && entry.name === "Viewpoints") lastViewpointAt = index; });
  root.content.splice(lastViewpointAt < 0 ? root.content.length : lastViewpointAt + 1, 0, ...viewNodes);
  return `<?xml version="1.0" encoding="UTF-8"?>${serializeNode(root)}`;
}

function bytesForViewpoint(project: ArchitectProject, view: BcfViewpoint) {
  const xml = view.xml || buildViewpointXml(project, view.guid, view.componentGuids),
    root = parseXml(xml);
  if (root.name !== "VisualizationInfo" || root.attributes.Guid?.toLowerCase() !== view.guid.toLowerCase()) fail("BCF viewpoint XML does not match its topic record.");
  return encoder.encode(xml);
}

export function exportBcf21(project: ArchitectProject, issues: BcfIssue[], rootFiles: BcfAttachment[] = []) {
  if (!Array.isArray(issues) || issues.length > MAX_TOPICS) fail("BCF export contains too many topics.");
  const files: Record<string, Uint8Array> = Object.create(null),
    seenPaths = new Set<string>(),
    topicGuids = new Set<string>(),
    putFile = (path: string, content: Uint8Array) => {
      validateRelativePath(path);
      const key = path.toLowerCase();
      if (seenPaths.has(key)) fail("BCF export has a duplicate archive path.");
      seenPaths.add(key);
      files[path] = content;
    };
  putFile("bcf.version", strToU8('<?xml version="1.0" encoding="UTF-8"?><Version VersionId="2.1"/>'));
  for (const issueValue of issues) {
    const issue = validateIssue(issueValue), folder = issue.guid;
    if (topicGuids.has(folder.toLowerCase())) fail("BCF export repeats a topic GUID.");
    topicGuids.add(folder.toLowerCase());
    putFile(`${folder}/`, new Uint8Array());
    const markupPath = `${folder}/markup.bcf`;
    putFile(markupPath, encoder.encode(markupWithNewComments(issue) ?? generatedMarkup(project, issue)));
    const viewNames = new Set<string>();
    for (const view of issue.viewpoints) {
      if (viewNames.has(view.fileName.toLowerCase())) fail("BCF topic repeats a viewpoint filename.");
      viewNames.add(view.fileName.toLowerCase());
      putFile(`${folder}/${view.fileName}`, bytesForViewpoint(project, view));
    }
    if (issue.viewpoints.length && !viewNames.has("viewpoint.bcfv")) {
      putFile(`${folder}/viewpoint.bcfv`, bytesForViewpoint(project, issue.viewpoints[0]));
    }
    for (const attachment of issue.attachments) {
      const path = validateRelativePath(attachment.path);
      if (path.includes("/") && path.startsWith("/")) fail("BCF topic attachment path is invalid.");
      putFile(`${folder}/${path}`, fromBase64(attachment.base64));
    }
  }
  for (const rootFile of rootFiles) {
    const path = validateRelativePath(rootFile.path);
    if (path === "bcf.version" || path.includes("/") && UUID.test(path.split("/")[0])) fail("BCF root file collides with a reserved path.");
    putFile(path, fromBase64(rootFile.base64));
  }
  const archive = zipSync(files, { level: 6 });
  if (archive.byteLength > MAX_ZIP_BYTES) fail("BCF export exceeds the supported archive size.");
  return archive;
}

function requiredText(node: XmlNode, name: string, label: string, max: number, allowEmpty = false) {
  const child = xmlChild(node, name);
  if (!child) fail(`${label} is missing from BCF markup.`);
  return requireString(xmlText(child), label, max, allowEmpty);
}

function safeTopicPath(guid: string, fileName: string) {
  const path = validateRelativePath(fileName);
  if (path.includes("/") || path.includes("\\") || path === "markup.bcf" || !/\.bcfv$/i.test(path)) fail("BCF viewpoint reference is not a topic-local .bcfv file.");
  return `${guid}/${path}`;
}

function parseVersion(bytes: Uint8Array) {
  const root = parseXml(decodeUtf8(bytes, "bcf.version"));
  if (root.name !== "Version" || root.attributes.VersionId !== "2.1") fail("Only BCF 2.1 packages are supported.");
}

function parseViewpoint(bytes: Uint8Array, expectedGuid: string) {
  const xml = decodeUtf8(bytes, "BCF viewpoint"),
    root = parseXml(xml);
  if (root.name !== "VisualizationInfo" || root.attributes.Guid?.toLowerCase() !== expectedGuid.toLowerCase()) fail("BCF viewpoint GUID does not match its markup reference.");
  const selection = xmlChild(xmlChild(root, "Components") ?? { name: "", attributes: {}, content: [] }, "Selection"),
    componentGuids = xmlChildren(selection ?? { name: "", attributes: {}, content: [] }, "Component")
      .map((component) => requireIfcGuid(component.attributes.IfcGuid, "BCF selected component GlobalId"));
  return { xml, componentGuids: [...new Set(componentGuids)] };
}

function parseTopic(folder: string, files: Record<string, Uint8Array>, projectComponents: Map<string, BcfComponentReference>): BcfIssue {
  const markupPath = `${folder}/markup.bcf`,
    markupBytes = files[markupPath];
  if (!markupBytes) fail(`BCF topic ${folder} has no markup.bcf file.`);
  const sourceMarkupXml = decodeUtf8(markupBytes, "BCF markup"),
    root = parseXml(sourceMarkupXml);
  if (root.name !== "Markup") fail("BCF markup root must be Markup.");
  const topicNode = xmlChild(root, "Topic");
  if (!topicNode) fail("BCF markup has no Topic element.");
  const guid = requireUuid(topicNode.attributes.Guid, "BCF topic GUID");
  if (guid.toLowerCase() !== folder.toLowerCase()) fail("BCF topic folder and topic GUID do not match.");
  const viewpoints: BcfViewpoint[] = [];
  for (const viewNode of xmlChildren(root, "Viewpoints")) {
    const viewpointGuid = requireUuid(viewNode.attributes.Guid, "BCF viewpoint GUID"),
      fileName = requiredText(viewNode, "Viewpoint", "BCF viewpoint filename", 240),
      path = safeTopicPath(folder, fileName),
      viewBytes = files[path];
    if (!viewBytes) fail(`BCF topic ${folder} references a missing viewpoint file.`);
    const parsedView = parseViewpoint(viewBytes, viewpointGuid);
    const snapshotNode = xmlChild(viewNode, "Snapshot");
    const snapshotFileName = snapshotNode ? validateRelativePath(xmlText(snapshotNode).trim()) : undefined;
    viewpoints.push({
      guid: viewpointGuid,
      fileName,
      ...(snapshotFileName ? { snapshotFileName } : {}),
      componentGuids: parsedView.componentGuids,
      xml: parsedView.xml,
    });
  }
  if (!viewpoints.length) fail(`BCF topic ${folder} has no viewpoint; nothing was imported.`);
  const componentGuids = [...new Set(viewpoints.flatMap((view) => view.componentGuids))],
    componentRefs = componentGuids.map((ifcGuid): BcfComponentReference => {
      const known = projectComponents.get(ifcGuid.toLowerCase());
      return known ? { ...known } : { ifcGuid, elementId: null, label: "Unmatched IFC component" };
    }),
    comments = xmlChildren(root, "Comment").map((comment): BcfComment => {
      const viewpoint = xmlChild(comment, "Viewpoint");
      return {
        guid: requireUuid(comment.attributes.Guid, "BCF comment GUID"),
        date: requireDate(requiredText(comment, "Date", "BCF comment date", 80), "BCF comment date"),
        author: requiredText(comment, "Author", "BCF comment author", 200),
        text: requiredText(comment, "Comment", "BCF comment text", 10_000, true),
        viewpointGuid: viewpoint ? requireUuid(viewpoint.attributes.Guid, "BCF comment viewpoint GUID") : null,
      };
    }),
    attachments = Object.entries(files)
      .filter(([path]) => path.startsWith(`${folder}/`) && !path.endsWith("/") && path !== markupPath && !viewpoints.some((view) => path === `${folder}/${view.fileName}`))
      .map(([path, bytes]) => ({ path: path.slice(folder.length + 1), base64: toBase64(bytes) }));
  return validateIssue({
    guid,
    title: requiredText(topicNode, "Title", "BCF topic title", 255),
    description: requiredText(topicNode, "Description", "BCF topic description", 20_000, true),
    topicType: requireString(topicNode.attributes.TopicType ?? "Issue", "BCF topic type", 120),
    topicStatus: requireString(topicNode.attributes.TopicStatus ?? "Open", "BCF topic status", 120),
    createdAt: requiredText(topicNode, "CreationDate", "BCF topic creation date", 80),
    createdBy: requiredText(topicNode, "CreationAuthor", "BCF topic creation author", 200),
    componentRefs,
    viewpoints,
    comments,
    attachments,
    sourceMarkupXml,
  });
}

export function importBcf21(bytes: Uint8Array, project: ArchitectProject): BcfPackage {
  inspectZip(bytes);
  let files: Record<string, Uint8Array>;
  try { files = unzipSync(bytes) as Record<string, Uint8Array>; }
  catch { return fail("BCF ZIP could not be decompressed; the project store was not changed."); }
  const version = files["bcf.version"];
  if (!version) fail("BCF package is missing bcf.version.");
  parseVersion(version);
  const folders = [...new Set(Object.keys(files).map((path) => /^([0-9a-f-]{36})\//i.exec(path)?.[1]).filter((value): value is string => Boolean(value)))];
  if (!folders.length || folders.length > MAX_TOPICS) fail("BCF package has no supported topics or exceeds the topic limit.");
  const map = new Map(ifcComponentsForProject(project).map((component) => [component.ifcGuid.toLowerCase(), component]));
  const issues = folders.map((folder) => parseTopic(folder, files, map));
  if (new Set(issues.map((issue) => issue.guid.toLowerCase())).size !== issues.length) fail("BCF package repeats a topic GUID.");
  const topicFolders = new Set(folders.map((folder) => folder.toLowerCase())),
    rootFiles = Object.entries(files)
      .filter(([path]) => path !== "bcf.version" && !topicFolders.has(path.split("/")[0].toLowerCase()))
      .filter(([path]) => !path.endsWith("/"))
      .map(([path, content]) => ({ path: validateRelativePath(path), base64: toBase64(content) }));
  const result = { issues, rootFiles };
  const serializedLength = JSON.stringify(result).length;
  if (serializedLength > MAX_STORE_CHARS) fail("BCF package is too large for the project issue store; nothing was imported.");
  return result;
}

export function mergeBcfIssues(existing: BcfIssue[], incoming: BcfIssue[]) {
  const merged = existing.map((issue) => validateIssue(issue));
  for (const addedValue of incoming) {
    const added = validateIssue(addedValue),
      index = merged.findIndex((issue) => issue.guid.toLowerCase() === added.guid.toLowerCase());
    if (index < 0) {
      merged.push(added);
      continue;
    }
    const current = merged[index],
      componentRefs = new Map(current.componentRefs.map((ref) => [ref.ifcGuid.toLowerCase(), ref])),
      viewpoints = new Map(current.viewpoints.map((view) => [view.guid.toLowerCase(), view])),
      viewNames = new Set(current.viewpoints.map((view) => view.fileName.toLowerCase())),
      comments = new Map(current.comments.map((comment) => [comment.guid.toLowerCase(), comment]));
    for (const ref of added.componentRefs) {
      const key = ref.ifcGuid.toLowerCase(), existingRef = componentRefs.get(key);
      if (!existingRef || (existingRef.elementId === null && ref.elementId !== null)) componentRefs.set(key, ref);
    }
    for (const view of added.viewpoints) {
      const key = view.guid.toLowerCase();
      if (viewpoints.has(key)) continue;
      let fileName = view.fileName;
      if (viewNames.has(fileName.toLowerCase())) {
        const base = `viewpoint-${view.guid}`;
        let suffix = 1;
        do { fileName = `${base}-${suffix++}.bcfv`; } while (viewNames.has(fileName.toLowerCase()));
      }
      viewNames.add(fileName.toLowerCase());
      viewpoints.set(key, { ...view, fileName });
    }
    for (const comment of added.comments) if (!comments.has(comment.guid.toLowerCase())) comments.set(comment.guid.toLowerCase(), comment);
    const attachments = new Map(current.attachments.map((attachment) => [attachment.path.toLowerCase(), attachment]));
    for (const attachment of added.attachments) if (!attachments.has(attachment.path.toLowerCase())) attachments.set(attachment.path.toLowerCase(), attachment);
    merged[index] = validateIssue({
      ...current,
      componentRefs: [...componentRefs.values()],
      viewpoints: [...viewpoints.values()],
      comments: [...comments.values()],
      attachments: [...attachments.values()],
    });
  }
  if (merged.length > MAX_TOPICS) fail("Merged BCF project exceeds the supported topic limit.");
  return merged;
}
