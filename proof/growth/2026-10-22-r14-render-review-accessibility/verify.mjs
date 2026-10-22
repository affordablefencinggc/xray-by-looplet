// Commit-pinned verification for R-14. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): f62cf82942a8865f630da69afd3157f0f2b6911e
// H1 (proof): eb46250233fdeca1e044330e70e8e22743d30039
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-14"], h0: "f62cf82942a8865f630da69afd3157f0f2b6911e", h1: "eb46250233fdeca1e044330e70e8e22743d30039" });
