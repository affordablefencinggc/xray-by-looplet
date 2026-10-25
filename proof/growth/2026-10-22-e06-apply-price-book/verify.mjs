// Commit-pinned verification for E-06. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): d3b1da55937ef62801208d72e007d1cec5860c40
// H1 (proof): 0cc6a4e9c2783e677cab98fb55304864a9fc812b
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-06"], h0: "d3b1da55937ef62801208d72e007d1cec5860c40", h1: "0cc6a4e9c2783e677cab98fb55304864a9fc812b" });
