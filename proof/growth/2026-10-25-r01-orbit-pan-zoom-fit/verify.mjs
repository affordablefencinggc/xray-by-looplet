// Commit-pinned verification for R-01. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): c48ba8f2b2c3e705f9ced033dd69c7a824b96335
// H1 (proof): 1f57af3a00d3d3236bd00a72d58390bf9cee385f
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-01"], h0: "c48ba8f2b2c3e705f9ced033dd69c7a824b96335", h1: "1f57af3a00d3d3236bd00a72d58390bf9cee385f" });
