// Commit-pinned verification for R-14. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 5d226a94f0e0361c100930a7036181d47ecf1170
// H1 (proof): 44fd9e052be44dc7bfc5d15b7e7380d17215f64f
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-14"], h0: "5d226a94f0e0361c100930a7036181d47ecf1170", h1: "44fd9e052be44dc7bfc5d15b7e7380d17215f64f" });
