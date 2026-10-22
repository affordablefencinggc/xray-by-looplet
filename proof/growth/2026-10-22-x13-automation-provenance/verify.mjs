// Commit-pinned verification for X-13. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): cd2f03b2122aa07197343a52ef39696eaf7617c9
// H1 (proof): 5766fc8e933379b7eaad0e9c5cf66e24488b47a1
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["X-13"], h0: "cd2f03b2122aa07197343a52ef39696eaf7617c9", h1: "5766fc8e933379b7eaad0e9c5cf66e24488b47a1" });
