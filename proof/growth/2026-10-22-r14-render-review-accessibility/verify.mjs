// Commit-pinned verification for R-14. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 058f6927f7795eb4bdf00009183dea2db4ed7a5c
// H1 (proof): d07c4780dd90e162c0e611b6a9be5e462a2c7270
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-14"], h0: "058f6927f7795eb4bdf00009183dea2db4ed7a5c", h1: "d07c4780dd90e162c0e611b6a9be5e462a2c7270" });
