// Commit-pinned verification for E-13. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): ea5de14b697d1ff9ee37a7fc0514728f9438aaa9
// H1 (proof): 44e434d1bbd18e5b31520884814fa0ed60fecfb5
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-13"], h0: "ea5de14b697d1ff9ee37a7fc0514728f9438aaa9", h1: "44e434d1bbd18e5b31520884814fa0ed60fecfb5" });
