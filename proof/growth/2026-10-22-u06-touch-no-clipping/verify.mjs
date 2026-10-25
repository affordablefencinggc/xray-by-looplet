// Commit-pinned verification for U-06. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 2d76c3b0e0d1873c791d2dc3da4e601b48852d55
// H1 (proof): dbb607a7da90a095a9cefb5c979a2cfe197cc64d
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-06"], h0: "2d76c3b0e0d1873c791d2dc3da4e601b48852d55", h1: "dbb607a7da90a095a9cefb5c979a2cfe197cc64d" });
