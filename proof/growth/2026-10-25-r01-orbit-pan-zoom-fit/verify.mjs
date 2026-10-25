// Commit-pinned verification for R-01. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 1c335f46651a75993ad0078f33eb35c738ce3458
// H1 (proof): a1cfa927985bf1f278296b726565d64cd7cbe93e
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-01"], h0: "1c335f46651a75993ad0078f33eb35c738ce3458", h1: "a1cfa927985bf1f278296b726565d64cd7cbe93e" });
