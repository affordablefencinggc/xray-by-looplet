// Commit-pinned verification for E-01 and E-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 723fa2e119f714bd8bc27bc83c984e18e59b6210
// H1 (proof): e264df38025475410056974cf4b96355915dcf2b
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-01","E-02"], h0: "723fa2e119f714bd8bc27bc83c984e18e59b6210", h1: "e264df38025475410056974cf4b96355915dcf2b" });
