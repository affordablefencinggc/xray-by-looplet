// Commit-pinned verification for R-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): c4e1208fc8ff3950f859fdafef98958d4e5fd400
// H1 (proof): 86a9a90bb9ae85ac93e9cf05a6ec822d0b75eac0
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-02"], h0: "c4e1208fc8ff3950f859fdafef98958d4e5fd400", h1: "86a9a90bb9ae85ac93e9cf05a6ec822d0b75eac0" });
