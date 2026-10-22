// Commit-pinned verification for E-12. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): cd2f03b2122aa07197343a52ef39696eaf7617c9
// H1 (proof): e6c4df82fe68b1d7ee18d94d758619db2d3e71b2
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-12"], h0: "cd2f03b2122aa07197343a52ef39696eaf7617c9", h1: "e6c4df82fe68b1d7ee18d94d758619db2d3e71b2" });
