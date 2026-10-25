// Commit-pinned verification for R-08 and R-07. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 1c335f46651a75993ad0078f33eb35c738ce3458
// H1 (proof): b3cf81382f4cd0d737e9ac9192ed7f084357b729
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-08","R-07"], h0: "1c335f46651a75993ad0078f33eb35c738ce3458", h1: "b3cf81382f4cd0d737e9ac9192ed7f084357b729" });
