// Commit-pinned verification for B-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): dbc7d9b51ae0962f4b2ffd1d36eb8f4d4494f2c5
// H1 (proof): 7d026e50a64dc1592032bcd1aff3130a60c31fb0
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["B-02"], h0: "dbc7d9b51ae0962f4b2ffd1d36eb8f4d4494f2c5", h1: "7d026e50a64dc1592032bcd1aff3130a60c31fb0" });
