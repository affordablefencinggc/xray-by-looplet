// Commit-pinned verification for E-01 and E-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): cd2f03b2122aa07197343a52ef39696eaf7617c9
// H1 (proof): 90af1b70d397eec269df266b3f9ada2b00e09a94
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-01","E-02"], h0: "cd2f03b2122aa07197343a52ef39696eaf7617c9", h1: "90af1b70d397eec269df266b3f9ada2b00e09a94" });
