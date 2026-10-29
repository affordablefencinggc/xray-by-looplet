// Commit-pinned verification for X-13. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): ea5de14b697d1ff9ee37a7fc0514728f9438aaa9
// H1 (proof): 36256b49ae1af7ee9e0e5c543f0333939bfe4bf2
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["X-13"], h0: "ea5de14b697d1ff9ee37a7fc0514728f9438aaa9", h1: "36256b49ae1af7ee9e0e5c543f0333939bfe4bf2" });
