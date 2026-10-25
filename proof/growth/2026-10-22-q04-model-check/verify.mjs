// Commit-pinned verification for Q-04. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): f0fca75bbd281642cd6a653c5bbb7f1d5ce0da8e
// H1 (proof): 9639db17a47fee161860a8e24c86b351ba994c0e
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Q-04"], h0: "f0fca75bbd281642cd6a653c5bbb7f1d5ce0da8e", h1: "9639db17a47fee161860a8e24c86b351ba994c0e" });
