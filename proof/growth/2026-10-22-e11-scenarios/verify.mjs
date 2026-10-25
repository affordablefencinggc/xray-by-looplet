// Commit-pinned verification for E-11. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 2b137e4089c24c9403c3323001aa6032ad6bf6ac
// H1 (proof): 30e1d0d6ec4c140f050464cd3f12edb00ee16303
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-11"], h0: "2b137e4089c24c9403c3323001aa6032ad6bf6ac", h1: "30e1d0d6ec4c140f050464cd3f12edb00ee16303" });
