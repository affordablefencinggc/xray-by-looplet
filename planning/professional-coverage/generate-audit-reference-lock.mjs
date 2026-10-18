import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { buildAuditReferenceLock } from "./audit-reference-lock.mjs";

function argumentValue(name) {
  const index = process.argv.indexOf(name);
  if (index >= 0 && process.argv[index + 1]) return process.argv[index + 1];
  const equals = process.argv.find((argument) => argument.startsWith(`${name}=`));
  return equals?.slice(name.length + 1) ?? null;
}

const auditPath = argumentValue("--audit") ?? process.env.XRAY_GENERALIZED_AUDIT_PATH;
if (!auditPath) {
  console.error("Provide --audit <path> or set XRAY_GENERALIZED_AUDIT_PATH.");
  process.exit(2);
}

const root = resolve(import.meta.dirname, "../..");
const outputPath = resolve(root, "planning/professional-coverage/audit-reference-lock.json");
const markdown = await readFile(auditPath, "utf8");
const lock = buildAuditReferenceLock(markdown);
await writeFile(outputPath, `${JSON.stringify(lock, null, 2)}\n`, "utf8");
console.log(JSON.stringify({ status: "written", checked: lock.referenceCount }));
