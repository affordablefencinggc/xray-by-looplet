// Commit-pinned verification for Q-07. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): c0ae4941fdf0c635c2b5fe081c0aae0f197dfe29
// H1 (proof): a63ee8fea907de9b8958f555710f3f0c4e2a6a9a
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Q-07"], h0: "c0ae4941fdf0c635c2b5fe081c0aae0f197dfe29", h1: "a63ee8fea907de9b8958f555710f3f0c4e2a6a9a" });
