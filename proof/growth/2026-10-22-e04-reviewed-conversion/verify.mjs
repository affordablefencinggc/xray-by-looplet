// Commit-pinned verification for E-04. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): d3b1da55937ef62801208d72e007d1cec5860c40
// H1 (proof): 2be3a16c994a08d9673a361740db253712f7a80d
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-04"], h0: "d3b1da55937ef62801208d72e007d1cec5860c40", h1: "2be3a16c994a08d9673a361740db253712f7a80d" });
