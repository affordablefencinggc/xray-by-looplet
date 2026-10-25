// Commit-pinned verification for E-13. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): e21bdb89c7b95fe83afa8039258e02c096b2e9cf
// H1 (proof): 86875ba7c283a88270cdfd671ece88ca419e839c
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-13"], h0: "e21bdb89c7b95fe83afa8039258e02c096b2e9cf", h1: "86875ba7c283a88270cdfd671ece88ca419e839c" });
