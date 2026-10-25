// Commit-pinned verification for T-05. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 2d76c3b0e0d1873c791d2dc3da4e601b48852d55
// H1 (proof): fe4d796b335cdb85c9eadf792f7f347df0c2cdb2
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["T-05"], h0: "2d76c3b0e0d1873c791d2dc3da4e601b48852d55", h1: "fe4d796b335cdb85c9eadf792f7f347df0c2cdb2" });
