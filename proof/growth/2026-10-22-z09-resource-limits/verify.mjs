// Commit-pinned verification for Z-09. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 2f21538106d634d1e50a60ca26288f080eb078ac
// H1 (proof): 448dfb977ad647a6763a159610fc955d50d5af2b
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Z-09"], h0: "2f21538106d634d1e50a60ca26288f080eb078ac", h1: "448dfb977ad647a6763a159610fc955d50d5af2b" });
