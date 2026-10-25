// Commit-pinned verification for E-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 9a3476d0cf8b721a0af884ad5aaae1d19bbb48fc
// H1 (proof): 00947b1454ef3c6e767d6f2ee9e21fe0fb569732
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-02"], h0: "9a3476d0cf8b721a0af884ad5aaae1d19bbb48fc", h1: "00947b1454ef3c6e767d6f2ee9e21fe0fb569732" });
