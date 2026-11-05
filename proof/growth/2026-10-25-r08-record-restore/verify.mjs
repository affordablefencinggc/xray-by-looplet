// Commit-pinned verification for R-07 and R-08. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): c4e1208fc8ff3950f859fdafef98958d4e5fd400
// H1 (proof): 1c10f8281a662319fdcd9f39715a0037830c098d
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-07","R-08"], h0: "c4e1208fc8ff3950f859fdafef98958d4e5fd400", h1: "1c10f8281a662319fdcd9f39715a0037830c098d" });
