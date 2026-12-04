import { createHash } from "node:crypto";
import {
  addPricedLine, appendPriceBookRevision, emptyPriceBookLibrary, parsePriceCsv, persistPriceBooks, previewPriceRows, priceBookKey, readPriceBooks,
} from "../../../src/studio/pricing/priceBooks.ts";
import { addTypedPricedLine } from "../../../src/studio/pricing/typedRate.ts";

export const moment = "2026-12-04T00:00:00.000Z";
export const expected = {
  original: { pack: "Box of 8, zinc", delivery: "Collect at depot" },
  changed: { pack: "Box of 8, zinc", stock: 'Awaiting "Monday" count', delivery: "Collect at depot" },
  imported: { pack: "Carton of 4", delivery: "Local only" },
  legacySource: "Description,Unit,Rate\r\nFixture cleat,each,12.50\r\n",
  originalSource: 'Description,Unit,Rate,Pack size,Stock,Delivery\r\nFixture cleat,each,12.50,"Box of 8, zinc",,Collect at depot\r\n',
  changedSource: 'Description,Unit,Rate,Pack size,Stock,Delivery\r\nFixture cleat,each,12.50,"Box of 8, zinc","Awaiting ""Monday"" count",Collect at depot\r\n',
  importedSource: "Code,Description,Unit,Rate,Pack size,Stock,Delivery\r\nCLT,Fixture supplier cleat,each,8.75,Carton of 4,,Local only\r\n",
  legacySha256: "717efe00ef6b3843cc74851a03b948629d75142ad8e204839f32a61bb8286fd9",
  originalSha256: "60d8ded0a7005ddf9f5ffdbeeb5101c9019c0df545e051f1587c292c1cb39349",
  changedSha256: "14d234c07ce145ca6bd7ca323e3e04435d38ce7d5121822b1d5554b990fa407a",
  importedSha256: "b2803ef144924f943020ee5f77ecfb7c35abdccf594b8dc4040defb01322fc4a",
};
export const typedInput = { description: "Fixture cleat", quantity: "3", unit: "each", rate: "12.50", currency: "AUD", taxBasis: "exclusive", taxPercent: "10" };
export const digest = text => createHash("sha256").update(text).digest("hex");

export async function makeP05Fixture(jobId = "p05-verification-fixture") {
  let idCounter = 0;
  const uuid = () => "00000000-0000-4000-8000-" + String(++idCounter).padStart(12, "0");
  const source = expected.importedSource;
  const table = parsePriceCsv(source);
  const mapping = { stockCode: 0, description: 1, unit: 2, rate: 3, pack: 4, stock: 5, delivery: 6 };
  const preview = previewPriceRows(table, mapping);
  if (preview.errors.length) throw Error(preview.errors.join(" "));
  const incoming = {
    metadata: { supplier: "Fixture trade supplier", currency: "AUD", amountDecimals: 2, taxBasis: "inclusive", taxPercent: 10,
      effectiveDate: "2026-12-04", sourceReference: "Fixture supplier schedule" },
    source: { fileName: "fixture-p05-import.csv", sha256: digest(source), sizeBytes: Buffer.byteLength(source),
      kind: "csv", delimiter: ",", headerRow: 1, headers: table.headers, mapping },
    rows: preview.rows,
  };
  const data = new Map();
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
  const reopen = () => readPriceBooks(storage, jobId);
  const save = library => persistPriceBooks(storage, reopen(), library);
  const bookId = uuid();
  save(appendPriceBookRevision(emptyPriceBookLibrary(jobId), incoming, "Fixture imported rates", null, () => bookId, moment));
  save(addPricedLine(reopen().value, bookId, 1, 2, "2", uuid, moment));
  const steps = [];
  const options = { now: moment, today: "2026-12-04", makeId: uuid };
  for (const input of [
    typedInput,
    { ...typedInput, conditions: expected.original },
    { ...typedInput, conditions: expected.changed },
    { ...typedInput, quantity: "2", conditions: expected.changed },
  ]) {
    const added = await addTypedPricedLine(reopen().value, input, options);
    save(added.library);
    steps.push({ bookId: added.bookId, revision: added.revision, reused: added.reusedRate });
  }
  const session = reopen();
  if (session.blocked || data.get(priceBookKey(jobId)) !== session.raw) throw Error("Fresh project read failed");
  return { library: session.value, raw: session.raw, steps, storage };
}
