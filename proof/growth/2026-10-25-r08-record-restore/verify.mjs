// Commit-pinned verification for R-08 and R-07. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 866f3d83bdb5b08ee633dc5cebdd802a0f0f0593
// H1 (proof): 2342bb2322f2cb5b1eeee854a9f6419b4922fce7
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-08","R-07"], h0: "866f3d83bdb5b08ee633dc5cebdd802a0f0f0593", h1: "2342bb2322f2cb5b1eeee854a9f6419b4922fce7" });
