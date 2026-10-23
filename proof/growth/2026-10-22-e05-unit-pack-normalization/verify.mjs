// Commit-pinned verification for E-05. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): c0ae4941fdf0c635c2b5fe081c0aae0f197dfe29
// H1 (proof): f61b9787ee8eb59fd8e9041894f2b09fd597bd3a
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-05"], h0: "c0ae4941fdf0c635c2b5fe081c0aae0f197dfe29", h1: "f61b9787ee8eb59fd8e9041894f2b09fd597bd3a" });
