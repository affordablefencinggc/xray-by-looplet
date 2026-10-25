// Commit-pinned verification for E-15. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 36430cfa59a1387e7e672af4c8101a29f39d3f80
// H1 (proof): 8ebe0869f542dd7b942b9577814f6ef808b7e1dc
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-15"], h0: "36430cfa59a1387e7e672af4c8101a29f39d3f80", h1: "8ebe0869f542dd7b942b9577814f6ef808b7e1dc" });
