// Commit-pinned verification for E-10. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 6035e2ddffd85909f765854963870ef81cc50023
// H1 (proof): 0bcd2d099cf4be462f9648e36e82c0edd6129020
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-10"], h0: "6035e2ddffd85909f765854963870ef81cc50023", h1: "0bcd2d099cf4be462f9648e36e82c0edd6129020" });
