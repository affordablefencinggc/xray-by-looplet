// Commit-pinned verification for U-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 8d378fd7c3c9c8b7d81cc3156b44ff4d951ce448
// H1 (proof): 3c04ff1d76af880e4f3ca4d966c5f2f3d3f5ae00
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-02"], h0: "8d378fd7c3c9c8b7d81cc3156b44ff4d951ce448", h1: "3c04ff1d76af880e4f3ca4d966c5f2f3d3f5ae00" });
