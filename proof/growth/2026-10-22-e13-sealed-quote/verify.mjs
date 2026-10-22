// Commit-pinned verification for E-13. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): cd2f03b2122aa07197343a52ef39696eaf7617c9
// H1 (proof): 2dc626918a068421fcf292b7c4056d233e4a47f9
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-13"], h0: "cd2f03b2122aa07197343a52ef39696eaf7617c9", h1: "2dc626918a068421fcf292b7c4056d233e4a47f9" });
