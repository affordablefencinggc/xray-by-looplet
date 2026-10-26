// Commit-pinned verification for E-12. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): dd2e27b127985af8eec116ed97cc35882c0a3f74
// H1 (proof): 3a0f0b655e71ba6f8e55a081c69180d95fec9667
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-12"], h0: "dd2e27b127985af8eec116ed97cc35882c0a3f74", h1: "3a0f0b655e71ba6f8e55a081c69180d95fec9667" });
