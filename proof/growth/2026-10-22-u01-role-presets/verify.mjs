// Commit-pinned verification for U-01. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): f62cf82942a8865f630da69afd3157f0f2b6911e
// H1 (proof): 14eacaf6927016f6f843f5a400b45f9f50ae5d4f
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-01"], h0: "f62cf82942a8865f630da69afd3157f0f2b6911e", h1: "14eacaf6927016f6f843f5a400b45f9f50ae5d4f" });
