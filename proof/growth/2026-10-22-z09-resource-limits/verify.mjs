// Commit-pinned verification for Z-09. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 866f3d83bdb5b08ee633dc5cebdd802a0f0f0593
// H1 (proof): 766b0be38c3cca290d6d8679fe366f38308b8f92
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Z-09"], h0: "866f3d83bdb5b08ee633dc5cebdd802a0f0f0593", h1: "766b0be38c3cca290d6d8679fe366f38308b8f92" });
