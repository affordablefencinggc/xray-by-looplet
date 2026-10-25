// Commit-pinned verification for R-14. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 1c335f46651a75993ad0078f33eb35c738ce3458
// H1 (proof): 48939a8ce8cc891a20c147deb834ac55e9012d2c
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-14"], h0: "1c335f46651a75993ad0078f33eb35c738ce3458", h1: "48939a8ce8cc891a20c147deb834ac55e9012d2c" });
