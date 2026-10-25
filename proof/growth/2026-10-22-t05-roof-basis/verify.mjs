// Commit-pinned verification for T-05. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 2d76c3b0e0d1873c791d2dc3da4e601b48852d55
// H1 (proof): 134ea66b3f10c1b2a3dec1578b82db6c2d3c3f7e
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["T-05"], h0: "2d76c3b0e0d1873c791d2dc3da4e601b48852d55", h1: "134ea66b3f10c1b2a3dec1578b82db6c2d3c3f7e" });
