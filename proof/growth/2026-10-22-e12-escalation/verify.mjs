// Commit-pinned verification for E-12. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 8e8a01f393b008925a5d3c83da6e7fe1fbe62c2f
// H1 (proof): ea5b3f5412176ab3876e84e2f7dd52d2d6734f2d
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-12"], h0: "8e8a01f393b008925a5d3c83da6e7fe1fbe62c2f", h1: "ea5b3f5412176ab3876e84e2f7dd52d2d6734f2d" });
