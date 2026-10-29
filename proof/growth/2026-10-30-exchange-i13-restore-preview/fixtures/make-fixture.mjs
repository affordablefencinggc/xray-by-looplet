import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { demonstration } from "../../../../src/studio/architect/model.ts";

const destination = join(dirname(fileURLToPath(import.meta.url)), "synthetic-design-backup.json");
const project = demonstration("synthetic-i13-design-backup");
project.name = "Synthetic restore backup";
project.revision = 7;
writeFileSync(destination, JSON.stringify(project, null, 2) + "\n", "utf8");
console.log(`wrote synthetic architectural backup: ${destination}`);