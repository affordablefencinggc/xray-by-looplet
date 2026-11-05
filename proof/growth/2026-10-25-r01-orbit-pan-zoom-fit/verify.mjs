// Commit-pinned verification for R-01. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): c4e1208fc8ff3950f859fdafef98958d4e5fd400
// H1 (proof): ca8b61bf68fda1968ec356d00533797d3f61556f
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-01"], h0: "c4e1208fc8ff3950f859fdafef98958d4e5fd400", h1: "ca8b61bf68fda1968ec356d00533797d3f61556f" });
