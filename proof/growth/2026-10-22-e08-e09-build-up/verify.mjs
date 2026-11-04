// Commit-pinned verification for E-08 and E-09. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 8e6a105ca27773e98a6bc1b2d209aef9d72e2d6e
// H1 (proof): fe97f4d466b5c29fcfe971b162e543bf76e63c66
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-08","E-09"], h0: "8e6a105ca27773e98a6bc1b2d209aef9d72e2d6e", h1: "fe97f4d466b5c29fcfe971b162e543bf76e63c66" });
