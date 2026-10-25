// Commit-pinned verification for C-12. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 2d76c3b0e0d1873c791d2dc3da4e601b48852d55
// H1 (proof): b21e3f9cabd8380e46636ca8ba13f9880d80e481
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["C-12"], h0: "2d76c3b0e0d1873c791d2dc3da4e601b48852d55", h1: "b21e3f9cabd8380e46636ca8ba13f9880d80e481" });
