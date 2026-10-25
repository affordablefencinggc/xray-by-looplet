// Commit-pinned verification for R-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 1c335f46651a75993ad0078f33eb35c738ce3458
// H1 (proof): d2b33cec096b3d8225098004f8d73d83bd120420
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-02"], h0: "1c335f46651a75993ad0078f33eb35c738ce3458", h1: "d2b33cec096b3d8225098004f8d73d83bd120420" });
