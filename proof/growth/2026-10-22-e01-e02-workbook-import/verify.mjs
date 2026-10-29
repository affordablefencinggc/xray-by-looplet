// Commit-pinned verification for E-01 and E-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): b8bb1d4e9def757604737511c72eb7fe5556de0f
// H1 (proof): fbd776ab2cc38d2c94a8947d7281eae33a8f8a8e
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-01","E-02"], h0: "b8bb1d4e9def757604737511c72eb7fe5556de0f", h1: "fbd776ab2cc38d2c94a8947d7281eae33a8f8a8e" });
