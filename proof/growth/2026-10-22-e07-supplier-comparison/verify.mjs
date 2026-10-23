// Commit-pinned verification for E-07. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): c0ae4941fdf0c635c2b5fe081c0aae0f197dfe29
// H1 (proof): 3bdbf71988e5ba71f71e8b9c37f1fbe9d696d4cc
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-07"], h0: "c0ae4941fdf0c635c2b5fe081c0aae0f197dfe29", h1: "3bdbf71988e5ba71f71e8b9c37f1fbe9d696d4cc" });
