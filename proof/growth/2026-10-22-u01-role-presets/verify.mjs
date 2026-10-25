// Commit-pinned verification for U-01. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 8d378fd7c3c9c8b7d81cc3156b44ff4d951ce448
// H1 (proof): a5ad00ffdfd203f54d828e964da65e578203b517
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-01"], h0: "8d378fd7c3c9c8b7d81cc3156b44ff4d951ce448", h1: "a5ad00ffdfd203f54d828e964da65e578203b517" });
