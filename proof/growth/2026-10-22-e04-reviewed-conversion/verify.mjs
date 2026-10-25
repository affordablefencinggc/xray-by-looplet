// Commit-pinned verification for E-04. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 1ccbe520d7b13c1d78d6d18cbd4e60c2a0260e64
// H1 (proof): 004911f7944edc5698df37d0563b3a8a0125117b
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-04"], h0: "1ccbe520d7b13c1d78d6d18cbd4e60c2a0260e64", h1: "004911f7944edc5698df37d0563b3a8a0125117b" });
