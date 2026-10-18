import fs from "node:fs";

// The proof gallery is disabled until every image is synthetic or explicitly approved.
// Keep generating an empty manifest so old proof screenshots cannot be re-added.
const curated = [];
fs.writeFileSync("dashboard-curated-images.json", `${JSON.stringify(curated, null, 2)}\n`, "utf8");
console.log("Generated an empty dashboard image manifest.");
