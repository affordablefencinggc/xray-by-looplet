// Commit-pinned verification for E-11. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 330241791f8a863158db48e05d0fb4ac485ccb4e
// H1 (proof): 9b08d668a041ccb3f389f7a8d0daa23fb09222dc
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-11"], h0: "330241791f8a863158db48e05d0fb4ac485ccb4e", h1: "9b08d668a041ccb3f389f7a8d0daa23fb09222dc" });
