// Commit-pinned verification for Q-12. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 2f21538106d634d1e50a60ca26288f080eb078ac
// H1 (proof): 7f884769bbf0f41e1b5015fe130d343439165c74
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Q-12"], h0: "2f21538106d634d1e50a60ca26288f080eb078ac", h1: "7f884769bbf0f41e1b5015fe130d343439165c74" });
