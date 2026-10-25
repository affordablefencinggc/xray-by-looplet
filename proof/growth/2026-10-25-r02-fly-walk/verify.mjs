// Commit-pinned verification for R-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 2f21538106d634d1e50a60ca26288f080eb078ac
// H1 (proof): 64dff3a0aac636fa3d1e068996fb8f5294e58d97
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-02"], h0: "2f21538106d634d1e50a60ca26288f080eb078ac", h1: "64dff3a0aac636fa3d1e068996fb8f5294e58d97" });
