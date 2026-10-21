// Commit-pinned verification for E-01 and E-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 021f35822dee772192b34729665c30bd895c027a
// H1 (proof): c566d02a5f6ee64d80e80661bc94c6db380bf2bd
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-01","E-02"], h0: "021f35822dee772192b34729665c30bd895c027a", h1: "c566d02a5f6ee64d80e80661bc94c6db380bf2bd" });
