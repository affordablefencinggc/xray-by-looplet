// Commit-pinned verification for Z-09. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 2d76c3b0e0d1873c791d2dc3da4e601b48852d55
// H1 (proof): 18127898bed872fded0b8bca2af09ba5fb1d75fe
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Z-09"], h0: "2d76c3b0e0d1873c791d2dc3da4e601b48852d55", h1: "18127898bed872fded0b8bca2af09ba5fb1d75fe" });
