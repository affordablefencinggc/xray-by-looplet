// Commit-pinned verification for E-05. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 565f0402c228578b40ce5c57a0cdfc30b97681a8
// H1 (proof): 92b1bd570083e66c63f9ae8317f8e22df51c3c24
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-05"], h0: "565f0402c228578b40ce5c57a0cdfc30b97681a8", h1: "92b1bd570083e66c63f9ae8317f8e22df51c3c24" });
