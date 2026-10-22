// Commit-pinned verification for X-06. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): cd2f03b2122aa07197343a52ef39696eaf7617c9
// H1 (proof): 21c8a8ed446db7b2239ef2c055c6e341f9f82d57
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["X-06"], h0: "cd2f03b2122aa07197343a52ef39696eaf7617c9", h1: "21c8a8ed446db7b2239ef2c055c6e341f9f82d57" });
