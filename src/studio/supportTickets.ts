/**
 * Z-11: the support tickets on this device. A ticket is the record that a support report was made: its number, when, the build that
 * ran, the report file's name, size and SHA-256 (so the file the person sends can be matched to it), a short summary (already cleaned
 * by the report), which failures it recorded, the recovery steps the app recommended, and whether the person has marked it resolved. The report itself is the downloaded file; this list is
 * its index. Bytes that cannot be read are left as they are and reported; nothing is written over them.
 */
import { z } from "zod";

export const SUPPORT_TICKETS_KEY = "xray:support-tickets:v1";
export const SUPPORT_TICKET_LIMIT = 50;
const ticketSchema = z.object({
  id: z.string().regex(/^XR-\d{8}-[0-9A-F]{6}$/),
  createdAt: z.string().datetime(),
  build: z.object({
    releaseId: z.string().regex(/^[a-f0-9]{12}$/).nullable(), commit: z.string().regex(/^[0-9a-f]{40}$/).nullable(),
    changedFiles: z.number().int().nonnegative().nullable(), changesSha256: z.string().regex(/^[0-9a-f]{64}$/).nullable(), development: z.boolean(), label: z.string().max(300),
  }).strict(),
  reportFile: z.string().regex(/^xray-support-XR-\d{8}-[0-9A-F]{6}\.json$/),
  reportSha256: z.string().regex(/^[a-f0-9]{64}$/),
  reportBytes: z.number().int().positive().safe(),
  summary: z.string().max(300),
  /** Which failures the report recorded: the workspace errors by name, and "Assistant". */
  failures: z.array(z.string().max(60)).max(12),
  recovery: z.array(z.string().max(400)).max(12),
  status: z.enum(["open", "resolved"]),
  resolvedAt: z.string().datetime().optional(),
}).strict();
const listSchema = z.object({ schema: z.literal("xray.support-tickets/v1"), tickets: z.array(ticketSchema).max(SUPPORT_TICKET_LIMIT) }).strict();
export type SupportTicket = z.infer<typeof ticketSchema>;
export type TicketList = { readable: true; tickets: SupportTicket[] } | { readable: false; reason: string };
type Store = Pick<Storage, "getItem" | "setItem">;

export function readSupportTickets(storage: Pick<Storage, "getItem"> | null | undefined): TicketList {
  try {
    const raw = storage?.getItem(SUPPORT_TICKETS_KEY);
    if (raw == null) return { readable: true, tickets: [] };
    const parsed = listSchema.safeParse(JSON.parse(raw));
    return parsed.success ? { readable: true, tickets: parsed.data.tickets } : { readable: false, reason: "The support ticket list on this device is not in a form this version can read; it was left as it is." };
  } catch { return { readable: false, reason: "The support ticket list on this device could not be read; it was left as it is." }; }
}

function write(storage: Store, tickets: SupportTicket[]): { ok: true; tickets: SupportTicket[] } | { ok: false; reason: string } {
  try { storage.setItem(SUPPORT_TICKETS_KEY, JSON.stringify({ schema: "xray.support-tickets/v1", tickets })); return { ok: true, tickets }; }
  catch { return { ok: false, reason: "This device's storage refused the ticket list (it may be full); nothing in it was changed." }; }
}

/** Adds a ticket, newest first, keeping the newest SUPPORT_TICKET_LIMIT. Refuses, in words, when the list cannot be read. */
export function addSupportTicket(storage: Store, ticket: SupportTicket) {
  const checked = ticketSchema.parse(ticket), current = readSupportTickets(storage);
  if (!current.readable) return { ok: false as const, reason: current.reason };
  return write(storage, [checked, ...current.tickets.filter((t) => t.id !== checked.id)].slice(0, SUPPORT_TICKET_LIMIT));
}

export function resolveSupportTicket(storage: Store, id: string, at: string) {
  const current = readSupportTickets(storage);
  if (!current.readable) return { ok: false as const, reason: current.reason };
  if (!current.tickets.some((t) => t.id === id)) return { ok: false as const, reason: "That ticket is not on this device." };
  return write(storage, current.tickets.map((t) => t.id === id ? { ...t, status: "resolved" as const, resolvedAt: at } : t));
}
