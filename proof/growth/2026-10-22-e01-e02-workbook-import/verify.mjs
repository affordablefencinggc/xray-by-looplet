// Commit-pinned verification for E-01 and E-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 9a3476d0cf8b721a0af884ad5aaae1d19bbb48fc
// H1 (proof): 48c02184526ed0665c1b1df28ad71548192372aa
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-01","E-02"], h0: "9a3476d0cf8b721a0af884ad5aaae1d19bbb48fc", h1: "48c02184526ed0665c1b1df28ad71548192372aa" });
