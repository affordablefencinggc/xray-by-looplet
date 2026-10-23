// Commit-pinned verification for E-12. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): c0ae4941fdf0c635c2b5fe081c0aae0f197dfe29
// H1 (proof): 895101917a42a7a8230871978dd2956ab72c4cb2
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-12"], h0: "c0ae4941fdf0c635c2b5fe081c0aae0f197dfe29", h1: "895101917a42a7a8230871978dd2956ab72c4cb2" });
