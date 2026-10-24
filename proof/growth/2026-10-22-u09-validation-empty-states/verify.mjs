// Commit-pinned verification for U-09. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): a4203e5909a028b9baadfaa3b9a1e393c67e05a1
// H1 (proof): 9b0e584f1545f1173657ca538c4d4e1c71b198a9
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-09"], h0: "a4203e5909a028b9baadfaa3b9a1e393c67e05a1", h1: "9b0e584f1545f1173657ca538c4d4e1c71b198a9" });
