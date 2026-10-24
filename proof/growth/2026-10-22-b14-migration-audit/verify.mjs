// Commit-pinned verification for B-14. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 5f54e459509db6d824757cc4815aacf8d5675571
// H1 (proof): 68672ad1d45f40c7f7b4dec7ca60d1112527a2a0
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["B-14"], h0: "5f54e459509db6d824757cc4815aacf8d5675571", h1: "68672ad1d45f40c7f7b4dec7ca60d1112527a2a0" });
