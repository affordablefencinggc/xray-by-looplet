// Commit-pinned verification for E-01. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 535e786a24067597509f8d62fe8bb1b50e94c466
// H1 (proof): edfc93b333e67464a7990ee64c6feeea81f4c2d0
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-01"], h0: "535e786a24067597509f8d62fe8bb1b50e94c466", h1: "edfc93b333e67464a7990ee64c6feeea81f4c2d0" });
