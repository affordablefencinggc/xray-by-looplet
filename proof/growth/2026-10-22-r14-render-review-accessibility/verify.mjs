// Commit-pinned verification for R-14. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 96f29faed51067f08d5632844576b5ebb449515b
// H1 (proof): bb9e42bcbadf8c03991329fdc5c9c55e5cb466b9
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-14"], h0: "96f29faed51067f08d5632844576b5ebb449515b", h1: "bb9e42bcbadf8c03991329fdc5c9c55e5cb466b9" });
