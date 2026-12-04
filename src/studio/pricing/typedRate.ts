import { addPricedLine, appendPriceBookRevision, parsePriceCsv, PRICE_CONDITION_FIELDS, priceBookLibrarySchema, priceImportSchema, priceLineAmount, previewPriceRows, QUOTED_ONLY_LABEL, suggestPriceMapping,
  type PriceBookLibrary, type PriceConditions, type PriceImport, type PriceMetadata, type TakeoffLink } from "./priceBooks.ts";
import { typedConditionLabels, typedRateConditionsSchema, TYPED_CONDITION_LIMIT } from "../procurement/typedRateConditions.ts";

/**
 * Walk 37 B1: a builder with only a plan has no supplier sheet, so they type what the line is, how much there is and their own rate.
 * The rate is kept the way an imported one is: a real price book revision whose source is the one-row CSV the typed values make
 * (name, size, SHA-256, header and mapping), so a quote and a re-import read it the same way. It is never presented as a supplier rate.
 */
export const TYPED_RATE_SUPPLIER = "Entered by the estimator";
/** Rates typed before the wording changed carry this supplier; they are still typed rates. */
const LEGACY_TYPED_SUPPLIER = "Typed by you";
export const isTypedRateSupplier = (supplier: string) => supplier === TYPED_RATE_SUPPLIER || supplier === LEGACY_TYPED_SUPPLIER;
export const TYPED_RATE_BOOK_PREFIX = "Typed rate: ";
export type TypedTaxBasis = PriceMetadata["taxBasis"];
export type TypedRateInput = {
  description: string; unit: string; rate: string; quantity: string;
  quotedOnly?: boolean;
  taxBasis?: TypedTaxBasis; taxPercent?: string; currency?: string;
  conditions?: PriceConditions;
  /** The takeoff item the quantity was taken from, when it was (see takeoffQuantities.ts); the line then remembers it. */
  takeoff?: TakeoffLink;
};
type Uuid = ReturnType<typeof crypto.randomUUID>;
export type TypedRateOptions = { today?: string; now?: string; makeId?: () => Uuid };
export type TypedRateResult = { library: PriceBookLibrary; bookId: string; revision: number; sourceLine: number; reusedRate: boolean; message: string };

const RATE_PATTERN = /^(?:\d+(?:\.\d{1,6})?|\.\d{1,6})$/;
const SOURCE_LINE = 2; // the CSV the typed row makes: header on line 1, the rate on line 2
const csvCell = (value: string) => /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
const sha256Hex = async (text: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))].map(b => b.toString(16).padStart(2, "0")).join("");
/** Words compare without regard to case or run of spaces, so "Walls" and "  walls " are the same thing. */
const key = (text: string) => text.trim().replace(/\s+/g, " ").toLowerCase();
const fnv = (text: string) => { let h = 0x811c9dc5; for (const ch of text) { h ^= ch.codePointAt(0)!; h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, "0").slice(0, 6); };

