// Commit-pinned verification for Z-08. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): e66bb6270fdfbb71532bbff9d3c9fb57f8ee851a
// H1 (proof): 592afa572d5adbac849621eb1a2d64f3103b254f
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Z-08"], h0: "e66bb6270fdfbb71532bbff9d3c9fb57f8ee851a", h1: "592afa572d5adbac849621eb1a2d64f3103b254f" });
