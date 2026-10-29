import { z } from "zod";
import { ELECTRICAL_ESTIMATE_LABEL, ELECTRICAL_SCOPE_RULE } from "./electricalPolicy.ts";

export const MAX_CONTROLS_IO_ENTRIES = 500;
const identifier = z.string().trim().max(200);
const entrySchema = z.object({
  tag: identifier,
  device: identifier,
  terminal: identifier,
  channel: identifier,
  sourceReference: identifier,
}).strict();

export const controlsIoScheduleInputSchema = z.object({ entries: z.array(entrySchema).max(MAX_CONTROLS_IO_ENTRIES) }).strict();
export type ElectricalControlsIoEntry = z.infer<typeof entrySchema>;
export type ElectricalControlsIoIssue =
  | { kind: "incomplete-control-tag-mapping"; tag: string; missingFields: Array<"device" | "terminal" | "channel">; sourceReference: string }
  | { kind: "unmapped-control-channel"; device: string; terminal: string; channel: string; sourceReference: string }
  | { kind: "incomplete-control-channel"; device: string; terminal: string; channel: string; missingFields: Array<"device" | "terminal" | "channel">; sourceReference: string }
  | { kind: "missing-control-source"; tag: string; device: string; terminal: string; channel: string }
  | { kind: "duplicate-control-tag"; tag: string; sourceReferences: string[] }
  | { kind: "duplicate-control-channel"; device: string; channel: string; tags: string[]; sourceReferences: string[] }
  | { kind: "duplicate-control-terminal"; device: string; terminal: string; tags: string[]; channels: string[]; sourceReferences: string[] };

const missingMappingFields = (entry: ElectricalControlsIoEntry) =>
  (["device", "terminal", "channel"] as const).filter((field) => entry[field] === "");

/** Checks supplied tag and channel identities only. It reads no PLC format, hardware inventory, protocol, or standard. */
export function checkControlsIoSchedule(input: unknown) {
  const parsed = controlsIoScheduleInputSchema.parse(input);
  const entries = parsed.entries.filter((entry) => [entry.tag, entry.device, entry.terminal, entry.channel, entry.sourceReference].some(Boolean));
  const issues: ElectricalControlsIoIssue[] = [];
  const byTag = new Map<string, ElectricalControlsIoEntry[]>();
  const byDeviceChannel = new Map<string, ElectricalControlsIoEntry[]>();
  const byDeviceTerminal = new Map<string, ElectricalControlsIoEntry[]>();

  for (const entry of entries) {
    const missing = missingMappingFields(entry);
    if (entry.tag === "") {
      if (missing.length === 0) {
        issues.push({ kind: "unmapped-control-channel", device: entry.device, terminal: entry.terminal, channel: entry.channel, sourceReference: entry.sourceReference });
      } else {
        issues.push({ kind: "incomplete-control-channel", device: entry.device, terminal: entry.terminal, channel: entry.channel, missingFields: missing, sourceReference: entry.sourceReference });
      }
    } else {
      byTag.set(entry.tag, [...(byTag.get(entry.tag) ?? []), entry]);
      if (missing.length > 0) issues.push({ kind: "incomplete-control-tag-mapping", tag: entry.tag, missingFields: missing, sourceReference: entry.sourceReference });
    }
    if (entry.sourceReference === "") {
      issues.push({ kind: "missing-control-source", tag: entry.tag, device: entry.device, terminal: entry.terminal, channel: entry.channel });
    }
    if (entry.device !== "" && entry.channel !== "") {
      const key = entry.device + "\u0000" + entry.channel;
      byDeviceChannel.set(key, [...(byDeviceChannel.get(key) ?? []), entry]);
    }
    if (entry.device !== "" && entry.terminal !== "") {
      const key = entry.device + "\u0000" + entry.terminal;
      byDeviceTerminal.set(key, [...(byDeviceTerminal.get(key) ?? []), entry]);
    }
  }

  for (const [tag, rows] of byTag) {
    if (rows.length > 1) issues.push({ kind: "duplicate-control-tag", tag, sourceReferences: rows.map((row) => row.sourceReference) });
  }
  for (const [key, rows] of byDeviceChannel) {
    if (rows.length > 1) {
      const [device, channel] = key.split("\u0000");
      issues.push({ kind: "duplicate-control-channel", device, channel, tags: rows.map((row) => row.tag).filter(Boolean), sourceReferences: rows.map((row) => row.sourceReference) });
    }
  }
  for (const [key, rows] of byDeviceTerminal) {
    if (rows.length > 1) {
      const [device, terminal] = key.split("\u0000");
      issues.push({
        kind: "duplicate-control-terminal",
        device,
        terminal,
        tags: rows.map((row) => row.tag).filter(Boolean),
        channels: rows.map((row) => row.channel).filter(Boolean),
        sourceReferences: rows.map((row) => row.sourceReference).filter(Boolean),
      });
    }
  }

  return {
    status: "draft-unverified" as const,
    estimateLabel: ELECTRICAL_ESTIMATE_LABEL,
    scopeRule: ELECTRICAL_SCOPE_RULE,
    verifiedQuoteEligible: false as const,
    ruleset: "electrical-controls-io-v1" as const,
    entries,
    consistent: issues.length === 0,
    issues,
  };
}
