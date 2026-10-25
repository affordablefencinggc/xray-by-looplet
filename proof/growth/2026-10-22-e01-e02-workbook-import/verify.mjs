// Commit-pinned verification for E-01. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 99c8c80ec54f98beee5240e25b43e887695d51d1
// H1 (proof): ae4abbe0b6c209868e57c5a2eb04aab3b7b19e96
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-01"], h0: "99c8c80ec54f98beee5240e25b43e887695d51d1", h1: "ae4abbe0b6c209868e57c5a2eb04aab3b7b19e96" });
