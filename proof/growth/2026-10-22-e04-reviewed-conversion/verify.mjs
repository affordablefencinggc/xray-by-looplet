// Commit-pinned verification for E-04. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): cd2f03b2122aa07197343a52ef39696eaf7617c9
// H1 (proof): d83f65b3729c5bb474430a64f18c0bade92e96fc
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-04"], h0: "cd2f03b2122aa07197343a52ef39696eaf7617c9", h1: "d83f65b3729c5bb474430a64f18c0bade92e96fc" });
