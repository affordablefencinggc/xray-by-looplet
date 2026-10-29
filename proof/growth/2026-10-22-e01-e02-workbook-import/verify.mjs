// Commit-pinned verification for E-01 and E-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): b8bb1d4e9def757604737511c72eb7fe5556de0f
// H1 (proof): c606c582882a80c979e9eb3b8746a811b98cc6da
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-01","E-02"], h0: "b8bb1d4e9def757604737511c72eb7fe5556de0f", h1: "c606c582882a80c979e9eb3b8746a811b98cc6da" });
