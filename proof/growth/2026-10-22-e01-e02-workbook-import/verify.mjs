// Commit-pinned verification for E-01. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 34851d47b03072aca59fd2b2df2abff28e401407
// H1 (proof): 534a2a0524d515f128055955b41835d618cbae7b
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-01"], h0: "34851d47b03072aca59fd2b2df2abff28e401407", h1: "534a2a0524d515f128055955b41835d618cbae7b" });
