import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { verifyAuditReferenceLock } from "./audit-reference-lock.mjs";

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
const lockPath = resolve(root, "planning/professional-coverage/audit-reference-lock.json");
const [markdown, lockText] = await Promise.all([
  readFile(auditPath, "utf8"),
  readFile(lockPath, "utf8"),
]);
const result = verifyAuditReferenceLock(markdown, JSON.parse(lockText));
console.log(JSON.stringify({ status: result.ok ? "pass" : "fail", checked: result.checked, mismatched: result.mismatched, error: result.error }));
if (!result.ok) process.exit(1);
