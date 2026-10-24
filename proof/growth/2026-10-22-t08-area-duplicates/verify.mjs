// Commit-pinned verification for T-08. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): c9066e0f756aac46ea066dcb4d6cf1a49a3b5afc
// H1 (proof): 21c9888c4c757577d0b5545a108e5e63d5ece7d7
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["T-08"], h0: "c9066e0f756aac46ea066dcb4d6cf1a49a3b5afc", h1: "21c9888c4c757577d0b5545a108e5e63d5ece7d7" });