/** The local calendar day (not the UTC day), so a rate typed on the 26th is dated the 26th. */
export function localDate(at: Date = new Date()): string {
  return `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, "0")}-${String(at.getDate()).padStart(2, "0")}`;
}
export function typedRateCsv(description: string, unit: string, rate: string, conditions?: PriceConditions): string {
  const stated = typedRateConditionsSchema.parse(conditions);
  const headings = stated ? ",Pack size,Stock,Delivery" : "";
  const values = stated ? "," + PRICE_CONDITION_FIELDS.map(field => csvCell(stated[field] ?? "")).join(",") : "";
  return `Description,Unit,Rate${headings}\r\n${csvCell(description)},${csvCell(unit)},${rate}${values}\r\n`;
}
/** The name of the price book a typed rate lives in: one book per description and unit, so "Walls" per m and "Walls" per m2 never share a rate history. */
export function typedRateBookName(description: string, unit: string): string {
  const d = description.trim().replace(/\s+/g, " "), u = unit.trim().replace(/\s+/g, " ");
  const whole = `${TYPED_RATE_BOOK_PREFIX}${d} (${u})`;
  if (whole.length <= 120) return whole;
  // A long description is cut to fit the 120 character name, with a short fingerprint so two long descriptions never share a book.
  const tail = ` #${fnv(key(d))} (${u})`;
  return `${TYPED_RATE_BOOK_PREFIX}${d.slice(0, Math.max(1, 120 - TYPED_RATE_BOOK_PREFIX.length - tail.length - 3))}...${tail}`.slice(0, 120);
}
/** Plain, builder-readable problems with a typed line, or null when it can be added. Nothing is saved by calling this. */
export function typedRateProblem(input: TypedRateInput): string | null {
  const description = input.description.trim(), unit = input.unit.trim(), rate = normalisedRate(input.rate), quantity = input.quantity.trim();
  if (!description) return "Type what the line is, for example Walls.";
  if (description.length > 300) return `The description is ${description.length} characters; the most is 300. Shorten it.`;
  if (!unit) return "Type the unit the rate is for, for example m, m2, each or hour.";
  if (unit.length > 40) return `The unit is ${unit.length} characters; the most is 40. Shorten it.`;
  if (input.quotedOnly) {
    if (rate) return "Clear the numeric rate when marking a rate as quoted-only.";
  } else {
    if (!rate) return "Type your rate for one unit, for example 85.50.";
    if (!RATE_PATTERN.test(rate)) return "The rate must be a plain number such as 85.50, with no thousands separator or letters.";
    if (Number(rate) === 0) return "The rate is 0, which would price this line at nothing. Type your rate for one unit, for example 85.50.";
    if (Number(rate) > 1e9) return "The rate is too large.";
  }
  if (!input.quotedOnly || quantity) {
    if (!quantity) return "Type the quantity, for example 22.13.";
    if (!/^\d{1,10}(?:\.\d{1,6})?$/.test(quantity)) return "The quantity must be a plain number such as 22.13 (up to 6 decimal places).";
    if (Number(quantity) === 0) return "The quantity is 0, which would price nothing. Type how much there is, for example 22.13.";
    if (Number(quantity) > 1e9) return "The quantity is too large.";
  }
  const percent = input.taxPercent?.trim();
  if (input.taxBasis && input.taxBasis !== "unspecified" && percent && !/^\d{1,3}(?:\.\d{1,6})?$/.test(percent)) return "The tax percent must be a number from 0 to 100, for example 10.";
  if (input.taxBasis && input.taxBasis !== "unspecified" && percent && Number(percent) > 100) return "The tax percent must be a number from 0 to 100, for example 10.";
  const currency = (input.currency ?? "AUD").trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) return "The currency must be a three-letter code such as AUD.";
  const conditions = typedRateConditionsSchema.safeParse(input.conditions);
  if (!conditions.success) {
    const field = PRICE_CONDITION_FIELDS.find(name => name === conditions.error.issues[0]?.path[0]);
    return field ? `${typedConditionLabels[field]} must be text of up to ${TYPED_CONDITION_LIMIT} characters.` : "Enter pack, stock and delivery terms as text.";
  }
  return null;
}
/** A leading currency symbol is dropped because it is not part of the number; separators are not guessed. */
function normalisedRate(rate: string) { return rate.trim().replace(/^\$\s*/, ""); }

export async function buildTypedRateImport(input: TypedRateInput, options: TypedRateOptions = {}): Promise<PriceImport> {
  const problem = typedRateProblem(input);
  if (problem) throw Error(problem);
  const description = input.description.trim().replace(/\s+/g, " "), unit = input.unit.trim().replace(/\s+/g, " "), rate = input.quotedOnly ? QUOTED_ONLY_LABEL : normalisedRate(input.rate);
  const today = options.today ?? localDate();
  const text = typedRateCsv(description, unit, rate, input.conditions);
  const table = parsePriceCsv(text, ",");
  const mapping = suggestPriceMapping(table.headers);
  const preview = previewPriceRows(table, mapping);
  if (preview.errors.length || preview.rows.length !== 1) throw Error(preview.errors[0] ?? "The typed rate could not be read.");
  const basis: TypedTaxBasis = input.taxBasis ?? "unspecified";
  const percent = basis === "unspecified" || !input.taxPercent?.trim() ? null : Number(input.taxPercent.trim());
  return priceImportSchema.parse({
    metadata: { supplier: TYPED_RATE_SUPPLIER, currency: (input.currency ?? "AUD").trim().toUpperCase(), amountDecimals: 2, taxBasis: basis, taxPercent: percent,
      effectiveDate: today, sourceReference: `Typed in X-Ray on ${today}; not from a supplier price sheet` },
    source: { fileName: `Typed in X-Ray - ${description}`.slice(0, 255), sha256: await sha256Hex(text), sizeBytes: new TextEncoder().encode(text).length,
      kind: "csv", delimiter: ",", headerRow: 1, headers: table.headers, mapping },
    rows: preview.rows,
  });
}

