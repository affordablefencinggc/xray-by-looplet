// Z-08 (on screen): the electrical CSV import boxes show lines that echo the chosen file's name and the text of its rows
// ("<name> is larger than ...", "Line 4: <cell> is not a number"). Each line goes through safeErrorText before it is shown.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { safeErrorText } from "../lib/credentialShapes.ts";
import { importSourceName } from "./industries/electrical/csvTable.ts";

const read = (name: string) => readFileSync(new URL(`./industries/electrical/${name}`, import.meta.url), "utf8");

test("a file name with a key-shaped piece, as the import boxes print it, is cleaned; an ordinary name is not", () => {
  const line = `${importSourceName("C:/fakepath/loads api_key=PlantedFileKey0123456789abcdef.csv")} is larger than 200,000 characters, which is more than this import reads.`;
  assert.ok(line.includes("PlantedFileKey0123456789abcdef"), "importSourceName strips the path, not credentials");
  const shown = safeErrorText(line, "");
  assert.ok(!shown.includes("PlantedFileKey0123456789abcdef"));
  assert.ok(shown.startsWith("loads api_key=[redacted]") && shown.endsWith("is larger than 200,000 characters, which is more than this import reads."));
  const plain = `${importSourceName("loads rev B.csv")} is larger than 200,000 characters, which is more than this import reads.`;
  assert.equal(safeErrorText(plain, ""), plain);
});

for (const file of ["CsvImportBox.tsx", "LoadScheduleImportBox.tsx", "TestResultImportBox.tsx"]) {
  test(`${file} shows its result lines through safeErrorText, never raw`, () => {
    const source = read(file);
    assert.match(source, /import \{ safeErrorText \} from "\.\.\/\.\.\/\.\.\/lib\/credentialShapes"/);
    assert.match(source, /<p>\{safeErrorText\(message\.lines\[0\], ""\)\}<\/p>/);
    assert.match(source, /<li key=\{index\}>\{safeErrorText\(line, ""\)\}<\/li>/);
    assert.doesNotMatch(source, /<p>\{message\.lines\[0\]\}<\/p>|<li key=\{index\}>\{line\}<\/li>/);
  });
}
