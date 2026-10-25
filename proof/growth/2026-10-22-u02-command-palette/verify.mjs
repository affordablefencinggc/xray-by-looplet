// Commit-pinned verification for U-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 96f29faed51067f08d5632844576b5ebb449515b
// H1 (proof): 01c9e9d1f499a5795c5a1d50adeb26589656bd4f
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-02"], h0: "96f29faed51067f08d5632844576b5ebb449515b", h1: "01c9e9d1f499a5795c5a1d50adeb26589656bd4f" });
