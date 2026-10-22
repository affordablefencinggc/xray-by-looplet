// Commit-pinned verification for U-13. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 827434d73cc28896ad05b18f12f38ae102b6c20e
// H1 (proof): a45f7c41395874a4e52c74e5861693b9e1d03dd6
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-13"], h0: "827434d73cc28896ad05b18f12f38ae102b6c20e", h1: "a45f7c41395874a4e52c74e5861693b9e1d03dd6" });
