// Commit-pinned verification for U-08. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): b6506ca71d876076238f6ae4b1e0dc34ff7ee4c0
// H1 (proof): b41e8bdf9d77ecdf5064c20834bed935cca11e86
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-08"], h0: "b6506ca71d876076238f6ae4b1e0dc34ff7ee4c0", h1: "b41e8bdf9d77ecdf5064c20834bed935cca11e86" });
