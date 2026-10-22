// Commit-pinned verification for E-05. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): cd2f03b2122aa07197343a52ef39696eaf7617c9
// H1 (proof): 3d2b330c97991137b38ce5e065e70c47e8ccc932
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-05"], h0: "cd2f03b2122aa07197343a52ef39696eaf7617c9", h1: "3d2b330c97991137b38ce5e065e70c47e8ccc932" });
