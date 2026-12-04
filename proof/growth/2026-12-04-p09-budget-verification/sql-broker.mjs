import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

// Only this process opens the embedded PostgreSQL data directory.
const db = await PGlite.create(process.argv[2]);
const migration = new URL("../../../migrations/0001_pricing_research_budget.sql", import.meta.url);
process.on("message", async ({ kind, id, data }) => {
  try {
    if (kind === "stop") { await db.close(); process.disconnect(); return; }
    let value;
    if (kind === "migrate") { await db.exec(await readFile(migration, "utf8")); value = true; }
    else if (kind === "query") value = (await db.query(data.text, data.params ?? [])).rows;
    else throw Error("Unknown SQL fixture command");
    process.send({ kind: "done", id, value });
  } catch (error) { process.send({ kind: "error", id, error: error.message }); }
});
process.send({ kind: "ready" });
