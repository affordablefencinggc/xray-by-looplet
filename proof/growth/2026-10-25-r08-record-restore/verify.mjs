// Commit-pinned verification for R-08 and R-07. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 9943f668c908d8eb920e6d41c0dbb1004eeaa080
// H1 (proof): 99059e45078bd988e2118b5ded0c5d8710a9f62a
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-08","R-07"], h0: "9943f668c908d8eb920e6d41c0dbb1004eeaa080", h1: "99059e45078bd988e2118b5ded0c5d8710a9f62a" });
