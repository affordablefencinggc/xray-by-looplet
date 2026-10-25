// Commit-pinned verification for E-04. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 75b5a1c823efe42ccaceeb9259c2a6531c69fd95
// H1 (proof): 15c06f5ad0edc0aae47bbcd2b6b4f09b9cb6f65c
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-04"], h0: "75b5a1c823efe42ccaceeb9259c2a6531c69fd95", h1: "15c06f5ad0edc0aae47bbcd2b6b4f09b9cb6f65c" });
