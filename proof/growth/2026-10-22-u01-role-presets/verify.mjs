// Commit-pinned verification for U-01. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): ca7df16e62aa48838b7a78789d218e2208f57452
// H1 (proof): f560d320793212a5778e7b88b0f1109c52ec3a82
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-01"], h0: "ca7df16e62aa48838b7a78789d218e2208f57452", h1: "f560d320793212a5778e7b88b0f1109c52ec3a82" });
