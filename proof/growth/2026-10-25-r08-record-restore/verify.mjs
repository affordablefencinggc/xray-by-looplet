// Commit-pinned verification for R-07 and R-08. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 68f8cc568e5a6ebbfc1f21623f0ea1af0bb89228
// H1 (proof): 59aa0a5b7ea1efc9401191088f6ffc0e2dfb3ccd
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-07","R-08"], h0: "68f8cc568e5a6ebbfc1f21623f0ea1af0bb89228", h1: "59aa0a5b7ea1efc9401191088f6ffc0e2dfb3ccd" });