const sameRate = (a: PriceImport, b: PriceImport) => {
  const x = a.rows[0], y = b.rows[0];
  const m = a.metadata, n = b.metadata;
  return key(x.description) === key(y.description) && key(x.unit) === key(y.unit) && x.rate === y.rate && x.pricingBasis === y.pricingBasis
    && m.currency === n.currency && m.taxBasis === n.taxBasis && m.taxPercent === n.taxPercent
    && PRICE_CONDITION_FIELDS.every(field => x.conditions?.[field] === y.conditions?.[field]);
};

/**
 * Adds one priced line from a typed rate. The same description, unit, rate and tax reuse the saved typed rate (a second line, not a second book);
 * a different rate for the same description and unit is a new revision of that book, so lines priced earlier are marked as on an older rate, never rewritten.
 * The same description with another unit is another book: a rate per m2 is not a newer price than a rate per m.
 */
export async function addTypedPricedLine(library: PriceBookLibrary, input: TypedRateInput, options: TypedRateOptions = {}): Promise<TypedRateResult> {
  if (input.quotedOnly) throw Error("Quoted-only rates cannot be added as numeric worksheet lines. Use addTypedQuotedOnlyRate to save the quoted-only rate without pricing it at 0.");
  const incoming = await buildTypedRateImport(input, options);
  const description = incoming.rows[0].description, unit = incoming.rows[0].unit;
  const name = typedRateBookName(description, unit);
  const makeId = options.makeId ?? (() => crypto.randomUUID());
  const book = library.books.find(b => !b.archived && key(b.name) === key(name) && isTypedRateSupplier(b.revisions.at(-1)?.metadata.supplier ?? ""));
  const latest = book?.revisions.at(-1);
  const reused = !!book && !!latest && sameRate(incoming, latest);
  let next = library, bookId: string, revision: number;
  if (reused && book && latest) { bookId = book.id; revision = latest.revision; }
  else {
    if (book && book.revisions.length >= 50) throw Error("This typed rate has been changed 50 times. Use a differently worded description for the new rate.");
    const bookKey = (book?.id ?? makeId()) as Uuid;
    next = appendPriceBookRevision(library, incoming, name, book ? book.id : null, () => bookKey, options.now);
    bookId = book?.id ?? bookKey;
    revision = (book?.revisions.length ?? 0) + 1;
  }
  next = addPricedLine(next, bookId, revision, SOURCE_LINE, input.quantity.trim(), makeId, options.now, input.takeoff);
  // Saving expects exactly one library revision per change; the rate and the line are one change.
  next = priceBookLibrarySchema.parse({ ...next, revision: library.revision + 1 });
  const amount = priceLineAmount(incoming.rows[0].rate!, input.quantity.trim(), 2);
  return { library: next, bookId, revision, sourceLine: SOURCE_LINE, reusedRate: reused,
    message: `Added ${input.quantity.trim()} ${unit} of ${description} at ${incoming.metadata.currency} ${incoming.rows[0].rate} = ${incoming.metadata.currency} ${amount}. The rate is saved as your own rate, not a supplier price.` };
}

/** P-06: saves a typed rate marked quoted-only in the price-book library without adding a $0.00 numeric worksheet line. */
export async function addTypedQuotedOnlyRate(library: PriceBookLibrary, input: Omit<TypedRateInput, "rate" | "quantity" | "quotedOnly"> & { rate?: string; quantity?: string }, options: TypedRateOptions = {}): Promise<TypedRateResult> {
  const incoming = await buildTypedRateImport({ ...input, rate: input.rate ?? "", quantity: input.quantity ?? "", quotedOnly: true }, options);
  const description = incoming.rows[0].description, unit = incoming.rows[0].unit;
  const name = typedRateBookName(description, unit);
  const makeId = options.makeId ?? (() => crypto.randomUUID());
  const book = library.books.find(b => !b.archived && key(b.name) === key(name) && isTypedRateSupplier(b.revisions.at(-1)?.metadata.supplier ?? ""));
  const latest = book?.revisions.at(-1);
  const reused = !!book && !!latest && sameRate(incoming, latest);
  let next = library, bookId: string, revision: number;
  if (reused && book && latest) { bookId = book.id; revision = latest.revision; }
  else {
    if (book && book.revisions.length >= 50) throw Error("This typed rate has been changed 50 times. Use a differently worded description for the new rate.");
    const bookKey = (book?.id ?? makeId()) as Uuid;
    next = appendPriceBookRevision(library, incoming, name, book ? book.id : null, () => bookKey, options.now);
    bookId = book?.id ?? bookKey;
    revision = (book?.revisions.length ?? 0) + 1;
  }
  return { library: next, bookId, revision, sourceLine: SOURCE_LINE, reusedRate: reused,
    message: `Saved ${description} (${unit}) as quoted-only (price on supplier quote). No numeric amount was added to the estimate.` };
}
