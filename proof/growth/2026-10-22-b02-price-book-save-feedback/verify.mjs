// Commit-pinned verification for B-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): c0ae4941fdf0c635c2b5fe081c0aae0f197dfe29
// H1 (proof): 3269639308d611121704d2dd19affa497d096dab
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["B-02"], h0: "c0ae4941fdf0c635c2b5fe081c0aae0f197dfe29", h1: "3269639308d611121704d2dd19affa497d096dab" });
